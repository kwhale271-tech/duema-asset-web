import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "デュエマ資産帳 | 簡単カード管理サイト！",
  description: "デュエル・マスターズの所持カードを管理し、カードラッシュ買取価格で資産を追う非公式ツールです。",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
