import "server-only";
import { createClient } from "@supabase/supabase-js";

// 모든 접근은 서버에서 service role로만. RLS 정책이 없어 공개 키로는 아무것도 못 읽는다.
// 빌드 타임 정적 분석 시 환경 변수가 없을 때를 대비해 더미 폴백 제공
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co";
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "placeholder-key";

export const db = createClient(supabaseUrl, supabaseKey, {
  auth: { persistSession: false },
});

export interface Actor {
  caseId: string;
  memberId: string;
  name: string;
  role: "admin" | "member";
}

// URL 속 추측 불가능한 토큰이 곧 권한이다. 처음 만든 사람은 케이스 토큰(32자리), 참여한 가족은 구성원 접근 토큰("m"+32자리)으로 /c/<값>에 들어온다. 권한은 모두 같다.
// 구성원 ID(PK)는 가족 화면에 그대로 보이므로 열쇠로 쓰지 않는다.
export const isMemberToken = (t: string) => /^m[0-9a-f]{32}$/.test(t);
export const isAdminToken = (t: string) => /^[0-9a-f]{32}$/.test(t);
export async function actorFromAdminToken(token: string): Promise<Actor | null> {
  // 케이스와 처음 만든 가족을 한 번에 찾는다(DB 왕복 1회)
  const { data: m } = await db.from("members").select("id,name,case_id,cases!inner(admin_token)")
    .eq("cases.admin_token", token).eq("role", "admin").limit(1).maybeSingle();
  return m ? { caseId: m.case_id, memberId: m.id, name: m.name, role: "admin" } : null;
}

export async function actorFromMemberToken(token: string): Promise<Actor | null> {
  if (!isMemberToken(token)) return null;
  // role 조건: 처음 만든 가족은 케이스 토큰으로만 들어온다(재발급으로 끊을 수 있게)
  const { data: m } = await db.from("members").select("id,name,case_id").eq("access_token", token).eq("role", "member").maybeSingle();
  return m ? { caseId: m.case_id, memberId: m.id, name: m.name, role: "member" } : null;
}

// 앱·API가 보내는 토큰 하나로 사람을 찾는다
export const actorFromToken = (t: string) => (isAdminToken(t) ? actorFromAdminToken(t) : actorFromMemberToken(t));

// 화면이 들고 있는 열쇠: 케이스 토큰("c") 또는 구성원 접근 토큰("m")
export type Auth = { k: "c" | "m"; v: string };
export async function resolve(a: Auth): Promise<Actor> {
  const actor = a.k === "c" ? await actorFromAdminToken(a.v) : await actorFromMemberToken(a.v);
  if (!actor) throw new Error("접근 권한이 없어요");
  return actor;
}

// 혼자 쓰는 모드면 새로 생기는 할 일은 바로 쓰는 사람의 일로 둔다(담당자 없는 일이 생기지 않게)
export async function soloOwner(caseId: string, memberId: string): Promise<string | null> {
  const [{ data }, { count }] = await Promise.all([
    db.from("cases").select("is_self_care").eq("id", caseId).single(),
    db.from("members").select("id", { count: "exact", head: true }).eq("case_id", caseId),
  ]);
  return data?.is_self_care && (count ?? 0) <= 1 ? memberId : null;
}

// 환자 전용 안부 링크(/p/<token>) 식별자. 최소 권한 원칙(Least Privilege)에 따라 서류·가족·설정엔 일절 접근 불가.
export interface PatientCase {
  caseId: string;
  isSelfCare: boolean;
  dischargeDate: string | null;
  patientToken: string;
}

export async function caseFromPatientToken(token: string): Promise<PatientCase | null> {
  if (!/^[0-9a-f]{32}$/.test(token)) return null;
  const { data } = await db.from("cases").select("id,input,is_self_care,patient_token").eq("patient_token", token).maybeSingle();
  if (!data) return null;
  const input = data.input as { dischargeDate?: string | null };
  return {
    caseId: data.id,
    isSelfCare: !!data.is_self_care,
    dischargeDate: input?.dischargeDate ?? null,
    patientToken: data.patient_token,
  };
}

// KPI용 이벤트. 실패해도 사용자 흐름을 막지 않는다. 이름·토큰 같은 식별 정보는 넣지 않는다.
export async function logEvent(caseId: string | null, name: string, meta: Record<string, unknown> = {}) {
  await db.from("events").insert({ case_id: caseId, name, meta });
}
