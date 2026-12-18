/** 배포된 대표 주소. Vercel이 알려 주며, 내 컴퓨터에서는 localhost다. */
export const SITE_URL = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "http://localhost:3000";
