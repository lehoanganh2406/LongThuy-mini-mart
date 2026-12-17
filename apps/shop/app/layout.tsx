import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Providers } from '@/components/Providers';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Đi chợ online — giao nhanh trong 2 giờ', template: '%s | Đi chợ online' },
  description: 'Đặt rau củ, thịt cá, đồ uống và hàng tiêu dùng online — giao tận nơi hoặc đến lấy tại cửa hàng.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#15803d',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
