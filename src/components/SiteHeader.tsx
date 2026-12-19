"use client";

import Link from "next/link";
import type { MouseEvent } from "react";
import { InstallButton } from "@/components/InstallButton";
import { useInstall } from "@/lib/useInstall";

interface SiteHeaderProps {
  /** 첫 화면이면 홈 버튼 대신 앱 설치 버튼을 보여 준다. */
  isHome?: boolean;
  /** 떠나기 전에 확인이 필요하면 여기서 막는다. */
  onNavigate?: (event: MouseEvent) => void;
}

/** 모든 화면 맨 위에 있는 앱 이름과 홈·설치 버튼. */
export function SiteHeader({ isHome = false, onNavigate }: SiteHeaderProps) {
  const { path, isInstalled } = useInstall();

  return (
    <header className="site-header">
      <Link className="site-name" href="/" onClick={onNavigate}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img alt="" height={28} src="/icons/icon-192.png" width={28} />
        언제 만날래?
      </Link>
      {!isHome ? (
        <Link className="link-button" href="/" onClick={onNavigate}>
          홈으로
        </Link>
      ) : path && !isInstalled ? (
        <InstallButton className="chip">앱 설치</InstallButton>
      ) : null}
    </header>
  );
}
