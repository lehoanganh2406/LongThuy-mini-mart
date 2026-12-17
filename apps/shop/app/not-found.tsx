import Link from 'next/link';

export const metadata = { title: 'Không tìm thấy trang' };

export default function NotFound() {
  return (
    <div className="container section">
      <div className="empty">
        <div className="empty-icon" aria-hidden="true">
          🧭
        </div>
        <h1>Không tìm thấy trang</h1>
        <p>Trang bạn tìm không tồn tại hoặc đã được chuyển đi.</p>
        <Link href="/" className="btn btn-primary">
          Về trang chủ
        </Link>
      </div>
    </div>
  );
}
