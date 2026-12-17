import { Inject, Module, OnModuleInit } from '@nestjs/common';
import { EventHandlerRegistry } from '../../infra/outbox/event-handlers';
import { ORDER_COMPLETED, ORDER_VOIDED, type OrderCompletedPayload } from '../sales/sales.service';
import { InvoicingController } from './invoicing.controller';
import { InvoicingService } from './invoicing.service';
import { InvoicingWorker } from './invoicing.worker';
import { INVOICE_PROVIDER, type InvoiceProvider } from './providers/invoice-provider';
import { FakeInvoiceProvider } from './providers/fake.provider';
import { MisaInvoiceProvider } from './providers/misa.provider';

/** Chọn adapter bằng INVOICE_PROVIDER=fake|misa. */
function createProvider(): InvoiceProvider {
  switch (process.env.INVOICE_PROVIDER ?? 'fake') {
    case 'misa':
      return new MisaInvoiceProvider();
    default:
      return new FakeInvoiceProvider();
  }
}

/**
 * Hóa đơn điện tử: tách riêng vì quy định còn đổi. Nghe OrderCompleted/OrderVoided từ outbox;
 * phát hành qua InvoiceProvider (adapter từng nhà cung cấp); trạng thái 'unknown' + đối soát chống phát hành trùng.
 */
@Module({
  controllers: [InvoicingController],
  providers: [InvoicingService, InvoicingWorker, { provide: INVOICE_PROVIDER, useFactory: createProvider }],
  exports: [InvoicingService],
})
export class InvoicingModule implements OnModuleInit {
  constructor(
    @Inject(EventHandlerRegistry) private readonly registry: EventHandlerRegistry,
    @Inject(InvoicingService) private readonly invoicing: InvoicingService,
  ) {}

  onModuleInit() {
    this.registry.register({
      consumer: 'invoicing',
      eventType: ORDER_COMPLETED,
      handle: async (tx, e) => void (await this.invoicing.createForOrder(tx, e.payload as OrderCompletedPayload)),
    });
    this.registry.register({
      consumer: 'invoicing',
      eventType: ORDER_VOIDED,
      handle: (tx, e) => this.invoicing.onOrderVoided(tx, e.payload as { orderId: string; reason: string }),
    });
  }
}
