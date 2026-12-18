/** 서버 전용 환경 변수. 없으면 무엇이 빠졌는지 알 수 있게 바로 실패한다. */
export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}
