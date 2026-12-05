import "server-only";
import { notFound, redirect } from "next/navigation";
import { actorFromAdminToken, actorFromMemberToken, type Auth } from "./db";
import { isMemberToken, isLegacyMemberUrl } from "./token";
import { loadCase } from "./load";

// /c/<토큰> 하나로 모든 가족이 같은 화면을 쓴다. 토큰은 처음 만든 사람의 케이스 토큰(32자리) 또는 참여한 가족의 접근 토큰("m"+32자리).
export async function adminPage(token: string) {
  if (isLegacyMemberUrl(token)) redirect("/moved"); // 예전 구성원 ID 주소: 안내만 한다(새 토큰으로 바꿔 주지 않는다)
  const isMember = isMemberToken(token);
  const actor = isMember ? await actorFromMemberToken(token) : await actorFromAdminToken(token);
  if (!actor) notFound();
  const data = await loadCase(actor.caseId);
  return { actor, data, auth: { k: isMember ? "m" : "c", v: token } as Auth, base: `/c/${token}` };
}
