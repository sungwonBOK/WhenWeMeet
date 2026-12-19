"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { buildExternalUrl } from "@/lib/installPath";
import { useInstall } from "@/lib/useInstall";

interface InstallButtonProps {
  className: string;
  children: ReactNode;
}

/** 누르면 그 기기에서 가장 짧은 방법으로 설치를 시작한다. */
export function InstallButton({ className, children }: InstallButtonProps) {
  const router = useRouter();
  const { path, canPrompt, install } = useInstall();

  return (
    <button
      className={className}
      type="button"
      onClick={() => {
        if (canPrompt) {
          void install();
          return;
        }
        if (path === "kakao") {
          window.location.href = buildExternalUrl(
            `${window.location.origin}/install`,
          );
        }
        // 카카오톡에서 이동하지 못했을 때도 이 화면에 다음 방법이 남는다.
        router.push("/install");
      }}
    >
      {children}
    </button>
  );
}
