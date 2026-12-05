import { redirect } from "next/navigation";

// 예전 가족 전용 주소(/m/<구성원 ID>/daily). 안내 화면으로 보낸다.
export default function MemberDaily() {
  redirect("/moved");
}
