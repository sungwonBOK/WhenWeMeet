import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/siteUrl";

/**
 * 첫 화면만 검색에 나오면 된다. 약속 화면은 각자 noindex를 달고 있고,
 * 검색 로봇이 그 표시를 읽어야 하므로 여기서 막지 않는다.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
