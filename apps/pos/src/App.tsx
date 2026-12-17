import { useEffect, useState } from 'react';

/** Trạng thái mạng — nền cho chế độ offline (tuần 7–8). */
function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

export function App() {
  const online = useOnline();
  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: 24 }}>
      <h1>POS cửa hàng</h1>
      <p>Mạng: {online ? 'đang online' : 'OFFLINE — đơn sẽ lưu cục bộ và đồng bộ sau'}</p>
    </main>
  );
}
