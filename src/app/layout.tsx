import type { Metadata, Viewport } from "next";
import { Noto_Sans_KR } from "next/font/google";
import AppHeader from "@/components/AppHeader";
import "./globals.css";

const notoSansKr = Noto_Sans_KR({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-noto-kr",
  display: "swap"
});

export const metadata: Metadata = {
  title: "병용식품 HACCP 입고 점검일지",
  description: "원·부자재·포장재 입고 육안점검일지 디지털화 (병용식품-HP-01)"
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#ffffff"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={notoSansKr.variable}>
      <body className="font-sans antialiased text-slate-900 bg-slate-50 min-h-screen">
        <AppHeader />
        {children}
      </body>
    </html>
  );
}
