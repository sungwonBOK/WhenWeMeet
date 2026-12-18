"use client";

import Link from "next/link";
import { useState } from "react";
import { copyText } from "@/lib/clipboard";
import { buildExternalUrl } from "@/lib/installPath";
import { useInstall } from "@/lib/useInstall";

function ShareIcon() {
  return (
    <svg aria-hidden="true" className="step-icon" viewBox="0 0 24 24">
      <path d="M12 15V3m0 0L8 7m4-4 4 4M7 11H5v10h14V11h-2" />
    </svg>
  );
}

function MenuIcon() {
  return (
    <svg aria-hidden="true" className="step-icon dots" viewBox="0 0 24 24">
      <circle cx="12" cy="5" r="2" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="12" cy="19" r="2" />
    </svg>
  );
}

/** 삼성 인터넷의 줄 세 개 메뉴. */
function LinesIcon() {
  return (
    <svg aria-hidden="true" className="step-icon" viewBox="0 0 24 24">
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  );
}

function AddIcon() {
  return (
    <svg aria-hidden="true" className="step-icon" viewBox="0 0 24 24">
      <path d="M4 4h16v16H4zM12 8v8m-4-4h8" />
    </svg>
  );
}

function IphoneSteps() {
  return (
    <ol className="install-steps">
      <li>
        <ShareIcon />
        <span>
          <strong>공유 버튼</strong>을 누르세요. 화면 아래나 위에 있고, 안 보이면
          점 세 개(···) 안에 있습니다.
        </span>
      </li>
      <li>
        <AddIcon />
        <span>
          목록을 아래로 내려 <strong>&lsquo;홈 화면에 추가&rsquo;</strong>를
          누르세요.
        </span>
      </li>
      <li>
        <b className="step-icon">추가</b>
        <span>
          오른쪽 위 <strong>&lsquo;추가&rsquo;</strong>를 누르면 끝입니다.
        </span>
      </li>
    </ol>
  );
}

function AndroidSteps() {
  return (
    <ol className="install-steps">
      <li>
        <span className="icon-pair">
          <MenuIcon />
          <LinesIcon />
        </span>
        <span>
          <strong>메뉴 버튼</strong>을 누르세요. Chrome은 오른쪽 위 점 세 개, 삼성
          인터넷은 오른쪽 아래 줄 세 개입니다.
        </span>
      </li>
      <li>
        <AddIcon />
        <span>
          <strong>&lsquo;홈 화면에 추가&rsquo;</strong> 또는{" "}
          <strong>&lsquo;앱 설치&rsquo;</strong>를 누르세요.
        </span>
      </li>
      <li>
        <b className="step-icon">설치</b>
        <span>
          <strong>&lsquo;설치&rsquo;</strong> 또는{" "}
          <strong>&lsquo;추가&rsquo;</strong>를 누르면 끝입니다.
        </span>
      </li>
    </ol>
  );
}

/** 휴대폰 종류에 맞춰 설치 방법을 한 단계씩 보여 준다. */
export function InstallGuide() {
  const { path, isInstalled, canPrompt, install } = useInstall();
  const [copied, setCopied] = useState<boolean>();

  if (!path) return null;

  if (isInstalled) {
    return (
      <section className="panel highlight">
        <h1>설치되어 있습니다</h1>
        <p>휴대폰 첫 화면(홈 화면)에서 초록색 아이콘을 누르면 바로 열립니다.</p>
        <Link className="button full" href="/">
          홈으로
        </Link>
      </section>
    );
  }

  return (
    <section className="panel">
      <h1>휴대폰에 앱으로 설치하기</h1>
      <p className="muted">
        휴대폰 첫 화면(홈 화면)에 아이콘이 생겨 바로 열 수 있습니다. 무료이고
        용량을 거의 쓰지 않습니다.
      </p>

      {path === "kakao" ? (
        <>
          <p>
            <strong>지금은 카카오톡 안에서 보고 있어서 설치할 수 없습니다.</strong>{" "}
            아래 버튼을 누르면 휴대폰의 인터넷 앱에서 이 화면이 다시 열립니다.
          </p>
          <a
            className="button full"
            href={buildExternalUrl(`${window.location.origin}/install`)}
          >
            인터넷 앱으로 열기
          </a>
          <p className="hint">
            버튼이 안 되면 화면 구석의 공유나 점 세 개 버튼에서 &lsquo;다른
            브라우저로 열기&rsquo;를 누르세요.
          </p>
        </>
      ) : null}

      {path === "ios" ? <IphoneSteps /> : null}

      {path === "android" && canPrompt ? (
        <button className="button full" type="button" onClick={install}>
          지금 설치하기
        </button>
      ) : null}
      {path === "android" && !canPrompt ? <AndroidSteps /> : null}

      {path === "ios" || path === "android" ? (
        <p className="hint">
          설치한 앱을 처음 열면 카카오 로그인을 한 번 더 해야 할 수 있습니다.
        </p>
      ) : null}

      {path === "none" ? (
        <>
          <p>
            휴대폰의 Safari나 Chrome에서 아래 주소를 열면 설치 방법이 나옵니다.
          </p>
          <p className="address">{`${window.location.host}/install`}</p>
          <button
            className="button full"
            type="button"
            onClick={async () =>
              setCopied(await copyText(`${window.location.origin}/install`))
            }
          >
            주소 복사
          </button>
          <p className="hint" role="status">
            {copied === true
              ? "복사했습니다. 카카오톡 나와의 채팅에 보내서 휴대폰으로 여세요."
              : null}
            {copied === false ? "복사하지 못했습니다. 주소를 직접 입력해 주세요." : null}
          </p>
          <h2>아이폰</h2>
          <IphoneSteps />
          <h2>안드로이드</h2>
          <AndroidSteps />
        </>
      ) : null}
    </section>
  );
}
