"use server";
import { redirect } from "next/navigation";
import { db, resolve, logEvent, type Auth } from "@/lib/db";
import { act } from "@/lib/push";
import { token, shareExpiry, refresh } from "./shared";

// 참여한 가족이 스스로 나간다. 맡았던 할 일은 '담당자 없음'이 된다.
export async function leaveCase(a: Auth) {
  const actor = await resolve(a);
  if (actor.role === "admin") throw new Error("처음 만든 가족은 나갈 수 없어요. 기록을 지우려면 전체 삭제를 써주세요");
  await db.from("members").delete().eq("id", actor.memberId);
  await act(actor.caseId, `${actor.name}님이 가족에서 나갔어요`);
  redirect("/?left=1");
}

// 새 소식을 봤다고 표시
export async function markSeen(a: Auth) {
  const actor = await resolve(a);
  await db.from("members").update({ seen_at: new Date().toISOString() }).eq("id", actor.memberId); // 보고 있는 목록의 '새 소식' 점이 바로 사라지지 않게 화면은 다시 그리지 않는다
}

export async function unlinkKakao(a: Auth) {
  const actor = await resolve(a);
  await db.from("members").update({ kakao_id: null }).eq("id", actor.memberId);
  refresh();
}

export async function joinCase(shareToken: string, name: string) {
  const n = name.trim().slice(0, 20);
  if (!n) throw new Error("이름을 입력해주세요");
  const { data: c } = await db.from("cases").select("id,share_expires_at").eq("share_token", shareToken).maybeSingle();
  if (!c || Date.parse(c.share_expires_at) < Date.now()) throw new Error("만료되었거나 잘못된 링크예요. 초대한 가족에게 새 링크를 요청해주세요");
  const { count } = await db.from("members").select("id", { count: "exact", head: true }).eq("case_id", c.id);
  if ((count ?? 0) >= 12) throw new Error("참여 인원이 가득 찼어요");

  // 동명이인 가족 참여 시 혼선 방지를 위해 자동으로 번호 부여 (예: 지은 2)
  let finalName = n;
  const { data: existingSame } = await db.from("members").select("name").eq("case_id", c.id);
  const sameCount = (existingSame ?? []).filter((m) => m.name === n || m.name.startsWith(`${n} `)).length;
  if (sameCount > 0) {
    finalName = `${n} ${sameCount + 1}`.slice(0, 20);
  }

  const accessToken = `m${token()}`; // 구성원 ID(PK)와 따로 만든 열쇠. ID는 가족 화면에 보이므로 열쇠가 될 수 없다
  const { data: m, error } = await db.from("members").insert({ case_id: c.id, name: finalName, role: "member", access_token: accessToken }).select("id").single();
  if (error) throw new Error("참여하지 못했어요. 다시 시도해주세요");
  // 환자 본인이 혼자 쓰던 곳에 처음 누가 들어오면, 숨겨 두었던 나누기 기능이 열린다는 걸 함께 알린다
  const { data: cs } = await db.from("cases").select("is_self_care").eq("id", c.id).single();
  await act(c.id, cs?.is_self_care && (count ?? 0) <= 1
    ? `${finalName}님이 함께하게 됐어요. 이제 할 일을 맡길 수 있고, 누가 맡았는지 할 일마다 보여요`
    : `${finalName}님이 가족으로 참여했어요`, m.id);
  await logEvent(c.id, "member_joined");
  redirect(`/c/${accessToken}`);
}

// 링크가 새어 나갔을 때를 대비해 초대 링크를 새로 만든다. 이전 링크는 즉시 무효.
export async function renewShareLink(a: Auth) {
  const actor = await resolve(a);
  await db.from("cases").update({ share_token: token(), share_expires_at: shareExpiry() }).eq("id", actor.caseId);
  await logEvent(actor.caseId, "invite_link_created");
  refresh();
}

// 내 주소(케이스 토큰)가 새어 나갔을 때 새 주소로 바꾼다. 이전 주소와 달력 구독 주소는 즉시 무효. 처음 만든 가족만 가능(가족은 내보낸 뒤 다시 초대하면 새 주소가 된다)
// 다른 가족의 접근 토큰은 건드리지 않는다: 가족 주소는 서로 독립이라 한 사람의 재발급이 나머지를 쫓아내지 않는다.
export async function rotateAdminToken(a: Auth) {
  const actor = await resolve(a);
  if (actor.role !== "admin") throw new Error("처음 만든 가족만 주소를 바꿀 수 있어요");
  const next = token();
  await db.from("cases").update({ admin_token: next }).eq("id", actor.caseId);
  await logEvent(actor.caseId, "admin_token_rotated");
  redirect(`/c/${next}/settings`);
}

export async function removeMember(a: Auth, memberId: string) {
  const actor = await resolve(a);
  if (memberId === actor.memberId) throw new Error("나 자신은 내보낼 수 없어요");
  const { data: m } = await db.from("members").select("name,role").eq("id", memberId).eq("case_id", actor.caseId).maybeSingle();
  if (!m) throw new Error("가족을 찾을 수 없어요");
  if (m.role === "admin") throw new Error("처음 만든 가족은 내보낼 수 없어요"); // 이 사람의 주소가 케이스 토큰이라 지우면 그 주소가 끊긴다(재발급이 끊는 방법)
  await db.from("members").delete().eq("id", memberId).eq("case_id", actor.caseId); // 담당 할 일은 FK set null로 '담당자 없음'이 된다
  await act(actor.caseId, `${m.name}님이 가족에서 빠졌어요`, actor.memberId);
  refresh();
}
