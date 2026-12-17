import IORedis from 'ioredis';

/** Mỗi Queue/Worker BullMQ dùng kết nối riêng (Worker cần kết nối blocking). */
export function bullConnection() {
  return new IORedis(process.env.REDIS_URL ?? 'redis://localhost:6379', { maxRetriesPerRequest: null });
}

/** Tắt worker nền (vd. khi chạy nhiều instance API chỉ để phục vụ HTTP). */
export const workersEnabled = () => process.env.WORKERS_ENABLED !== 'false';
