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
