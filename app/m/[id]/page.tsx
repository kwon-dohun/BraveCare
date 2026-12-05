import { redirect } from "next/navigation";

// 예전 가족 전용 주소(/m/<구성원 ID>). 구성원 ID는 이제 열쇠가 아니라서 안내 화면으로 보낸다.
export default function MemberHome() {
  redirect("/moved");
}
