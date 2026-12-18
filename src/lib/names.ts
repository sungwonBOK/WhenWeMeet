import { MAX_NAME_LENGTH } from "@/lib/constants";

/** 제어 문자를 없애고, 이모지가 깨지지 않게 글자 단위로 자른다. */
export function cleanText(text: string, maxLength: number): string {
  const visible = text.replace(/\p{Cc}/gu, "").trim();
  return [...visible].slice(0, maxLength).join("").trim();
}

/** 단톡방에서 붙여 넣은 "1. 하은", "- @준호" 같은 앞머리를 뗀다. */
export function cleanName(name: string): string {
  const bare = name.trim().replace(/^(?:\d+[.)]\s*|[-•*]\s*|@\s*)+/, "");
  return cleanText(bare, MAX_NAME_LENGTH);
}
