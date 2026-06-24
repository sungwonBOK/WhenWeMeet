import { AuthCallback } from "@/components/AuthCallback";

type AuthCallbackPageProps = {
  searchParams:
    | {
        code?: string;
        next?: string;
      }
    | Promise<{
        code?: string;
        next?: string;
      }>;
};

export default async function AuthCallbackPage({
  searchParams,
}: AuthCallbackPageProps) {
  const params = await searchParams;

  return <AuthCallback code={params.code} nextPath={params.next || "/"} />;
}

