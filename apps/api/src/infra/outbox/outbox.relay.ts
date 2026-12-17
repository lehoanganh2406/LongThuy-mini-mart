import { Inject, Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import { bullConnection, workersEnabled } from '../queue/queue';
import { OutboxProcessor, type DispatchJob } from './outbox.processor';

export const EVENTS_QUEUE = 'events';

/**
 * Relay: cứ RELAY_INTERVAL_MS đọc outbox → đẩy job sang BullMQ (jobId = consumer-eventId để BullMQ
 * tự bỏ job trùng). Worker: xử lý job bằng OutboxProcessor.handle, BullMQ retry với backoff khi lỗi.
 */
@Injectable()
export class OutboxRelay implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(OutboxRelay.name);
  private queue?: Queue<DispatchJob>;
  private worker?: Worker<DispatchJob>;
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(@Inject(OutboxProcessor) private readonly processor: OutboxProcessor) {}

  onApplicationBootstrap() {
    if (!workersEnabled()) return;
    this.queue = new Queue<DispatchJob>(EVENTS_QUEUE, { connection: bullConnection() });
    this.worker = new Worker<DispatchJob>(EVENTS_QUEUE, (job) => this.processor.handle(job.data), {
      connection: bullConnection(),
      concurrency: 5,
    });
    this.worker.on('failed', (job, err) =>
      this.logger.error(`Job ${job?.id} lỗi (lần ${job?.attemptsMade}): ${err.message}`),
    );
    this.timer = setInterval(() => void this.tick(), Number(process.env.RELAY_INTERVAL_MS ?? 1000));
    this.logger.log('Outbox relay + worker đã chạy');
  }

  private async tick() {
    if (this.running || !this.queue) return; // không chạy chồng
    this.running = true;
    try {
      const queue = this.queue;
      let n: number;
      do {
        n = await this.processor.relayBatch((jobs) =>
          queue
            .addBulk(
              jobs.map((j) => ({
                name: `${j.consumer}:${j.event.eventType}`,
                data: j,
                opts: {
                  jobId: `${j.consumer}-${j.event.id}`,
                  attempts: 10,
                  backoff: { type: 'exponential', delay: 2000 },
                  removeOnComplete: 1000,
                  removeOnFail: 5000,
                },
              })),
            )
            .then(() => undefined),
        );
      } while (n > 0);
    } catch (e) {
      this.logger.error(`Relay lỗi: ${(e as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  async onApplicationShutdown() {
    clearInterval(this.timer);
    await this.worker?.close();
    await this.queue?.close();
  }
}
