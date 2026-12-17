/**
 * Dữ liệu demo như một siêu thị mini đang hoạt động thật: pnpm db:seed  (hoặc pnpm db:reset để làm lại từ đầu)
 *
 *  - ~220 mặt hàng / 16 nhóm (src/scripts/data/catalog-vn.ts), quy cách lốc/thùng, hàng cân có mã PLU
 *  - Mô phỏng N ngày (mặc định 30): nhập hàng định kỳ theo hạn dùng, ~100 đơn/ngày trên 2 quầy,
 *    ca bán có chốt két, tiền mặt/chuyển khoản/thẻ, vài đơn hủy, hóa đơn điện tử đã phát hành
 *  - Cố ý tạo tình huống để màn hình gợi ý có dữ liệu: hàng sắp hết, lô tồn nhiều sắp hết hạn, lô đã hết hạn
 *
 * Mọi thứ đi qua service thật (nhập hàng, bán, hủy, chốt ca, outbox → hóa đơn) nên dữ liệu nhất quán.
 * Tùy chọn: --days 30  --orders 100  --no-history
 *
 * Đăng nhập (cửa hàng "demo"): admin/admin123 (chủ), quanly/quanly123, thungan/thungan123, thukho/thukho123
 */
import 'reflect-metadata';
import { parseArgs } from 'node:util';
import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '../infra/database/schema';
import type { Database } from '../infra/database/database.module';
import { hashPassword } from '../modules/iam/password';
import { CatalogService } from '../modules/catalog/catalog.service';
import { InventoryService, InsufficientStockException } from '../modules/inventory/inventory.service';
import { PurchasingService, type ReceiptLineInput } from '../modules/purchasing/purchasing.service';
import { SalesService, type OrderInput, type OrderCompletedPayload } from '../modules/sales/sales.service';
import { OutboxService } from '../infra/outbox/outbox.service';
import { EventHandlerRegistry } from '../infra/outbox/event-handlers';
import { OutboxProcessor, type DispatchJob } from '../infra/outbox/outbox.processor';
import { InvoicingService } from '../modules/invoicing/invoicing.service';
import { FakeInvoiceProvider } from '../modules/invoicing/providers/fake.provider';
import { ReportingService } from '../modules/reporting/reporting.service';
import { lineAmount } from '../common/quantity';
import { CATALOG, type CategoryData, type ProductRow } from './data/catalog-vn';
import { attachCatalogImages } from './catalog-images';

try {
  process.loadEnvFile('../../.env');
} catch {
  /* dùng biến môi trường */
}

const { values: args } = parseArgs({
  args: process.argv.slice(2).filter((x) => x !== '--'),
  options: {
    days: { type: 'string', default: '30' },
    orders: { type: 'string', default: '100' },
    'no-history': { type: 'boolean', default: false },
  },
});
const DAYS = Number(args.days);
const ORDERS_PER_DAY = Number(args.orders);

// ----------------------------------------------------------------------------- tiện ích

/** PRNG có seed → chạy lại ra cùng dữ liệu. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261217);
const between = (a: number, b: number) => a + rand() * (b - a);
const randInt = (a: number, b: number) => Math.floor(between(a, b + 1));
const chance = (p: number) => rand() < p;
const pickWeighted = <T>(items: T[], weight: (t: T) => number): T => {
  const total = items.reduce((s, i) => s + weight(i), 0);
  let r = rand() * total;
  for (const i of items) if ((r -= weight(i)) <= 0) return i;
  return items[items.length - 1];
};
const uuid = () => crypto.randomUUID();

const isLine = <T>(x: T | null): x is T => x !== null;

function ean13(first12: string) {
  const sum = [...first12].reduce((s, d, i) => s + Number(d) * (i % 2 === 0 ? 1 : 3), 0);
  return first12 + ((10 - (sum % 10)) % 10);
}

// Giờ Việt Nam (UTC+7, không đổi giờ)
const VN = 7 * 3600_000;
const vnToday = (() => {
  const n = new Date(Date.now() + VN);
  return Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()) - VN; // 0h hôm nay giờ VN (epoch ms)
})();
/** Thời điểm: `daysAgo` ngày trước, lúc `hour` giờ (giờ VN). */
const at = (daysAgo: number, hour: number) => new Date(vnToday - daysAgo * 86_400_000 + hour * 3600_000);
/** Ngày (YYYY-MM-DD theo giờ VN) cách hôm nay `offset` ngày. */
const vnDate = (offset: number) => new Date(vnToday + VN + offset * 86_400_000).toISOString().slice(0, 10);

const round500 = (n: number) => Math.round(n / 500) * 500;

// ----------------------------------------------------------------------------- mô hình sản phẩm

interface SimProduct {
  id: string;
  row: ProductRow;
  cat: CategoryData;
  price: number;
  cost: number;
  shelfDays: number;
  byWeight: boolean;
  weight: number; // độ bán chạy
  dailyAvg: number; // đơn vị cơ sở / ngày (ước lượng để lên kế hoạch nhập)
  restockEvery: number;
  stopRestockFromDay?: number;
  packs: { barcodeId: string; unitName: string; factor: number; price: number }[];
  baseBarcodeId: string | null;
}

const COST_RATIO: Record<string, number> = {
  'Thịt, cá tươi': 0.74, 'Rau, củ, trái cây': 0.68, 'Bia & đồ uống có cồn': 0.86,
  'Sữa & sản phẩm từ sữa': 0.83, 'Bánh mì & bánh tươi': 0.7, 'Gạo, bột & ngũ cốc': 0.85,
};

function nearExpiryDays(shelf: number) {
  if (shelf <= 3) return 1;
  if (shelf <= 14) return 2;
  if (shelf <= 45) return 5;
  if (shelf <= 200) return 20;
  return 45;
}

/** Hàng ngừng nhập 8 ngày cuối → hiện trong "gợi ý nhập hàng" */
const STOP_RESTOCK = ['OMACHI-BO', 'PEPSI-320', 'KNORR-400', 'SUNLIGHT-750', 'LAVIE-500'];

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
  const db: Database = drizzle(pool, { schema, casing: 'snake_case' });

  const [existing] = await db.select().from(schema.tenants).where(eq(schema.tenants.code, 'demo'));
  if (existing) {
    console.log('Đã có tenant "demo" — bỏ qua. Dùng "pnpm db:reset" để xóa và tạo lại.');
    await pool.end();
    return;
  }
  const started = Date.now();

  // ---------------------------------------------------------------- tenant, cửa hàng, người dùng
  const [tenant] = await db
    .insert(schema.tenants)
    .values({ code: 'demo', name: 'Long Thủy Mart (dữ liệu mẫu)', taxCode: '0312345678' })
    .returning();
  const [store] = await db
    .insert(schema.stores)
    .values({ tenantId: tenant.id, name: 'Cửa hàng Quang Trung', address: '123 Quang Trung, P.10, Q. Gò Vấp, TP.HCM', phone: '028 3888 1234' })
    .returning();
  const people = [
    { username: 'admin', fullName: 'Lê Long Thủy', password: 'admin123', role: 'owner' as const },
    { username: 'quanly', fullName: 'Nguyễn Thị Hoa', password: 'quanly123', role: 'manager' as const },
    { username: 'thungan', fullName: 'Trần Văn Minh', password: 'thungan123', role: 'cashier' as const },
    { username: 'thungan2', fullName: 'Phạm Thị Lan', password: 'thungan123', role: 'cashier' as const },
    { username: 'thukho', fullName: 'Võ Văn Tài', password: 'thukho123', role: 'stock_keeper' as const },
  ];
  const users: Record<string, { userId: string; tenantId: string }> = {};
  for (const p of people) {
    const [u] = await db
      .insert(schema.users)
      .values({ tenantId: tenant.id, username: p.username, fullName: p.fullName, passwordHash: await hashPassword(p.password) })
      .returning();
    await db.insert(schema.userStoreRoles).values({ userId: u.id, storeId: store.id, role: p.role });
    users[p.username] = { userId: u.id, tenantId: tenant.id };
  }

  const catalog = new CatalogService(db);
  const inventory = new InventoryService(db);
  const purchasing = new PurchasingService(db, inventory);
  const sales = new SalesService(db, inventory, new OutboxService());

  // ---------------------------------------------------------------- danh mục
  const products: SimProduct[] = [];
  const supplierIds = new Map<string, string>();
  let barcodeSeq = 1;
  let pluSeq = 10001;
  const PICKS_PER_DAY = ORDERS_PER_DAY * 2.7;
  const totalWeight = CATALOG.flatMap((c) => c.products).reduce((s, p) => s + p[5], 0);

  for (const cat of CATALOG) {
    const [category] = await db.insert(schema.categories).values({ tenantId: tenant.id, name: cat.name }).returning();
    if (!supplierIds.has(cat.supplier)) {
      const s = await purchasing.createSupplier(tenant.id, { name: cat.supplier, phone: `09${randInt(10000000, 99999999)}` });
      supplierIds.set(cat.supplier, s.id);
    }
    for (const row of cat.products) {
      const [sku, name, unit, price, shelfDays, popularity, packsSpec] = row;
      const byWeight = Boolean(cat.byWeight);
      const packs = (packsSpec ?? '').split('|').filter(Boolean).map((s) => {
        const [unitName, factor] = s.split('×');
        const f = Number(factor);
        return { unitName, factor: f, price: round500(price * f * (f >= 20 ? 0.93 : 0.97)) };
      });
      const avgQty = byWeight ? 0.6 : 1.3;
      const dailyAvg = (PICKS_PER_DAY * popularity * avgQty) / totalWeight;
      const created = await catalog.create(tenant.id, {
        sku,
        name,
        baseUnit: unit,
        salePrice: price,
        vatRate: cat.vatRate,
        categoryId: category.id,
        tracksExpiry: shelfDays > 0,
        soldByWeight: byWeight,
        pluCode: byWeight ? String(pluSeq++) : null,
        minStock: byWeight ? Math.round(dailyAvg * 10) / 10 : Math.max(2, Math.ceil(dailyAvg * 2)),
        nearExpiryDays: shelfDays > 0 ? nearExpiryDays(shelfDays) : null,
        leadTimeDays: cat.leadTimeDays,
        barcodes: byWeight
          ? []
          : [
              { barcode: ean13(`893${String(barcodeSeq++).padStart(9, '0')}`), unitName: unit },
              ...packs.map((p) => ({
                barcode: ean13(`893${String(barcodeSeq++).padStart(9, '0')}`),
                unitName: p.unitName,
                unitFactor: p.factor,
                salePrice: p.price,
              })),
            ],
      });
      const ratio = (COST_RATIO[cat.name] ?? 0.78) * between(0.97, 1.03);
      products.push({
        id: created.id,
        row,
        cat,
        price,
        cost: Math.round((price * ratio) / 100) * 100,
        shelfDays,
        byWeight,
        weight: popularity,
        dailyAvg,
        restockEvery: shelfDays > 0 ? Math.max(1, Math.min(7, Math.floor(shelfDays / 3))) : 7,
        stopRestockFromDay: STOP_RESTOCK.includes(sku) ? Math.max(1, DAYS - 8) : undefined,
        baseBarcodeId: created.barcodes[0]?.id ?? null,
        packs: packs.map((p, i) => ({ ...p, barcodeId: created.barcodes[i + 1].id })),
      });
    }
  }
  const img = await attachCatalogImages(db, tenant.id);
  console.log(`Danh mục: ${products.length} sản phẩm, ${CATALOG.length} nhóm, ${supplierIds.size} nhà cung cấp, ${img.updated} sản phẩm có ảnh minh họa`);

  // ---------------------------------------------------------------- nhập hàng
  const stockKeeper = users.thukho;
  async function receive(daysAgo: number, lines: (ReceiptLineInput & { supplier: string })[], note?: string) {
    const bySupplier = new Map<string, ReceiptLineInput[]>();
    for (const { supplier, ...l } of lines) bySupplier.set(supplier, [...(bySupplier.get(supplier) ?? []), l]);
    for (const [supplier, ls] of bySupplier) {
      const receivedAt = at(daysAgo, between(6, 7)).toISOString();
      const r = await purchasing.createReceipt(stockKeeper, store.id, { supplierId: supplierIds.get(supplier), receivedAt, note, lines: ls });
      await purchasing.postReceipt(stockKeeper, r.id, async () => {});
      // trả tiền NCC: phần lớn đã thanh toán, vài phiếu còn nợ
      if (chance(0.8)) await db.update(schema.purchaseReceipts).set({ paidAmount: r.totalAmount }).where(eq(schema.purchaseReceipts.id, r.id));
    }
  }
  /**
   * Nhập bù tới mức mục tiêu (order-up-to) như cửa hàng thật: mục tiêu = đủ bán tới lần nhập sau
   * + thời gian chờ hàng + vài ngày an toàn (hàng tươi giữ rất ít để khỏi hư) − tồn hiện có.
   */
  const restockLine = (p: SimProduct, daysAgo: number, coverDays: number, currentStock = 0) => {
    const fresh = p.shelfDays > 0 && p.shelfDays <= 7;
    const buffer = fresh ? 0.3 : p.cat.leadTimeDays + 3;
    const raw = p.dailyAvg * (coverDays * between(1.0, 1.15) + buffer) - Math.max(0, currentStock);
    if (raw < p.dailyAvg * 0.5) return null; // còn đủ → không nhập
    const quantity = p.byWeight ? Math.max(0.5, Math.round(raw * 2) / 2) : Math.max(1, Math.ceil(raw));
    return {
      supplier: p.cat.supplier,
      productId: p.id,
      quantity,
      unitCost: Math.round((p.cost * between(0.98, 1.02)) / 100) * 100,
      expiryDate: p.shelfDays > 0 ? vnDate(-daysAgo + Math.max(1, Math.round(p.shelfDays * between(0.85, 1)))) : null,
      lotCode: p.shelfDays > 30 ? `L${vnDate(-daysAgo).replace(/-/g, '').slice(2)}` : null,
    };
  };

  if (args['no-history']) {
    await receive(1, products.map((p) => restockLine(p, 1, Math.max(7, p.restockEvery))).filter(isLine), 'Tồn đầu kỳ');
  } else {
    await simulate();
  }

  // ---------------------------------------------------------------- tình huống cố ý cho màn hình gợi ý
  const bySku = new Map(products.map((p) => [p.row[0], p]));
  const special = (sku: string, quantity: number, daysLeft: number) => {
    const p = bySku.get(sku)!;
    const receivedDaysAgo = Math.max(0, p.shelfDays - daysLeft);
    return { daysAgo: Math.min(receivedDaysAgo, DAYS), line: { supplier: p.cat.supplier, productId: p.id, quantity, unitCost: p.cost, expiryDate: vnDate(daysLeft), lotCode: 'LO-DU' } };
  };
  const overstock = [
    special('VNM-SC100', 96, 3), // sữa chua nhập dư, còn 3 ngày
    special('PROBI-65', 60, 2),
    special('XXCP-500', 24, 4),
    special('DAUHU-300', 30, 1),
    special('TRUNGCUT-HOP', 12, -1), // ĐÃ hết hạn hôm qua → cần hủy
  ];
  for (const o of overstock) await receive(o.daysAgo, [o.line], 'Nhập dư (khuyến mãi NCC)');

  // ---------------------------------------------------------------- hóa đơn điện tử cho các đơn đã bán
  console.log('Phát hành hóa đơn điện tử (nhà cung cấp giả lập)...');
  const invoicing = new InvoicingService(db, new FakeInvoiceProvider('ok'));
  const registry = new EventHandlerRegistry();
  registry.register({ consumer: 'invoicing', eventType: 'OrderCompleted', handle: async (tx, e) => void (await invoicing.createForOrder(tx, e.payload as OrderCompletedPayload)) });
  registry.register({ consumer: 'invoicing', eventType: 'OrderVoided', handle: (tx, e) => invoicing.onOrderVoided(tx, e.payload as { orderId: string; reason: string }) });
  const processor = new OutboxProcessor(db, registry);
  let jobs: DispatchJob[] = [];
  while (await processor.relayBatch(async (js) => void (jobs = jobs.concat(js)), 500)) { /* tiếp */ }
  for (const j of jobs) await processor.handle(j);
  while ((await invoicing.processDue(200)) > 0) { /* tiếp */ }
  // Giờ phát hành = giờ bán + vài giây (dữ liệu lịch sử)
  await db.execute(sql`
    UPDATE invoices i SET issued_at = o.sold_at + interval '3 seconds', created_at = o.sold_at, updated_at = o.sold_at + interval '3 seconds'
    FROM invoice_orders io JOIN orders o ON o.id = io.order_id
    WHERE io.invoice_id = i.id AND i.tenant_id = ${tenant.id}
  `);
  await db.execute(sql`
    UPDATE invoice_events e SET occurred_at = o.sold_at + interval '2 seconds'
    FROM invoice_orders io JOIN orders o ON o.id = io.order_id
    WHERE io.invoice_id = e.invoice_id AND io.order_id IN (SELECT id FROM orders WHERE tenant_id = ${tenant.id})
  `);
  // Vài hóa đơn cần chú ý trên trang quản lý: 1 bị từ chối, 1 không rõ kết quả, 2 đang chờ
  const recent = (
    await db.execute<{ id: string }>(sql`
      SELECT i.id FROM invoices i WHERE i.tenant_id = ${tenant.id} AND i.status = 'issued'
      ORDER BY i.created_at DESC LIMIT 4
    `)
  ).rows;
  const flags: [string, string, string | null][] = [
    ['failed', 'Mã số thuế người mua không hợp lệ (giả lập)', null],
    ['unknown', 'Hết thời gian chờ 15000ms (giả lập) — đang đối soát', "now() + interval '10 minutes'"],
    ['pending', '', null],
    ['pending', '', null],
  ];
  for (const [i, r] of recent.entries()) {
    const [status, err, retry] = flags[i];
    await db.execute(sql`
      UPDATE invoices SET status = ${status}::invoice_status, last_error = ${err || null},
        invoice_no = NULL, tax_authority_code = NULL, lookup_code = NULL, issued_at = NULL,
        next_retry_at = ${retry ? sql.raw(retry) : sql`NULL`}
      WHERE id = ${r.id}
    `);
  }

  // Đơn lịch sử: server "nhận" ngay lúc bán; phiếu nhập ghi sổ lúc nhận hàng
  await db.execute(sql`UPDATE orders SET received_at = sold_at + interval '1 second' WHERE tenant_id = ${tenant.id}`);
  await db.execute(sql`UPDATE purchase_receipts SET posted_at = received_at + interval '20 minutes' WHERE tenant_id = ${tenant.id}`);

  await new ReportingService(db).refresh();
  const [stats] = (
    await db.execute<{ orders: string; revenue: string; invoices: string }>(sql`
      SELECT (SELECT COUNT(*) FROM orders WHERE tenant_id = ${tenant.id} AND status = 'completed') AS orders,
             (SELECT COALESCE(SUM(total), 0) FROM orders WHERE tenant_id = ${tenant.id} AND status = 'completed') AS revenue,
             (SELECT COUNT(*) FROM invoices WHERE tenant_id = ${tenant.id} AND status = 'issued') AS invoices
    `)
  ).rows;
  console.log(`\nXong sau ${Math.round((Date.now() - started) / 1000)}s.`);
  console.log(`  ${products.length} sản phẩm · ${stats.orders} đơn · doanh thu ${Number(stats.revenue).toLocaleString('vi-VN')}đ · ${stats.invoices} hóa đơn đã phát hành`);
  console.log('  Đăng nhập (cửa hàng "demo"): admin/admin123 · quanly/quanly123 · thungan/thungan123 · thukho/thukho123');
  console.log(`  Quét thử ở POS: ${ean13('893000000001')} (sữa Vinamilk hộp), ${ean13('893000000003')} (thùng 48), mã cân ${ean13('201000101234')} (1,234 kg ba rọi)`);
  await pool.end();

  // ================================================================ mô phỏng lịch sử
  async function simulate() {
    // Tồn đầu kỳ (ngày đầu tiên)
    await receive(DAYS, products.map((p) => restockLine(p, DAYS, Math.max(7, p.restockEvery))).filter(isLine), 'Tồn đầu kỳ');
    const nextRestock = new Map(products.map((p) => [p.id, DAYS - p.restockEvery]));
    const cashiers = [
      { device: 'Q1', user: users.thungan },
      { device: 'Q2', user: users.thungan2 },
    ];
    const buyers = [
      { name: 'Công ty TNHH Thương mại Minh Phát', taxCode: '0315678912', address: '45 Lê Đức Thọ, Gò Vấp, TP.HCM', email: 'ketoan@minhphat.vn' },
      { name: 'Công ty CP Dịch vụ Ăn uống Sao Mai', taxCode: '0309876543', address: '12 Phan Văn Trị, Gò Vấp, TP.HCM', email: 'hoadon@saomai.vn' },
    ];
    const voidReasons = ['Khách đổi ý', 'Quét nhầm sản phẩm', 'Khách không đủ tiền', 'Nhập sai số lượng'];
    // Phân bố giờ mua: sáng sớm, trưa, chiều tối đông
    const hourWeights: [number, number][] = [[6, 2], [7, 6], [8, 5], [9, 3], [10, 3], [11, 6], [12, 6], [13, 3], [14, 2], [15, 3], [16, 4], [17, 8], [18, 10], [19, 9], [20, 6], [21, 3]];
    const nowHourVN = (Date.now() + VN - (vnToday + VN)) / 3600_000;
    let orderCount = 0;

    for (let daysAgo = DAYS; daysAgo >= 0; daysAgo--) {
      // 1) Nhập hàng buổi sáng
      if (daysAgo < DAYS) {
        const due = products.filter(
          (p) => nextRestock.get(p.id)! >= daysAgo && !(p.stopRestockFromDay !== undefined && DAYS - daysAgo >= p.stopRestockFromDay),
        );
        if (due.length) {
          const stock = new Map(
            (
              await db.execute<{ product_id: string; q: string }>(sql`
                SELECT product_id, quantity::text AS q FROM product_stock WHERE store_id = ${store.id}
              `)
            ).rows.map((r) => [r.product_id, Number(r.q)]),
          );
          const lines = due.map((p) => restockLine(p, daysAgo, p.restockEvery, stock.get(p.id) ?? 0)).filter(isLine);
          if (lines.length) await receive(daysAgo, lines);
        }
        for (const p of due) nextRestock.set(p.id, daysAgo - p.restockEvery);
      }

      // 1b) Thủ kho hủy hàng đã hết hạn (như ngoài đời: kiểm kệ mỗi sáng)
      const expired = (
        await db.execute<{ lot_id: string; quantity: string }>(sql`
          SELECT b.lot_id, b.quantity::text FROM stock_balances b JOIN lots l ON l.id = b.lot_id
          WHERE b.store_id = ${store.id} AND b.quantity > 0 AND l.expiry_date < ${vnDate(-daysAgo)}::date
        `)
      ).rows;
      for (const e of expired) {
        await inventory.writeOff(stockKeeper, store.id, { lotId: e.lot_id, quantity: e.quantity, reason: 'Hết hạn sử dụng', occurredAt: at(daysAgo, 6.2) });
      }

      // 2) Mở ca 2 quầy
      const shifts = [];
      for (const c of cashiers) {
        shifts.push({
          ...c,
          shift: await sales.openShift(c.user, store.id, { id: uuid(), deviceId: c.device, openingCash: 1_000_000, openedAt: at(daysAgo, 6).toISOString() }),
        });
      }

      // 3) Bán hàng
      const dow = new Date(vnToday + VN - daysAgo * 86_400_000).getUTCDay();
      let n = Math.round(ORDERS_PER_DAY * (dow === 0 || dow === 6 ? 1.25 : 1) * between(0.85, 1.15));
      if (daysAgo === 0) n = Math.round((n * Math.max(0, Math.min(16, nowHourVN - 6))) / 16); // hôm nay: tới giờ hiện tại
      const times = Array.from({ length: n }, () => {
        const [h] = pickWeighted(hourWeights, (x) => x[1]);
        return Math.min(h + rand(), daysAgo === 0 ? nowHourVN - 0.05 : 21.99);
      }).sort((a, b) => a - b);
      let seq = 0;

      for (const hour of times) {
        const s = shifts[chance(0.55) ? 0 : 1];
        const lines = buildLines();
        if (!lines.length) continue;
        let input: OrderInput = {
          id: uuid(),
          shiftId: s.shift.id,
          deviceId: s.device,
          orderNo: `${s.device}-${vnDate(-daysAgo).replace(/-/g, '')}-${String(++seq).padStart(4, '0')}`,
          soldAt: at(daysAgo, hour).toISOString(),
          lines,
          payments: [],
          buyer: chance(0.02) ? buyers[randInt(0, buyers.length - 1)] : null,
        };
        // Thử bán; hết hàng thì khách bỏ món đó (như ngoài đời)
        for (let attempt = 0; attempt < 5 && input.lines.length; attempt++) {
          const total = input.lines.reduce((s, l) => s + lineAmount(l.quantity, l.unitPrice) - (l.discount ?? 0), 0);
          input = { ...input, payments: payFor(total) };
          try {
            await sales.createOrder(s.user, store.id, input);
            orderCount++;
            if (chance(0.004)) {
              const voidAt = new Date(new Date(input.soldAt).getTime() + randInt(1, 5) * 60_000);
              await sales.voidOrder(users.quanly, input.id, voidReasons[randInt(0, voidReasons.length - 1)], async () => {}, voidAt);
            }
            break;
          } catch (e) {
            if (!(e instanceof InsufficientStockException)) throw e;
            input = { ...input, lines: input.lines.filter((l) => l.productId !== e.productId) };
          }
        }
      }

      // 4) Chốt ca (đa số khớp két, thỉnh thoảng lệch vài nghìn)
      for (const s of shifts) {
        const summary = await sales.shiftSummary(tenant.id, s.shift.id);
        const diff = chance(0.15) ? -randInt(1, 10) * 1000 : 0;
        const closedAt = daysAgo === 0 ? new Date(Math.max(Date.now() - 60_000, at(0, 6.5).getTime())) : at(daysAgo, 22.2);
        await sales.closeShift(s.user, s.shift.id, { countedCash: summary.expectedCash + diff, note: diff ? 'Thiếu tiền lẻ' : undefined, closedAt });
      }
      if (daysAgo % 5 === 0 || daysAgo === 0) process.stdout.write(`  … còn ${daysAgo} ngày, ${orderCount} đơn\n`);
    }
  }

  function buildLines(): OrderInput['lines'] {
    const k = pickWeighted([[1, 30], [2, 27], [3, 18], [4, 12], [5, 8], [6, 5]] as [number, number][], (x) => x[1])[0];
    const chosen = new Set<SimProduct>();
    while (chosen.size < k) chosen.add(pickWeighted(products, (p) => p.weight));
    return [...chosen].map((p) => {
      if (p.byWeight) {
        const kg = Math.round(between(0.25, 1.2) * 200) / 200; // làm tròn 5g
        return { productId: p.id, barcodeId: null, unitName: 'kg', unitFactor: 1, quantity: kg, unitPrice: p.price, discount: 0 };
      }
      const r = rand();
      const pack = p.packs.length && r < 0.06 ? p.packs[r < 0.015 && p.packs.length > 1 ? p.packs.length - 1 : 0] : null;
      if (pack) return { productId: p.id, barcodeId: pack.barcodeId, unitName: pack.unitName, unitFactor: pack.factor, quantity: 1, unitPrice: pack.price, discount: 0 };
      const q = chance(0.75) ? 1 : chance(0.7) ? 2 : randInt(3, 6);
      return { productId: p.id, barcodeId: p.baseBarcodeId, unitName: p.row[2], unitFactor: 1, quantity: q, unitPrice: p.price, discount: 0 };
    });
  }

  function payFor(total: number): OrderInput['payments'] {
    const r = rand();
    if (r < 0.58) {
      const options = [Math.ceil(total / 1000) * 1000, Math.ceil(total / 10_000) * 10_000, Math.ceil(total / 50_000) * 50_000, Math.ceil(total / 100_000) * 100_000, 500_000].filter((x) => x >= total);
      return [{ method: 'cash', amount: total, tendered: options[randInt(0, options.length - 1)] }];
    }
    if (r < 0.95) return [{ method: 'bank_transfer', amount: total, reference: `FT${randInt(10_000_000, 99_999_999)}` }];
    return [{ method: 'card', amount: total, reference: `POS${randInt(100_000, 999_999)}` }];
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
