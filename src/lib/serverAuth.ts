import { hashParticipantToken } from "@/lib/participantToken";
import { createSupabaseServerClient } from "@/lib/supabaseServer";

/** Authorization 헤더의 카카오 로그인 토큰을 Supabase에 확인한다. */
export async function getRequestUserId(
  request: Request,
): Promise<string | undefined> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return undefined;

  const { data, error } = await createSupabaseServerClient().auth.getUser(token);
  if (error || !data.user) return undefined;

  return data.user.id;
}

export function getRequestTokenHash(request: Request): string | undefined {
  const token = request.headers.get("x-participant-token")?.trim();
  return token ? hashParticipantToken(token) : undefined;
}
