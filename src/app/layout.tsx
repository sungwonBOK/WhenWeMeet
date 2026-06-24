import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "언제 만날래?",
  description: "카카오톡 기반 모임 일정 조율 앱",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}

