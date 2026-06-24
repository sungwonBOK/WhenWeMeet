import Link from "next/link";

export default function AuthCodeErrorPage() {
  return (
    <main className="shell">
      <section className="panel">
        <h1>로그인에 실패했습니다</h1>
        <p className="muted">카카오 로그인을 다시 시도해주세요.</p>
        <Link className="button" href="/">
          홈으로
        </Link>
      </section>
    </main>
  );
}

