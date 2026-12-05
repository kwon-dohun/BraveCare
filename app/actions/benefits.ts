"use server";
import { db, resolve, logEvent, type Auth } from "@/lib/db";
import { todaySeoul, loadCase } from "@/lib/load";
import { benefitIdOfTask, benefitTaskTitle, defaultBenefitDue } from "@/lib/benefit-task";
import { BENEFITS, STATUS_LABEL } from "@/lib/benefits";
import { act } from "@/lib/push";
import { isDate, refresh } from "./shared";

const STATUSES = ["none", "applied", "approved", "rejected", "dropped"];
export async function setBenefitStatus(a: Auth, benefitId: string, status: string) {
  const actor = await resolve(a);
  const b = BENEFITS.find((x) => x.id === benefitId);
  if (!b || !STATUSES.includes(status)) throw new Error("잘못된 요청이에요");
  const { data: prev } = await db.from("benefit_status").select("status").eq("case_id", actor.caseId).eq("benefit_id", benefitId).maybeSingle();
  await db.from("benefit_status").upsert({ case_id: actor.caseId, benefit_id: benefitId, status, updated_by: actor.name, updated_at: new Date().toISOString() });
  await act(actor.caseId, `${actor.name}님이 "${b.name}" 상태를 변경했어요: ${STATUS_LABEL[status]}`, actor.memberId);
  await logEvent(actor.caseId, "benefit_status_changed", { benefit: benefitId, from: prev?.status ?? "none", to: status });
  // 이어진 할 일: 신청함·승인·거절이면 끝냄, 미신청이면 다시 열기, 포기면 지운다
  const { data: bt } = await db.from("tasks").select("id,done,title,source,benefit_id").eq("case_id", actor.caseId).in("source", ["benefit", "manual"]);
  const mine = (bt ?? []).filter((x) => benefitIdOfTask(x) === benefitId);
  if (mine.length) {
    const ids = mine.map((x) => x.id);
    if (status === "dropped") await db.from("tasks").delete().in("id", ids);
    else {
      const finished = status !== "none";
      await db.from("tasks").update({ done: finished, done_at: finished ? new Date().toISOString() : null, done_by: finished ? actor.name : null }).in("id", ids.filter((id) => mine.find((x) => x.id === id)?.done !== finished));
    }
  }
  refresh();
}

// 지원 상세의 "할 일에 넣기": 신청 방법·필요 서류가 붙은 할 일을 달력에 만든다. 이미 있으면 새로 만들지 않는다.
export async function createBenefitTask(a: Auth, benefitId: string, dueDate?: string | null) {
  const actor = await resolve(a);
  const b = BENEFITS.find((x) => x.id === benefitId);
  if (!b) throw new Error("잘못된 요청이에요");
  const { data: cur } = await db.from("tasks").select("id,source,title,benefit_id").eq("case_id", actor.caseId).in("source", ["benefit", "manual"]);
  const have = (cur ?? []).find((x) => benefitIdOfTask(x) === benefitId);
  if (have) {
    if (!have.benefit_id) await db.from("tasks").update({ benefit_id: benefitId }).eq("id", have.id); // 예전에 자동으로 만든 할 일에 연결을 붙인다
    refresh();
    return;
  }
  const data = await loadCase(actor.caseId);
  const r = data.results.find((x) => x.benefit.id === benefitId);
  const end = r?.deadline.state === "open" ? r.deadline.endDate : undefined;
  let due = isDate(dueDate) ? dueDate : defaultBenefitDue(todaySeoul(), end); // 고른 날짜를 따르되 오늘 이전·마감 이후는 범위 안으로
  if (due < todaySeoul()) due = todaySeoul();
  if (end && due > end) due = end >= todaySeoul() ? end : todaySeoul();
  await db.from("tasks").insert({ case_id: actor.caseId, title: benefitTaskTitle(b.name), kind: "admin", source: "benefit", benefit_id: benefitId, due_date: due, assignee_id: actor.memberId });
  await act(actor.caseId, `${actor.name}님이 "${b.name}" 신청을 할 일에 넣었어요`, actor.memberId);
  await logEvent(actor.caseId, "benefit_task_created", { benefit: benefitId });
  refresh();
}

export async function setDocsChecked(a: Auth, benefitId: string, checked: string[]) {
  const actor = await resolve(a);
  const b = BENEFITS.find((x) => x.id === benefitId);
  if (!b) throw new Error("잘못된 요청이에요");
  const docs = (Array.isArray(checked) ? checked : []).filter((d) => b.docs.includes(d));
  await db.from("benefit_status").upsert({ case_id: actor.caseId, benefit_id: benefitId, docs_checked: docs });
  refresh();
}

export async function savePacket(a: Auth, hospital: string, silson24: string | null, checked: string[], customDocs?: string[]) {
  const actor = await resolve(a);
  const docs = (Array.isArray(checked) ? checked : []).filter((d) => typeof d === "string" && d.length <= 60);
  const updatePayload: Record<string, unknown> = {
    hospital: hospital.trim().slice(0, 40) || null,
    silson24: silson24 === "yes" || silson24 === "no" ? silson24 : null,
    docs_checked: docs,
  };

  if (customDocs !== undefined) {
    const { data: c } = await db.from("cases").select("input").eq("id", actor.caseId).single();
    if (c?.input) {
      updatePayload.input = {
        ...c.input,
        customDocs: customDocs.map((x) => String(x).trim().slice(0, 50)).filter(Boolean),
      };
    }
  }

  await db.from("cases").update(updatePayload).eq("id", actor.caseId);
  await logEvent(actor.caseId, "doc_packet_viewed", { silson24: silson24 ?? "unknown", checked: docs.length });
  refresh();
}
