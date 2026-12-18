import { createHash, randomBytes } from "node:crypto";

/** 서버 전용. 브라우저 코드에서 import하지 않는다. */
export function generateParticipantToken(): string {
  return randomBytes(24).toString("base64url");
}

export function hashParticipantToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
