import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "언제 만날래?",
  appleWebApp: { title: "언제 만날래?", statusBarStyle: "default" },
  description: "되는 시간을 칠하면 가장 많이 모일 수 있는 시간을 찾아 줍니다.",
};

export const viewport: Viewport = {
  themeColor: "#fbfaf7",
  viewportFit: "cover",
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

