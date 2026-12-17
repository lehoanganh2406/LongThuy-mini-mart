import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isValidEan13, parseScaleBarcode } from '../src/modules/catalog/scale-barcode';
import { hashPassword, verifyPassword } from '../src/modules/iam/password';
import { fromMilli, lineAmount, toMilli } from '../src/common/quantity';

describe('Mã vạch cân EAN-13', () => {
  it('kiểm tra số check', () => {
    assert.ok(isValidEan13('8934563138165'));
    assert.ok(!isValidEan13('8934563138166'));
    assert.ok(!isValidEan13('12345'));
  });
  it('đọc PLU và trọng lượng', () => {
    assert.deepEqual(parseScaleBarcode('2000001012345'), { plu: '00001', mode: 'weight', value: 1234 });
  });
  it('bỏ qua mã không phải tiền tố cân', () => {
    assert.equal(parseScaleBarcode('8934563138165'), null);
  });
});

describe('Số lượng', () => {
  it('không lỗi số thực', () => {
    assert.equal(fromMilli(toMilli(0.1) + toMilli(0.2)), '0.300');
    assert.equal(lineAmount('1.234', 150000), 185100);
  });
});

describe('Mật khẩu', () => {
  it('băm và kiểm tra', async () => {
    const h = await hashPassword('admin123');
    assert.match(h, /^scrypt\$/);
    assert.ok(await verifyPassword('admin123', h));
    assert.ok(!(await verifyPassword('sai', h)));
    assert.notEqual(h, await hashPassword('admin123')); // salt ngẫu nhiên
  });
});

describe('Nhận diện ảnh tải lên (magic bytes)', async () => {
  const { detectImageType } = await import('../src/modules/media/media.service');
  it('nhận JPEG / PNG / WebP theo nội dung', () => {
    assert.equal(detectImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0])), 'jpg');
    assert.equal(detectImageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])), 'png');
    assert.equal(detectImageType(Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 ')])), 'webp');
  });
  it('từ chối file giả mạo đuôi ảnh (HTML, SVG, văn bản)', () => {
    assert.equal(detectImageType(Buffer.from('<html><script>alert(1)</script>')), null);
    assert.equal(detectImageType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')), null);
    assert.equal(detectImageType(Buffer.alloc(0)), null);
  });
});
