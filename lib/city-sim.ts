// 공모전 시연용 '돌봄 인계 장부' 시뮬레이션.
// 실제 병원·지자체·제공기관과 연결되지 않는다. 모든 기관명·사람·숫자는 가상이고, 화면에도 그렇게 밝힌다.
// 화면(app/city)은 이 순수 함수만 불러 쓴다. DB·AI 호출 없음.

export type City = "busan" | "sejong";
export type Role = "병원" | "환자" | "가족" | "지자체" | "제공기관" | "도시 인프라" | "씩씩케어";

export type Phase =
  | "idle" // 아직 퇴원 예정 등록 전
  | "registered" // 병원이 퇴원 예정 등록, 환자 동의 대기
  | "consented" // 환자 동의, AI 초안 생성됨, 병원 검토 대기
  | "sent" // 지자체로 전송, 지자체 검토 대기
  | "decided" // 지자체가 지원 결정, 제공기관 응답 대기
  | "discharged" // 퇴원 당일
  | "h72" // 퇴원 후 72시간 이행 확인
  | "d5" // 퇴원 후 5일: 회복 기록에서 위험 신호 감지
  | "d14"; // 퇴원 후 14일 마무리

export type SupportStatus =
  | "proposed" // AI 초안에 들어감
  | "approved" // 지자체 승인 → 제공기관에 요청
  | "accepted" // 제공기관 수락(첫 일정 잡힘)
  | "held" // 제공기관 보류(일정 부족)
  | "started" // 실제 제공 시작
  | "delayed" // 72시간 시점 미시작 → 담당자 재알림
  | "reassigned" // 대체 기관 배정
  | "done";

export interface Support {
  id: string;
  name: string;
  program: string; // 근거 제도·사업
  provider: string; // 가상 제공기관
  altProvider: string; // 72시간 미시작 시 대체 기관(가상)
  via?: string; // 도시 인프라로 전달되는 경우
  required: boolean; // 72시간 안에 연결돼야 하는 필수 지원
  status: SupportStatus;
  reason?: string;
}

export interface LogEntry { hour: number; who: Role; text: string }

export interface FormField { label: string; value: string; from: "병원 전달" | "AI 초안" | "확인 필요" }

export const CONSENT_ITEMS = [
  { id: "discharge", label: "퇴원일·외래 일정", need: true },
  { id: "meds", label: "퇴원 약 목록·복약 시간", need: true },
  { id: "care", label: "돌봄 필요사항(혼자 지냄·거동)", need: true },
  { id: "contact", label: "보호자 연락처", need: false },
  { id: "diagnosis", label: "진단명·수술명", need: false },
] as const;
export type ConsentId = (typeof CONSENT_ITEMS)[number]["id"];

export interface State {
  city: City;
  phase: Phase;
  hour: number; // 퇴원 시각 기준 상대 시간(퇴원 3일 전 = -72)
  consent: Partial<Record<ConsentId, boolean>>;
  supports: Support[];
  form: FormField[];
  log: LogEntry[];
  alerts: string[];
  erased: boolean;
  risk?: { signals: string[]; level: "확인 필요"; nurse: string };
  family: { joined: boolean; joinedAt?: number; role?: string };
}

export const CITY: Record<City, {
  name: string; area: string; hospital: string; office: string;
  infra: { name: string; note: string }[];
  zones: { id: string; label: string; discharges: number; unlinked: number; demand: Record<string, number>; supply: Record<string, number>; forecast: Record<string, number> }[];
  forecastNote: string;
}> = {
  busan: {
    name: "부산 에코델타시티",
    area: "선도지구",
    hospital: "협력병원 A (가상)",
    office: "행정복지센터 통합돌봄 창구 (가상)",
    infra: [
      { name: "단지 배송로봇", note: "식사·생활물품 전달" },
      { name: "스마트빌리지 웰니스센터", note: "건강상담 연계" },
    ],
    forecastNote: "생활권 2: 다음 7일 퇴원 예정 등록이 몰려 방문돌봄이 8명분 부족할 것으로 예측 → 제공기관 2곳에 미리 일정 확보 요청",
    zones: [
      { id: "z1", label: "생활권 1", discharges: 9, unlinked: 1, demand: { 방문돌봄: 6, 식사: 5, 병원동행: 4 }, supply: { 방문돌봄: 5, 식사: 8, 병원동행: 4 }, forecast: { 방문돌봄: 8, 식사: 6, 병원동행: 5 } },
      { id: "z2", label: "생활권 2", discharges: 14, unlinked: 4, demand: { 방문돌봄: 11, 식사: 7, 병원동행: 6 }, supply: { 방문돌봄: 6, 식사: 8, 병원동행: 5 }, forecast: { 방문돌봄: 14, 식사: 9, 병원동행: 7 } },
      { id: "z3", label: "생활권 3", discharges: 5, unlinked: 0, demand: { 방문돌봄: 3, 식사: 2, 병원동행: 2 }, supply: { 방문돌봄: 4, 식사: 6, 병원동행: 3 }, forecast: { 방문돌봄: 4, 식사: 3, 병원동행: 2 } },
      { id: "z4", label: "생활권 4", discharges: 7, unlinked: 2, demand: { 방문돌봄: 5, 식사: 6, 병원동행: 3 }, supply: { 방문돌봄: 4, 식사: 4, 병원동행: 3 }, forecast: { 방문돌봄: 6, 식사: 6, 병원동행: 4 } },
    ],
  },
  sejong: {
    name: "세종 5-1생활권",
    area: "선도지구",
    hospital: "협력병원 B (가상)",
    office: "행정복지센터 통합돌봄 창구 (가상)",
    infra: [
      { name: "공유차·자율주행 셔틀", note: "외래 이동 안내" },
      { name: "지역 건강관리 서비스", note: "회복 후 일상 건강관리 연계(검토)" },
    ],
    forecastNote: "스마트리빙존 2: 다음 7일 방문돌봄이 5명분 부족할 것으로 예측 → 제공기관에 미리 일정 확보 요청",
    zones: [
      { id: "z1", label: "스마트리빙존 1", discharges: 8, unlinked: 1, demand: { 방문돌봄: 5, 식사: 4, 외래이동: 6 }, supply: { 방문돌봄: 5, 식사: 6, 외래이동: 9 }, forecast: { 방문돌봄: 6, 식사: 5, 외래이동: 7 } },
      { id: "z2", label: "스마트리빙존 2", discharges: 12, unlinked: 3, demand: { 방문돌봄: 9, 식사: 6, 외래이동: 8 }, supply: { 방문돌봄: 6, 식사: 7, 외래이동: 9 }, forecast: { 방문돌봄: 11, 식사: 7, 외래이동: 9 } },
      { id: "z3", label: "혁신벤처존", discharges: 3, unlinked: 0, demand: { 방문돌봄: 2, 식사: 1, 외래이동: 2 }, supply: { 방문돌봄: 3, 식사: 3, 외래이동: 6 }, forecast: { 방문돌봄: 2, 식사: 2, 외래이동: 3 } },
      { id: "z4", label: "주변 생활권", discharges: 6, unlinked: 2, demand: { 방문돌봄: 4, 식사: 5, 외래이동: 3 }, supply: { 방문돌봄: 3, 식사: 4, 외래이동: 5 }, forecast: { 방문돌봄: 5, 식사: 5, 외래이동: 4 } },
    ],
  },
};

function supportsFor(city: City): Support[] {
  const base: Support[] = [
    { id: "care", name: "퇴원 후 방문 돌봄", program: city === "busan" ? "부산형 통합돌봄 '퇴원 후 안전 돌봄'" : "통합돌봄 퇴원환자 연계", provider: "재가돌봄센터 가 (가상)", altProvider: "재가돌봄센터 나 (가상)", required: true, status: "proposed" },
    { id: "meal", name: "식사 지원", program: "통합돌봄 지역특화 돌봄", provider: "공공급식센터 (가상)", altProvider: "지역 반찬나눔 (가상)", via: city === "busan" ? "단지 배송로봇" : undefined, required: true, status: "proposed" },
    { id: "nurse", name: "방문간호·건강 확인", program: "보건소 방문건강관리", provider: "보건소 방문간호팀 (가상)", altProvider: "보건소 방문간호팀 (가상)", required: false, status: "proposed" },
  ];
  base.push(city === "busan"
    ? { id: "escort", name: "첫 외래 병원 동행", program: "부산형 통합돌봄 '병원 동행'", provider: "병원동행 매니저 (가상)", altProvider: "병원동행 매니저 (가상)", required: false, status: "proposed" }
    : { id: "escort", name: "첫 외래 이동", program: "생활권 모빌리티 안내", provider: "생활권 이동 지원 창구 (가상)", altProvider: "장애인·고령자 이동지원 (가상)", via: "공유차·자율주행 셔틀", required: false, status: "proposed" });
  return base;
}

export function initial(city: City = "busan"): State {
  return { city, phase: "idle", hour: -72, consent: {}, supports: [], form: [], log: [], alerts: [], erased: false, family: { joined: false } };
}

const add = (s: State, who: Role, text: string): LogEntry[] => [...s.log, { hour: s.hour, who, text }];

export type Action =
  | { type: "city"; city: City }
  | { type: "register" }
  | { type: "consent"; items: ConsentId[] }
  | { type: "send" }
  | { type: "decide" }
  | { type: "familyJoin" }
  | { type: "respond"; id: string; accept: boolean }
  | { type: "discharge" }
  | { type: "check72" }
  | { type: "reassign"; id: string }
  | { type: "risk" }
  | { type: "close14" };

export function step(s: State, a: Action): State {
  switch (a.type) {
    case "city":
      return initial(a.city);

    case "register": {
      if (s.phase !== "idle") return s;
      const c = CITY[s.city];
      return { ...s, phase: "registered", log: add(s, "병원", `${c.hospital} 퇴원지원 담당자가 A씨(70대) 퇴원 예정을 등록하고 동의 요청을 보냄`) };
    }

    case "consent": {
      if (s.phase !== "registered") return s;
      const consent = Object.fromEntries(a.items.map((i) => [i, true])) as State["consent"];
      const needs = CONSENT_ITEMS.filter((i) => i.need).every((i) => consent[i.id]);
      if (!needs) return s;
      const form = draftForm(consent);
      const t = { ...s, consent, form, supports: supportsFor(s.city), phase: "consented" as Phase };
      return {
        ...t,
        log: [
          ...add(s, "환자", `항목별 동의 ${a.items.length}개 (동의하지 않은 항목은 전달되지 않음)`),
          { hour: s.hour, who: "씩씩케어", text: `AI가 회복·돌봄 계획 ${t.supports.length}건과 통합지원 신청서 초안(${form.filter((f) => f.from !== "확인 필요").length}칸 자동 채움)을 만듦` },
        ],
      };
    }

    case "send": {
      if (s.phase !== "consented") return s;
      return { ...s, phase: "sent", hour: -48, log: add({ ...s, hour: -48 }, "병원", "담당자가 빈칸 확인 후 지자체로 전송 (재입력 없음)") };
    }

    case "decide": {
      if (s.phase !== "sent") return s;
      const supports = s.supports.map((x) => ({ ...x, status: "approved" as SupportStatus }));
      return { ...s, phase: "decided", hour: -24, supports, log: add({ ...s, hour: -24 }, "지자체", `통합돌봄 담당자가 지원 ${supports.length}건을 결정하고 제공기관에 요청`) };
    }

    case "familyJoin": {
      if (s.family.joined || !["consented", "sent", "decided"].includes(s.phase)) return s;
      return {
        ...s,
        family: { joined: true, joinedAt: s.hour, role: "첫 외래 동행" },
        log: add(s, "가족", "서울 사는 딸이 초대 링크로 참여. 현장에 오지 않고도 같은 계획을 보며 '첫 외래 동행'을 맡음"),
      };
    }

    case "respond": {
      if (s.phase !== "decided" && s.phase !== "discharged") return s;
      const sup = s.supports.find((x) => x.id === a.id);
      if (!sup || sup.status !== "approved") return s;
      const supports = s.supports.map((x) => x.id === a.id ? { ...x, status: (a.accept ? "accepted" : "held") as SupportStatus, reason: a.accept ? undefined : "제공기관 일정 부족" } : x);
      return { ...s, supports, log: add(s, "제공기관", `${sup.provider}: '${sup.name}' ${a.accept ? "수락, 첫 일정 등록 → 가족 앱에 반영" : "보류(일정 부족)"}`) };
    }

    case "discharge": {
      if (s.phase !== "decided") return s;
      let log = add({ ...s, hour: 0 }, "환자", "퇴원. 외래 날짜·복약 시간이 앱 일정으로 들어감");
      const supports = s.supports.map((x) => {
        if (x.status !== "accepted") return x;
        if (x.via) log = [...log, { hour: 0, who: "도시 인프라", text: `${x.via}: '${x.name}' 전달 기록이 장부에 남음` }];
        return x.id === "meal" || x.via ? { ...x, status: "started" as SupportStatus } : x;
      });
      if (s.family.joined) log = [...log, { hour: 0, who: "가족", text: "딸(서울): 퇴원 완료와 식사 도착을 앱에서 실시간으로 확인" }];
      return { ...s, phase: "discharged", hour: 0, supports, log };
    }

    case "check72": {
      if (s.phase !== "discharged") return s;
      const log = [...s.log];
      const alerts: string[] = [];
      const supports = s.supports.map((x) => {
        if (x.status === "accepted") { log.push({ hour: 24, who: "제공기관", text: `${x.provider}: '${x.name}' 첫 제공 완료` }); return { ...x, status: "started" as SupportStatus }; }
        if (x.required && (x.status === "held" || x.status === "approved")) {
          const reason = x.reason ?? "제공기관 응답 없음";
          alerts.push(`'${x.name}' 72시간 안에 시작되지 않음 · 사유: ${reason}`);
          log.push({ hour: 72, who: "씩씩케어", text: `이행 확인: '${x.name}' 미시작(${reason}) → 지자체 담당자에게 재알림` });
          return { ...x, status: "delayed" as SupportStatus, reason };
        }
        return x;
      });
      log.push({ hour: 72, who: "환자", text: "오늘 회복 기록: 통증 4/10 · 체온 정상 · 약 모두 먹음" });
      if (s.family.joined) log.push({ hour: 72, who: "가족", text: alerts.length ? `딸(서울)에게 알림: ${alerts.length}건 지연, 지자체가 확인 중` : "딸(서울)에게 알림: 계획된 지원이 모두 시작됨" });
      return { ...s, phase: "h72", hour: 72, supports, alerts, log };
    }

    case "reassign": {
      const sup = s.supports.find((x) => x.id === a.id);
      if (!sup || sup.status !== "delayed") return s;
      const supports = s.supports.map((x) => x.id === a.id ? { ...x, status: "reassigned" as SupportStatus, provider: x.altProvider } : x);
      const alerts = s.alerts.filter((m) => !m.startsWith(`'${sup.name}'`));
      let log = add(s, "지자체", `'${sup.name}' 대체 기관 ${sup.altProvider} 배정 → 가족 앱 일정 갱신`);
      if (s.family.joined) log = [...log, { hour: s.hour, who: "가족" as Role, text: `딸(서울)에게 알림: '${sup.name}' 새 방문 일정 확정` }];
      return { ...s, supports, alerts, log };
    }

    case "risk": {
      if (s.phase !== "h72" || s.alerts.length > 0) return s;
      const signals = ["통증 3일 연속 상승 (3 → 4 → 6)", "미열 이틀째 (37.8℃)", "수술 부위 진물 체크"];
      const nurse = "보건소 방문간호팀 (가상)";
      return {
        ...s, phase: "d5", hour: 120, risk: { signals, level: "확인 필요", nurse },
        log: [
          ...s.log,
          { hour: 120, who: "환자", text: "오늘 회복 기록: 통증 6/10 · 미열 37.8℃ · 상처 진물 있음" },
          { hour: 120, who: "씩씩케어", text: `위험 신호 감지: ${signals.join(" · ")} → '확인 필요'로 분류 (진단 아님)` },
          { hour: 120, who: "가족", text: "딸(서울)에게 알림: 엄마 회복 기록에서 확인이 필요한 변화가 있어요" },
          { hour: 120, who: "지자체", text: `${nurse}에 오늘 방문 확인 요청 → 방문 후 외래 앞당김 여부를 병원에 문의` },
          { hour: 120, who: "씩씩케어", text: "응급카드 준비: 119 연결 시 수술 종류·퇴원일·복용약·보호자 연락처(동의 항목)를 구급대에 전달" },
        ],
      };
    }

    case "close14": {
      if (s.phase !== "h72" && s.phase !== "d5") return s;
      const supports = s.supports.map((x) => (x.status === "started" || x.status === "reassigned" ? { ...x, status: "done" as SupportStatus } : x));
      const log = [
        ...add({ ...s, hour: 336 }, "씩씩케어", `14일 집중 인계 완료: 계획 ${supports.length}건 중 ${supports.filter((x) => x.status === "done").length}건 완료 → 지자체 정기 관리로 넘김`),
        { hour: 336, who: "씩씩케어" as Role, text: "기관 간 임시 연계정보 파기 (병원·지자체 기록은 각 기관 보존 기준, 환자·가족 앱 기록은 계속 사용)" },
        { hour: 336, who: "가족" as Role, text: "이후 일정 자동 등록: 정기 외래 리포트 · 퇴원 30일 미신청 지원 점검 · 90일 보험 청구 확인 · 150일 재난적의료비 기한 확인" },
      ];
      return { ...s, phase: "d14", hour: 336, supports, log, erased: true };
    }
  }
}

function draftForm(consent: State["consent"]): FormField[] {
  return [
    { label: "대상자", value: "A씨 · 70대 · 1인 가구", from: "병원 전달" },
    { label: "퇴원 예정일", value: consent.discharge ? "D-Day (등록일 + 3일)" : "—", from: consent.discharge ? "병원 전달" : "확인 필요" },
    { label: "첫 외래", value: consent.discharge ? "퇴원 후 10일" : "—", from: consent.discharge ? "병원 전달" : "확인 필요" },
    { label: "복약", value: consent.meds ? "4종 · 하루 3회" : "—", from: consent.meds ? "병원 전달" : "확인 필요" },
    { label: "일상생활 수행", value: consent.care ? "보행 보조 필요, 식사 준비 어려움" : "—", from: consent.care ? "AI 초안" : "확인 필요" },
    { label: "필요 서비스", value: "방문 돌봄 · 식사 · 방문간호 · 외래 동행", from: "AI 초안" },
    { label: "보호자", value: consent.contact ? "딸 (원거리)" : "동의 안 함 → 전달 안 됨", from: consent.contact ? "병원 전달" : "확인 필요" },
    { label: "진단·수술", value: consent.diagnosis ? "무릎 수술" : "동의 안 함 → 전달 안 됨", from: consent.diagnosis ? "병원 전달" : "확인 필요" },
  ];
}

export function kpis(s: State) {
  const req = s.supports.filter((x) => x.required);
  const linked = (x: Support) => ["accepted", "started", "reassigned", "done"].includes(x.status);
  const startedAll = s.supports.filter((x) => ["started", "reassigned", "done"].includes(x.status)).length;
  return {
    requiredLinked: req.filter(linked).length,
    requiredTotal: req.length,
    autoFilled: s.form.filter((f) => f.from !== "확인 필요").length,
    pending: s.supports.filter((x) => x.status === "delayed").length,
    started: startedAll,
    total: s.supports.length,
  };
}

export function dayLabel(hour: number) {
  if (hour < 0) return `퇴원 D${Math.round(hour / 24)}`;
  if (hour === 0) return "퇴원 당일";
  if (hour < 24 * 7) return `퇴원 후 ${hour}시간`;
  return `퇴원 후 ${Math.round(hour / 24)}일`;
}

export const STATUS_LABEL: Record<SupportStatus, string> = {
  proposed: "AI 초안", approved: "지자체 승인", accepted: "제공기관 수락", held: "보류", started: "제공 중",
  delayed: "미시작 · 재알림", reassigned: "대체 배정", done: "완료",
};
