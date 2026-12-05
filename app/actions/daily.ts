"use server";
import { revalidatePath } from "next/cache";
import { db, resolve, logEvent, type Auth } from "@/lib/db";
import { todaySeoul } from "@/lib/load";
import { validDaily, upsertDaily } from "@/lib/daily";
import { isValidSaved } from "@/lib/saved";
import { refresh } from "./shared";

export async function saveDaily(a: Auth, raw: unknown) {
  const actor = await resolve(a);
  const v = validDaily(raw);
  if (!v) throw new Error("입력값을 확인해주세요");
  await upsertDaily(actor.caseId, actor.name, todaySeoul(), v);
  refresh();
}

// 지원 찜하기/해제. 구성원마다 따로 저장한다.
export async function toggleSaved(a: Auth, item: string, on: boolean) {
  const actor = await resolve(a);
  if (!isValidSaved(item)) throw new Error("없는 지원이에요");
  const { error } = on
    ? await db.from("saved_benefits").upsert({ member_id: actor.memberId, case_id: actor.caseId, item })
    : await db.from("saved_benefits").delete().eq("member_id", actor.memberId).eq("item", item);
  if (error) throw error;
  if (on) await logEvent(actor.caseId, "benefit_saved", { item });
  revalidatePath("/c/[token]/benefits", "layout");
}
