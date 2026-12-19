import type { Metadata, Viewport } from "next";
import { VisitAnalytics } from "@/components/VisitAnalytics";
import { SITE_URL } from "@/lib/siteUrl";
import { CAPTURE_INSTALL_PROMPT } from "@/lib/installPrompt";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "언제 만날래? - 모임 약속 시간 조율",
  openGraph: {
    title: "언제 만날래?",
    description: "되는 시간을 칠하면 가장 많이 모일 수 있는 시간을 찾아 줍니다.",
    siteName: "언제 만날래?",
    locale: "ko_KR",
    type: "website",
  },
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
      <body>
        <script dangerouslySetInnerHTML={{ __html: CAPTURE_INSTALL_PROMPT }} />
        {children}
        <VisitAnalytics />
      </body>
    </html>
  );
}

