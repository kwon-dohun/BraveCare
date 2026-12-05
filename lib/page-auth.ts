import "server-only";
import { notFound } from "next/navigation";
import { actorFromAdminToken, actorFromMemberToken, isMemberToken, type Auth } from "./db";
import { loadCase } from "./load";

// /c/<토큰> 하나로 모든 가족이 같은 화면을 쓴다. 토큰은 처음 만든 사람의 케이스 토큰(32자리) 또는 참여한 가족의 접근 토큰("m"+32자리).
export async function adminPage(token: string) {
  const isMember = isMemberToken(token);
  const actor = isMember ? await actorFromMemberToken(token) : await actorFromAdminToken(token);
  if (!actor) notFound();
  const data = await loadCase(actor.caseId);
  return { actor, data, auth: { k: isMember ? "m" : "c", v: token } as Auth, base: `/c/${token}` };
}
