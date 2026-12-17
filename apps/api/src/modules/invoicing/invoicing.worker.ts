import { Inject, Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import { bullConnection, workersEnabled } from '../../infra/queue/queue';
import { InvoicingService } from './invoicing.service';

/** Job lặp mỗi INVOICE_SWEEP_MS: gửi HĐ pending, retry HĐ failed, đối soát HĐ unknown. */
@Injectable()
export class InvoicingWorker implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(InvoicingWorker.name);
  private queue?: Queue;
  private worker?: Worker;

  constructor(@Inject(InvoicingService) private readonly invoicing: InvoicingService) {}

  async onApplicationBootstrap() {
    if (!workersEnabled()) return;
    this.queue = new Queue('invoicing', { connection: bullConnection() });
    await this.queue.upsertJobScheduler('invoice-sweep', { every: Number(process.env.INVOICE_SWEEP_MS ?? 5000) }, {
      name: 'sweep',
      opts: { removeOnComplete: true, removeOnFail: 100 },
    });
    this.worker = new Worker('invoicing', () => this.invoicing.processDue(), { connection: bullConnection(), concurrency: 1 });
    this.worker.on('failed', (_job, err) => this.logger.error(`Sweep lỗi: ${err.message}`));
  }

  async onApplicationShutdown() {
    await this.worker?.close();
    await this.queue?.close();
  }
}
