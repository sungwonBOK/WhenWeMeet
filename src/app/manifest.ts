import type { MetadataRoute } from "next";

/** 휴대폰 홈 화면에 설치했을 때의 이름, 아이콘, 모습. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "언제 만날래?",
    short_name: "언제 만날래?",
    description:
      "되는 시간을 칠하면 가장 많이 모일 수 있는 시간을 찾아 줍니다.",
    lang: "ko",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#fbfaf7",
    theme_color: "#fbfaf7",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
