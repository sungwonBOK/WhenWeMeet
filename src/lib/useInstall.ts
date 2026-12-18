"use client";

import { useCallback, useEffect, useState } from "react";
import { getInstallPath, type InstallPath } from "@/lib/installPath";

/** 안드로이드 브라우저가 설치할 수 있을 때 보내 주는 이벤트. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<{ outcome: "accepted" | "dismissed" }>;
}

declare global {
  interface Window {
    wwmInstallPrompt?: InstallPromptEvent;
  }
}

export function useInstall() {
  /** 확인하기 전에는 undefined. */
  const [path, setPath] = useState<InstallPath>();
  const [isInstalled, setIsInstalled] = useState(false);
  const [canPrompt, setCanPrompt] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const onInstallable = () => setCanPrompt(Boolean(window.wwmInstallPrompt));
    const onInstalled = () => setIsInstalled(true);

    setIsInstalled(standalone);
    setPath(getInstallPath(navigator.userAgent, standalone));
    onInstallable();
    window.addEventListener("wwm-installable", onInstallable);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("wwm-installable", onInstallable);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    const prompt = window.wwmInstallPrompt;
    if (!prompt) return;
    // 한 번만 쓸 수 있는 이벤트다.
    window.wwmInstallPrompt = undefined;
    setCanPrompt(false);
    const { outcome } = await prompt.prompt();
    if (outcome === "accepted") setIsInstalled(true);
  }, []);

  return { path, isInstalled, canPrompt, install };
}
