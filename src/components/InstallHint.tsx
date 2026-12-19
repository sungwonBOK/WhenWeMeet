"use client";

import { useEffect, useState } from "react";
import { InstallButton } from "@/components/InstallButton";
import { loadValue, storeValue } from "@/lib/sessionDraft";
import { useInstall } from "@/lib/useInstall";

const DISMISSED_KEY = "wwm:install-hint-dismissed";

/** 휴대폰으로 첫 화면을 연 사람에게 설치할 수 있다고 알린다. */
export function InstallHint() {
  const { path, isInstalled } = useInstall();
  const [isDismissed, setIsDismissed] = useState(true);

  useEffect(() => {
    setIsDismissed(Boolean(loadValue<boolean>("local", DISMISSED_KEY)));
  }, []);

  if (!path || path === "none" || isInstalled || isDismissed) return null;

  return (
    <section className="panel install-hint">
      <p>
        <strong>앱처럼 쓸 수 있어요</strong>
        <br />
        <span className="muted">휴대폰 첫 화면에 아이콘을 만듭니다.</span>
      </p>
      <InstallButton className="button">설치하기</InstallButton>
      <button
        className="link-button quiet"
        type="button"
        onClick={() => {
          storeValue("local", DISMISSED_KEY, true);
          setIsDismissed(true);
        }}
      >
        닫기
      </button>
    </section>
  );
}
