"use server";
import { redirect } from "next/navigation";
import { db, resolve, logEvent, type Auth, type Actor } from "@/lib/db";
import { todaySeoul } from "@/lib/load";
import { evaluate, validateInput, dayDiff, type CaseInput } from "@/lib/benefits";
import { seedTasks, addDays, SELF_CARE_TITLE_MAP } from "@/lib/timeline";
import { act } from "@/lib/push";
import { krDate } from "@/lib/format";
import { token, shareExpiry, refresh } from "./shared";

export async function logStart(source = "direct") {
  await logEvent(null, "onboarding_started", { entry_source: /^[\w.-]{1,40}$/.test(source) ? source : "other" });
}

// 하루 한 번(기기 기준) 화면을 열었다는 기록. KPI G7(D+7 재방문율)용이라 퇴원일 기준 며칠째인지 같이 남긴다.
export async function logOpen(a: Auth, app: boolean) {
  const actor = await resolve(a);
  const { data: c } = await db.from("cases").select("input").eq("id", actor.caseId).single();
  const discharge = (c?.input as CaseInput | undefined)?.dischargeDate;
  await logEvent(actor.caseId, "app_opened", { day: discharge ? -dayDiff(discharge, todaySeoul()) : null, role: actor.role, app: !!app });
}

export async function createCase(raw: CaseInput, adminName: string, consented: boolean, durationSec = NaN) {
  const today = todaySeoul();
  if (consented !== true) throw new Error("동의가 필요해요");
  const input = validateInput(raw, today);
  if (!input) throw new Error("입력값을 확인해주세요");
  const name = adminName.trim().slice(0, 20) || "나";

  // 봇이 케이스를 끝없이 만들어 하루 한도를 피하는 것을 막는 전체 상한(실사용은 시간당 이 수준에 한참 못 미친다)
  const { count: recent } = await db.from("cases").select("id", { count: "exact", head: true }).gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
  if ((recent ?? 0) >= 200) throw new Error("지금은 이용이 몰려 시작이 어려워요. 잠시 뒤에 다시 시도해주세요");

  const adminToken = token();
  const results = evaluate(input, today);
  // 케이스·가족·지원 상태·할 일을 DB 함수 한 번에 만든다(전부 되거나 전부 안 되거나)
  const { data: made, error } = await db.rpc("create_case", {
    p_admin_token: adminToken,
    p_share_token: token(),
    p_share_expires_at: shareExpiry(),
    p_patient_token: token(),
    p_is_self_care: !!input.isSelfCare,
    p_input: input,
    p_admin_name: name,
    p_benefit_ids: results.filter((r) => r.verdict !== "no").map((r) => r.benefit.id),
    p_tasks: seedTasks(input, results).filter((t) => !(t.preOnly && input.dischargeDate && addDays(input.dischargeDate, t.rel) < today)).map((t) => ({
      title: t.title, kind: t.kind, rel_day: t.rel, source: t.source, benefit_id: t.benefitId ?? null,
      mine: !(t.kind === "question" && !input.isSelfCare), // 곁에서 돌보는 사람이 만들었으니 기본 할 일도 그 사람 몫으로 시작
      due_date: input.dischargeDate ? addDays(input.dischargeDate, t.rel) : null,
    })),
  }).single<{ case_id: string; member_id: string }>();
  if (error || !made) throw new Error("저장하지 못했어요. 잠시 후 다시 시도해주세요");
  const c = { id: made.case_id };
  await act(c.id, `${name}님이 씩씩케어를 시작했어요`, made.member_id);
  await logEvent(c.id, "onboarding_completed", { duration_sec: Number.isFinite(durationSec) ? Math.min(3600, Math.max(0, Math.round(durationSec))) : null, diagnosis: input.reason, living: input.living });
  redirect(`/c/${adminToken}?new=1`);
}

export async function updateCase(a: Auth, raw: CaseInput) {
  const actor = await resolve(a);
  const input = validateInput(raw, todaySeoul());
  if (!input) throw new Error("입력값을 확인해주세요. 퇴원일은 오늘 기준 1년 전부터 1년 뒤까지 넣을 수 있어요");
  const { data: prev } = await db.from("cases").select("input,is_self_care").eq("id", actor.caseId).single();
  input.dailyCompleted = !!(prev?.input as CaseInput | undefined)?.dailyCompleted; // 설정 저장이 '회복 완료'를 풀지 않게
  input.dailyCompletedAt = (prev?.input as CaseInput | undefined)?.dailyCompletedAt;
  input.isSelfCare = input.living === "alone" && !!input.isSelfCare; // 혼자 지내는 경우에만 '환자 본인이 씀'이 있다
  await db.from("cases").update({ input, is_self_care: input.isSelfCare }).eq("id", actor.caseId);
  if (!!prev?.is_self_care !== input.isSelfCare) await switchMode(actor, input.isSelfCare);

  // 퇴원일이 바뀌면 상대 일정(D±n)만 다시 계산한다. 사용자가 날짜를 직접 정한 할 일(rel_day 없음)은 그대로.
  if ((prev?.input as CaseInput | undefined)?.dischargeDate !== input.dischargeDate) {
    const { data: rel } = await db.from("tasks").select("id,rel_day").eq("case_id", actor.caseId).not("rel_day", "is", null);
    await Promise.all((rel ?? []).map((t) =>
      db.from("tasks").update({ due_date: input.dischargeDate ? addDays(input.dischargeDate, t.rel_day) : null }).eq("id", t.id)));
    await act(actor.caseId, input.dischargeDate ? `퇴원일이 ${krDate(input.dischargeDate)}로 정해졌어요. 일정을 다시 계산했어요` : "퇴원일이 미정으로 바뀌었어요", actor.memberId);
  }
  refresh();
}

// 쓰는 사람이 바뀌어도 할 일·기록은 그대로 둔다. 혼자 쓰게 되면 남은 일을 모두 내 일로 옮기고,
// 기본 할 일 제목만 쓰는 사람에 맞는 말투로 바꾼다(반대로 돌아가면 원래 제목으로).
async function switchMode(actor: Actor, solo: boolean) {
  const { data: rows } = await db.from("tasks").select("id,title,done,source").eq("case_id", actor.caseId);
  const map = solo ? SELF_CARE_TITLE_MAP : Object.fromEntries(Object.entries(SELF_CARE_TITLE_MAP).map(([a, b]) => [b, a]));
  await Promise.all((rows ?? []).filter((t) => t.source === "template" && map[t.title]).map((t) =>
    db.from("tasks").update({ title: map[t.title] }).eq("id", t.id)));
  // 함께하는 사람이 없을 때만 남은 일을 모두 내 일로 옮긴다(이미 나눠 맡은 일은 그대로)
  const { count } = await db.from("members").select("id", { count: "exact", head: true }).eq("case_id", actor.caseId);
  if (solo && (count ?? 0) <= 1) await db.from("tasks").update({ assignee_id: actor.memberId }).eq("case_id", actor.caseId).eq("done", false);
  await act(actor.caseId, solo ? "이제 환자 본인이 쓰는 화면으로 바뀌었어요. 할 일과 기록은 그대로 있어요" : "이제 가족이 함께 쓰는 화면으로 바뀌었어요. 할 일과 기록은 그대로 있어요", actor.memberId);
  await logEvent(actor.caseId, "care_mode_changed", { self_care: solo });
}

export async function setDailyCompleted(a: Auth, completed: boolean) {
  const actor = await resolve(a);
  const { data: c } = await db.from("cases").select("input").eq("id", actor.caseId).single();
  const prevInput = (c?.input as CaseInput) || {};
  const input = { ...prevInput, dailyCompleted: !!completed, dailyCompletedAt: completed ? todaySeoul() : undefined };
  await db.from("cases").update({ input }).eq("id", actor.caseId);
  await act(
    actor.caseId,
    completed
      ? "환자분의 회복이 안정되어 데일리 체크를 마쳤어요. 건강한 일상 복귀를 응원해요!"
      : "데일리 체크를 다시 시작했어요",
    actor.memberId,
  );
  await logEvent(actor.caseId, completed ? "daily_check_ended" : "daily_check_resumed");
  refresh();
}

export async function deleteCase(a: Auth) {
  const actor = await resolve(a);
  if (actor.role !== "admin") throw new Error("전체 삭제는 처음 만든 가족만 할 수 있어요"); // 되돌릴 수 없는 일이라 한 사람에게만
  await db.from("events").delete().eq("case_id", actor.caseId); // 이벤트는 외래키가 없어 cascade로 안 지워진다
  await db.from("cases").delete().eq("id", actor.caseId); // members·tasks·상태·활동은 FK cascade로 함께 삭제
  await logEvent(null, "case_deleted");
  redirect("/?deleted=1");
}
