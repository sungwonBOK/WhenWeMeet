const DEFAULT_DURATION_MINUTES = 60;

export function getOptionEndDate(startsAt: string, endsAt?: string): Date {
  if (endsAt) {
    return new Date(endsAt);
  }

  const start = new Date(startsAt);
  return new Date(start.getTime() + DEFAULT_DURATION_MINUTES * 60 * 1000);
}

export function formatKoreanDateTime(value: string): string {
  const date = new Date(value);

  return new Intl.DateTimeFormat("ko-KR", {
    month: "long",
    day: "numeric",
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

