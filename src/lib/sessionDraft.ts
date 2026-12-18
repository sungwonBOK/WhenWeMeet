"use client";

/** 이 브라우저에 작은 값을 보관한다. 저장이 막혀 있으면 조용히 넘어간다. */
export function loadValue<T>(storage: "session" | "local", key: string): T | undefined {
  try {
    const area = storage === "session" ? sessionStorage : localStorage;
    const saved = area.getItem(key);
    return saved ? (JSON.parse(saved) as T) : undefined;
  } catch {
    return undefined;
  }
}

export function storeValue(
  storage: "session" | "local",
  key: string,
  value: unknown,
): void {
  try {
    const area = storage === "session" ? sessionStorage : localStorage;
    if (value === undefined) area.removeItem(key);
    else area.setItem(key, JSON.stringify(value));
  } catch {
    // 보관하지 못해도 화면은 그대로 쓸 수 있다.
  }
}
