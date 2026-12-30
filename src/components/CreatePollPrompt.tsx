import Link from "next/link";

/** 볼일을 마친 참여자에게 자기 모임도 만들어 보라고 권한다. */
export function CreatePollPrompt() {
  return (
    <section className="panel">
      <h2>내 모임 약속도 정해 보세요</h2>
      <p className="muted">
        날짜와 이름만 정하면 단톡방에 보낼 링크가 나옵니다. 친구들은 로그인 없이
        답합니다.
      </p>
      <Link className="button secondary full" href="/polls/new">
        나도 약속 만들기
      </Link>
    </section>
  );
}
