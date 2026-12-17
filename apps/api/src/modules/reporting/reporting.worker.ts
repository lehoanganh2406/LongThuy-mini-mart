import { Inject, Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import { bullConnection, workersEnabled } from '../../infra/queue/queue';
import { ReportingService } from './reporting.service';

/** Làm mới materialized view báo cáo định kỳ (mặc định 5 phút). */
@Injectable()
export class ReportingWorker implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(ReportingWorker.name);
  private queue?: Queue;
  private worker?: Worker;

  constructor(@Inject(ReportingService) private readonly reporting: ReportingService) {}

  async onApplicationBootstrap() {
    if (!workersEnabled()) return;
    this.queue = new Queue('reporting', { connection: bullConnection() });
    await this.queue.upsertJobScheduler('refresh-views', { every: Number(process.env.REPORT_REFRESH_MS ?? 300_000) }, {
      name: 'refresh',
      opts: { removeOnComplete: true, removeOnFail: 50 },
    });
    this.worker = new Worker('reporting', () => this.reporting.refresh(), { connection: bullConnection(), concurrency: 1 });
    this.worker.on('failed', (_job, err) => this.logger.error(`Refresh lỗi: ${err.message}`));
  }

  async onApplicationShutdown() {
    await this.worker?.close();
    await this.queue?.close();
  }
}
