"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";
import { toAnalyticsUrl } from "@/lib/analyticsUrl";

function maskUrl(event: BeforeSendEvent): BeforeSendEvent | null {
  const url = toAnalyticsUrl(event.url);
  return url ? { ...event, url } : null;
}

/** Vercel 방문 통계. 쿠키를 쓰지 않는다. */
export function VisitAnalytics() {
  return <Analytics beforeSend={maskUrl} />;
}
