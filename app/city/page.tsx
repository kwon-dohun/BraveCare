import type { Metadata } from "next";
import CityDemo from "./CityDemo";

// 공모전 시연용 화면. 실제 기관과 연결되지 않은 시뮬레이션이라 검색에 노출하지 않는다.
export const metadata: Metadata = {
  title: "돌봄 인계 장부 시연 · 씩씩케어",
  robots: { index: false, follow: false },
};

export default function CityPage() {
  return <CityDemo />;
}
