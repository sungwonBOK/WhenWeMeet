import type { Metadata } from "next";
import { InstallGuide } from "@/components/InstallGuide";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: "앱으로 설치하기 - 언제 만날래?",
  description: "언제 만날래?를 휴대폰 홈 화면에 설치하는 방법입니다.",
};

export default function InstallPage() {
  return (
    <main className="shell">
      <SiteHeader />
      <InstallGuide />
    </main>
  );
}
