/**
 * Dữ liệu demo: pnpm db:seed
 * Đăng nhập: tenant "demo" — admin / admin123 (chủ), thungan / thungan123 (thu ngân)
 */
import 'reflect-metadata';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '../infra/database/schema';
import { hashPassword } from '../modules/iam/password';
import { CatalogService } from '../modules/catalog/catalog.service';
import { InventoryService } from '../modules/inventory/inventory.service';
import { PurchasingService } from '../modules/purchasing/purchasing.service';

try {
  process.loadEnvFile('../../.env');
} catch {
  /* dùng biến môi trường */
}

/** Thêm số kiểm tra EAN-13 cho 12 chữ số đầu. */
function ean13(first12: string) {
  const sum = [...first12].reduce((s, d, i) => s + Number(d) * (i % 2 === 0 ? 1 : 3), 0);
  return first12 + ((10 - (sum % 10)) % 10);
}
const daysFromNow = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool, { schema, casing: 'snake_case' });

  const [existing] = await db.select().from(schema.tenants).where(eq(schema.tenants.code, 'demo'));
  if (existing) {
    console.log('Đã có tenant "demo" — bỏ qua. (Xóa DB để seed lại.)');
    await pool.end();
    return;
  }

  const [tenant] = await db.insert(schema.tenants).values({ code: 'demo', name: 'Siêu thị mini Demo' }).returning();
  const [store] = await db
    .insert(schema.stores)
    .values({ tenantId: tenant.id, name: 'Cửa hàng 1', address: 'Q. Gò Vấp, TP.HCM' })
    .returning();
  const [owner, cashier] = await db
    .insert(schema.users)
    .values([
      { tenantId: tenant.id, username: 'admin', fullName: 'Chủ cửa hàng', passwordHash: await hashPassword('admin123') },
      { tenantId: tenant.id, username: 'thungan', fullName: 'Thu ngân A', passwordHash: await hashPassword('thungan123') },
    ])
    .returning();
  await db.insert(schema.userStoreRoles).values([
    { userId: owner.id, storeId: store.id, role: 'owner' },
    { userId: cashier.id, storeId: store.id, role: 'cashier' },
  ]);

  const catalog = new CatalogService(db);
  const inventory = new InventoryService(db);
  const purchasing = new PurchasingService(db, inventory);
  const t = tenant.id;

  const sua = await catalog.create(t, {
    sku: 'SUA180', name: 'Sữa tươi tiệt trùng 180ml', baseUnit: 'hộp', salePrice: 8000, vatRate: 8,
    tracksExpiry: true, minStock: 48, nearExpiryDays: 7, leadTimeDays: 2,
    barcodes: [
      { barcode: ean13('893000000001'), unitName: 'hộp' },
      { barcode: ean13('893000000002'), unitName: 'lốc 4', unitFactor: 4, salePrice: 31000 },
      { barcode: ean13('893000000003'), unitName: 'thùng 48', unitFactor: 48, salePrice: 360000 },
    ],
  });
  const nuoc = await catalog.create(t, {
    sku: 'NUOC500', name: 'Nước suối 500ml', baseUnit: 'chai', salePrice: 5000, vatRate: 8, minStock: 24,
    barcodes: [{ barcode: ean13('893000000011'), unitName: 'chai' }],
  });
  const bia = await catalog.create(t, {
    sku: 'BIA330', name: 'Bia lon 330ml', baseUnit: 'lon', salePrice: 15000, vatRate: 10, minStock: 48,
    tracksExpiry: true, nearExpiryDays: 30,
    barcodes: [
      { barcode: ean13('893000000021'), unitName: 'lon' },
      { barcode: ean13('893000000022'), unitName: 'thùng 24', unitFactor: 24, salePrice: 340000 },
    ],
  });
  const banhMi = await catalog.create(t, {
    sku: 'BANHMI', name: 'Bánh mì sandwich', baseUnit: 'ổ', salePrice: 12000, vatRate: 8,
    tracksExpiry: true, nearExpiryDays: 1, minStock: 10, leadTimeDays: 1,
    barcodes: [{ barcode: ean13('893000000031'), unitName: 'ổ' }],
  });
  const thit = await catalog.create(t, {
    sku: 'THITHEO', name: 'Thịt heo ba rọi', baseUnit: 'kg', salePrice: 150000, vatRate: 5,
    soldByWeight: true, tracksExpiry: true, nearExpiryDays: 1, pluCode: '00001', minStock: 3,
  });
  await catalog.create(t, {
    sku: 'MIGOI', name: 'Mì gói tôm chua cay', baseUnit: 'gói', salePrice: 4500, vatRate: 8, minStock: 60,
    barcodes: [{ barcode: ean13('893000000041'), unitName: 'gói' }],
  });

  const supplier = await purchasing.createSupplier(t, { name: 'Nhà phân phối A', phone: '0900000000' });
  const user = { userId: owner.id, tenantId: t };
  const receipt = await purchasing.createReceipt(user, store.id, {
    supplierId: supplier.id,
    lines: [
      { productId: sua.id, quantity: 24, unitCost: 6000, expiryDate: daysFromNow(5), lotCode: 'L-CU' }, // cận date
      { productId: sua.id, quantity: 48, unitCost: 6200, expiryDate: daysFromNow(60), lotCode: 'L-MOI' },
      { productId: nuoc.id, quantity: 48, unitCost: 3000 },
      { productId: bia.id, quantity: 48, unitCost: 11000, expiryDate: daysFromNow(180) },
      { productId: banhMi.id, quantity: 15, unitCost: 8000, expiryDate: daysFromNow(1) },
      { productId: thit.id, quantity: 5.5, unitCost: 110000, expiryDate: daysFromNow(2) },
    ],
  });
  await purchasing.postReceipt(user, receipt.id, async () => {});
  // Mì gói: không nhập → tồn 0, sẽ hiện trong danh sách cần nhập

  console.log('Seed xong.');
  console.log(`  tenant: demo   store: ${store.id}`);
  console.log('  admin / admin123 (chủ)   thungan / thungan123 (thu ngân)');
  console.log(`  quét thử: ${sua.barcodes[2].barcode} (thùng sữa), mã cân thịt 1,234 kg: ${ean13('200000101234')}`);
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
