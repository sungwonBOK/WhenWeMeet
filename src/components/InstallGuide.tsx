"use client";

import Link from "next/link";
import { useState } from "react";
import { copyText } from "@/lib/clipboard";
import {
  buildChromeUrl,
  buildExternalUrl,
  buildIosBrowserUrls,
  getMenuGuide,
  type MenuGuide,
} from "@/lib/installPath";
import { useInstall } from "@/lib/useInstall";

const ICON_PATHS: Record<MenuGuide["icon"] | "add", string> = {
  share: "M12 15V3m0 0L8 7m4-4 4 4M7 11H5v10h14V11h-2",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  dots: "M12 5v.01M12 12v.01M12 19v.01",
  lines: "M4 6h16M4 12h16M4 18h16",
  add: "M4 4h16v16H4zM12 8v8m-4-4h8",
};

const ICON_NAMES: Record<MenuGuide["icon"], string> = {
  share: "공유 버튼",
  more: "점 세 개 버튼",
  dots: "점 세 개 버튼",
  lines: "줄 세 개 버튼",
};

const SPOT_NAMES: Record<MenuGuide["spot"], string> = {
  bottom: "맨 아래 가운데",
  "bottom-right": "맨 아래 오른쪽",
  "top-right": "맨 위 오른쪽",
};

function Icon({ name }: { name: keyof typeof ICON_PATHS }) {
  return (
    <svg
      aria-hidden="true"
      className={`step-icon ${name === "more" || name === "dots" ? "dots" : ""}`}
      viewBox="0 0 24 24"
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}

function Steps({ guide, isIos }: { guide: MenuGuide; isIos: boolean }) {
  return (
    <ol className="install-steps">
      <li>
        <Icon name={guide.icon} />
        <span>
          화면 {SPOT_NAMES[guide.spot]}의 <strong>{ICON_NAMES[guide.icon]}</strong>
          을 누르세요.
        </span>
      </li>
      {guide.icon === "more" ? (
        <li>
          <Icon name="share" />
          <span>
            <strong>&lsquo;공유&rsquo;</strong>를 누르세요.
          </span>
        </li>
      ) : null}
      <li>
        <Icon name="add" />
        {guide.icon === "lines" ? (
          <span>
            <strong>&lsquo;현재 페이지 추가&rsquo;</strong>를 누르고{" "}
            <strong>&lsquo;홈 화면&rsquo;</strong>을 고르세요. &lsquo;앱
            설치&rsquo;가 보이면 그것을 누르세요.
          </span>
        ) : (
          <span>
            {isIos ? "목록을 위로 밀어 올려 " : ""}
            <strong>&lsquo;홈 화면에 추가&rsquo;</strong>를 누르세요.
          </span>
        )}
      </li>
      <li>
        <b className="step-icon">{isIos ? "추가" : "설치"}</b>
        <span>
          {isIos ? (
            <>
              오른쪽 위 <strong>&lsquo;추가&rsquo;</strong>를 누르면 끝입니다.
            </>
          ) : (
            <>
              <strong>&lsquo;설치&rsquo;</strong> 또는{" "}
              <strong>&lsquo;추가&rsquo;</strong>를 누르면 끝입니다.
            </>
          )}
        </span>
      </li>
    </ol>
  );
}

/** 브라우저 버튼이 있는 쪽 화면 끝에 붙어, 그 버튼을 가리킨다. */
function Pointer({ guide }: { guide: MenuGuide }) {
  return (
    <div aria-hidden="true" className={`install-pointer ${guide.spot}`}>
      <span>
        여기 <Icon name={guide.icon} /> 를 누르세요
      </span>
      <i>{guide.spot === "top-right" ? "↑" : "↓"}</i>
    </div>
  );
}

function CopyAddress({ isBackup = false }: { isBackup?: boolean }) {
  const [copied, setCopied] = useState<boolean>();

  return (
    <>
      <p className="address">{`${window.location.host}/install`}</p>
      <button
        className={`button full ${isBackup ? "secondary" : ""}`}
        type="button"
        onClick={async () =>
          setCopied(await copyText(`${window.location.origin}/install`))
        }
      >
        주소 복사
      </button>
      <p className="hint" role="status">
        {copied === true ? "복사했습니다." : null}
        {copied === false
          ? "복사하지 못했습니다. 주소를 직접 입력해 주세요."
          : null}
      </p>
    </>
  );
}

/** 휴대폰 종류에 맞춰 설치 방법을 보여 준다. */
export function InstallGuide() {
  const { path, isInstalled, canPrompt, install } = useInstall();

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

  if (path === "kakao") {
    return (
      <section className="panel">
        <h1>먼저 인터넷 앱으로 열어 주세요</h1>
        <p>
          카카오톡 안에서는 설치할 수 없습니다. 아래 버튼을 누르면 인터넷 앱에서
          이어집니다.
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
      </section>
    );
  }

  if (path === "inapp") {
    const isAndroid = /Android/.test(navigator.userAgent);
    const installUrl = `${window.location.origin}/install`;
    const iosUrls = buildIosBrowserUrls(installUrl);

    return (
      <section className="panel">
        <h1>먼저 {isAndroid ? "Chrome으로" : "Safari로"} 열어 주세요</h1>
        <p>
          네이버, 구글, 인스타그램 같은 앱 안에서는 설치할 수 없습니다.{" "}
          초록색 버튼을 누르면 열리고, 거기서 설치 방법이 이어집니다.
        </p>
        {isAndroid ? (
          <a
            className="button full"
            href={buildChromeUrl(installUrl)}
          >
            Chrome으로 열기
          </a>
        ) : (
          <>
            <a className="button full" href={iosUrls.safari}>
              Safari로 열기
            </a>
            <a className="button secondary full" href={iosUrls.chrome}>
              Chrome을 쓴다면 Chrome으로 열기
            </a>
          </>
        )}
        <p className="hint">
          안 열리면 주소를 복사해 {isAndroid ? "Chrome" : "Safari"}에
          붙여 넣으세요.
        </p>
        <CopyAddress isBackup />
      </section>
    );
  }

  if (path === "none") {
    return (
      <section className="panel">
        <h1>휴대폰에서 열어 주세요</h1>
        <p>
          아래 주소를 휴대폰의 Safari나 Chrome에서 열면 설치 방법이 나옵니다.
          복사해서 카카오톡 나와의 채팅에 보내면 편합니다.
        </p>
        <CopyAddress />
      </section>
    );
  }

  if (canPrompt) {
    return (
      <section className="panel highlight">
        <h1>버튼 하나로 설치하세요</h1>
        <p className="muted">휴대폰 첫 화면(홈 화면)에 아이콘이 생깁니다.</p>
        <button className="button full" type="button" onClick={install}>
          지금 설치하기
        </button>
      </section>
    );
  }

  const guide = getMenuGuide(navigator.userAgent);

  return (
    <>
      <section className={`panel install-panel ${guide.spot}`}>
        <h1>화살표가 가리키는 버튼을 누르세요</h1>
        <Steps guide={guide} isIos={path === "ios"} />
        <p className="hint">
          {path === "ios"
            ? "버튼이 안 보이면 화면을 아래로 살짝 당겨 보세요. 설정에 따라 위치가 조금 다를 수 있습니다."
            : "이 화면을 30초쯤 켜 두면 바로 설치하는 버튼이 나타날 수 있습니다."}
        </p>
      </section>
      <Pointer guide={guide} />
    </>
  );
}
