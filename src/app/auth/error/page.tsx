import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { toSafePath } from "@/lib/safePath";

type AuthErrorPageProps = {
  searchParams: Promise<{ next?: string | string[] }>;
};

export default async function AuthErrorPage({
  searchParams,
}: AuthErrorPageProps) {
  const { next } = await searchParams;

  return (
    <main className="shell">
      <SiteHeader />
      <section className="panel">
        <h1>로그인하지 못했습니다</h1>
        <p className="muted">
          취소했거나 시간이 지났을 수 있습니다. 돌아가서 다시 시도해 주세요.
        </p>
        <Link
          className="button"
          href={toSafePath(typeof next === "string" ? next : "/")}
        >
          돌아가기
        </Link>
      </section>
    </main>
  );
}
