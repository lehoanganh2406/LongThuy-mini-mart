const API_URL = process.env.API_URL ?? 'http://localhost:3001';

type Health = { status: string; db: string; redis: string };

async function getHealth(): Promise<Health | null> {
  try {
    const res = await fetch(`${API_URL}/api/health`, { cache: 'no-store' });
    return res.ok ? res.json() : null;
  } catch {
    return null;
  }
}

export default async function Home() {
  const health = await getHealth();
  return (
    <main>
      <h1>Trang quản lý</h1>
      <p>
        API:{' '}
        {health
          ? `${health.status} (db: ${health.db}, redis: ${health.redis})`
          : 'không kết nối được — đã chạy pnpm dev:api chưa?'}
      </p>
    </main>
  );
}
