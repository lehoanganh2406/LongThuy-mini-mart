'use client';

import type { ReactNode } from 'react';
import { CartProvider } from '@/lib/cart';
import { ShopProvider } from '@/lib/shop';
import { ToastProvider } from '@/lib/toast';
import { Footer } from './Footer';
import { Header } from './Header';
import { MiniCart } from './MiniCart';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ShopProvider>
      <CartProvider>
        <ToastProvider>
          <a href="#main" className="skip-link">
            Bỏ qua tới nội dung
          </a>
          <Header />
          <main id="main" className="main">
            {children}
          </main>
          <Footer />
          <MiniCart />
        </ToastProvider>
      </CartProvider>
    </ShopProvider>
  );
}
