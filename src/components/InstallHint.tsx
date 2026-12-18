"use client";

import { useEffect, useState } from "react";
import {
  buildExternalUrl,
  getInstallPath,
  type InstallPath,
} from "@/lib/installPath";
import { loadValue, storeValue } from "@/lib/sessionDraft";

const DISMISSED_KEY = "wwm:install-hint-dismissed";

/** 안드로이드 브라우저가 설치할 수 있을 때 보내 주는 이벤트. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<{ outcome: "accepted" | "dismissed" }>;
}

/** 모임장에게 홈 화면 설치 방법을 알려 준다. */
export function InstallHint() {
  const [path, setPath] = useState<InstallPath>("none");
  const [prompt, setPrompt] = useState<InstallPromptEvent>();

  useEffect(() => {
    if (loadValue<boolean>("local", DISMISSED_KEY)) return;

    const isInstalled =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setPath(getInstallPath(navigator.userAgent, isInstalled));

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => setPath("none");
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (path === "none") return null;

  return (
    <section className="panel">
      <div className="section-title">
        <h2>앱처럼 쓰기</h2>
        <button
          className="link-button quiet"
          type="button"
          onClick={() => {
            storeValue("local", DISMISSED_KEY, true);
            setPath("none");
          }}
        >
          그만 보기
        </button>
      </div>
      <p className="muted">
        홈 화면에 추가하면 아이콘을 눌러 내 약속을 바로 열 수 있습니다.
      </p>

      {path === "kakao" ? (
        <>
          <a
            className="button secondary full"
            href={buildExternalUrl(window.location.origin)}
          >
            기본 브라우저로 열기
          </a>
          <p className="hint">
            카카오톡 안에서는 추가할 수 없습니다. 브라우저에서 한 번 더 로그인하면
            이 안내가 다시 나옵니다.
          </p>
        </>
      ) : null}

      {path === "ios" ? (
        <ol className="steps">
          <li>Safari의 공유 버튼(네모에서 위로 나가는 화살표)을 누르세요.</li>
          <li>&lsquo;홈 화면에 추가&rsquo;를 누르세요.</li>
          <li>오른쪽 위 &lsquo;추가&rsquo;를 누르세요.</li>
        </ol>
      ) : null}

      {path === "android" && prompt ? (
        <button
          className="button secondary full"
          type="button"
          onClick={async () => {
            // 이 이벤트는 한 번만 쓸 수 있다.
            setPrompt(undefined);
            await prompt.prompt();
          }}
        >
          홈 화면에 추가
        </button>
      ) : null}
      {path === "android" && !prompt ? (
        <ol className="steps">
          <li>브라우저의 메뉴 버튼(점 세 개나 줄 세 개)을 누르세요.</li>
          <li>&lsquo;홈 화면에 추가&rsquo; 또는 &lsquo;앱 설치&rsquo;를 누르세요.</li>
        </ol>
      ) : null}
    </section>
  );
}
