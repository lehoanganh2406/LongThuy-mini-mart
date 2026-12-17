export function SkeletonGrid({ count = 8 }: { count?: number }) {
  return (
    <div className="grid" aria-busy="true" aria-label="Đang tải sản phẩm">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="card skeleton-card">
          <div className="sk sk-tile" />
          <div className="sk sk-line" />
          <div className="sk sk-line short" />
          <div className="sk sk-btn" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonBlock({ height = 160 }: { height?: number }) {
  return <div className="sk" style={{ height, borderRadius: 16 }} aria-hidden="true" />;
}

export function SkeletonPage() {
  return (
    <div className="container section" aria-busy="true">
      <SkeletonBlock height={180} />
      <div style={{ height: 24 }} />
      <SkeletonGrid count={8} />
    </div>
  );
}
