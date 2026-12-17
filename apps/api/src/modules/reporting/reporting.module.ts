import { Module } from '@nestjs/common';
import { ReportingController } from './reporting.controller';
import { ReportingService } from './reporting.service';
import { ReportingWorker } from './reporting.worker';

/** Tổng quan, doanh thu/lãi, top sản phẩm, gợi ý nhập hàng & xả hàng (rule có tính hạn dùng). */
@Module({
  controllers: [ReportingController],
  providers: [ReportingService, ReportingWorker],
})
export class ReportingModule {}
