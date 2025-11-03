// app/layout.tsx
import './globals.css';
import type { Metadata, Viewport } from 'next';
import SiteHeader from './_components/SiteHeader';
import TopGapClamp from './_components/TopGapClamp';

export const metadata: Metadata = {
  title: 'Essay Checker',
  description: '英文作文偵錯與 GPT 改寫',
};

/** ✅ 補上 viewport，確保行動裝置正確縮放（響應式關鍵） */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,       // 可選：允許放大以提升可近用性
  viewportFit: 'cover',  // 可選：為瀏海螢幕留白
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant">
      <body>
        {/* 全站導覽 */}
        <SiteHeader />

        {/* ✅ 統一包一層 page 容器，方便精準收斂頂部間距 */}
        <main id="app-main" className="ec-main" role="main" aria-label="Main content">
          {/* ✅ 換頁時把頂部間距壓到 8px（你原本邏輯保留） */}
          <TopGapClamp gap="8px" />
          {children}
        </main>
      </body>
    </html>
  );
}
