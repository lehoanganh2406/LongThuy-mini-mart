import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './infra/database/database.module';
import { RedisModule } from './infra/redis/redis.module';
import { OutboxModule } from './infra/outbox/outbox.module';
import { HealthController } from './health/health.controller';
import { IamModule } from './modules/iam/iam.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { SalesModule } from './modules/sales/sales.module';
import { PurchasingModule } from './modules/purchasing/purchasing.module';
import { InvoicingModule } from './modules/invoicing/invoicing.module';
import { ReportingModule } from './modules/reporting/reporting.module';
import { OnlineModule } from './modules/online/online.module';
import { MediaModule } from './modules/media/media.module';

@Module({
  imports: [
    // .env nằm ở gốc monorepo; chạy từ apps/api nên đọc ../../.env
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['../../.env', '.env'] }),
    DatabaseModule,
    RedisModule,
    OutboxModule,
    IamModule,
    CatalogModule,
    InventoryModule,
    SalesModule,
    PurchasingModule,
    InvoicingModule,
    ReportingModule,
    OnlineModule,
    MediaModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
