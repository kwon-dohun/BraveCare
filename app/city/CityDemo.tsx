"use client";
import { useMemo, useState } from "react";
import Mascot from "@/components/Mascot";
import {
  CITY, CONSENT_ITEMS, STATUS_LABEL, dayLabel, initial, kpis, step,
  type Action, type City, type ConsentId, type Role, type State, type Support,
} from "@/lib/city-sim";

// 시연 영상을 한 번에 찍을 수 있게 정해 둔 순서. '다음 장면'은 이 중 지금 할 수 있는 첫 동작을 실행한다.
const SCRIPT: Action[] = [
  { type: "register" },
  { type: "consent", items: ["discharge", "meds", "care", "contact"] },
  { type: "send" },
  { type: "decide" },
  { type: "familyJoin" },
  { type: "respond", id: "meal", accept: true },
  { type: "respond", id: "escort", accept: true },
  { type: "respond", id: "nurse", accept: true },
  { type: "respond", id: "care", accept: false },
  { type: "discharge" },
  { type: "check72" },
  { type: "reassign", id: "care" },
  { type: "risk" },
  { type: "close14" },
];

const ROLE_STYLE: Record<Role, string> = {
  병원: "bg-[#e6f0ff] text-[#1d4ed8]",
  환자: "bg-[#ffeee6] text-[#9a3412]",
  가족: "bg-[#ffeee6] text-[#9a3412]",
  지자체: "bg-[#f1e9ff] text-[#6d28d9]",
  제공기관: "bg-[#fff6d6] text-[#854d0e]",
  "도시 인프라": "bg-accent-soft text-accent",
  씩씩케어: "bg-[#e7f4f1] text-ink",
};

const STATUS_STYLE: Record<Support["status"], string> = {
  proposed: "bg-line text-muted",
  approved: "bg-[#f1e9ff] text-[#6d28d9]",
  accepted: "bg-[#fff6d6] text-[#854d0e]",
  held: "bg-warn-soft text-warn",
  started: "bg-accent-soft text-accent",
  delayed: "bg-[#fde2e2] text-[#b91c1c]",
  reassigned: "bg-[#e6f0ff] text-[#1d4ed8]",
  done: "bg-primary text-ink",
};

export default function CityDemo() {
  const [s, setS] = useState<State>(() => initial("busan"));
  const act = (a: Action) => setS((cur) => step(cur, a));
  const next = useMemo(() => SCRIPT.find((a) => step(s, a) !== s), [s]);
  const k = kpis(s);
  const c = CITY[s.city];

  // 지금 손이 가야 하는 쪽을 테두리로 짚어 준다
  const focus: Record<string, boolean> = {
    hospital: s.phase === "idle" || s.phase === "consented",
    patient: s.phase === "registered",
    gov: s.phase === "sent" || s.alerts.length > 0,
    provider: s.supports.some((x) => x.status === "approved") && s.family.joined,
    family: s.phase === "decided" && !s.family.joined,
  };

  return (
    <main className="mx-auto w-full max-w-[1440px] px-6 py-6">
      {/* 머리 */}
      <header className="flex flex-wrap items-center gap-4">
        <Mascot size={44} />
        <div className="min-w-0">
          <h1 className="font-display text-title text-ink">씩씩케어 돌봄 인계 장부</h1>
          <p className="text-sm text-muted">병원에서 시작해 도시가 완성하는 퇴원 후 14일 · {c.name} {c.area}</p>
        </div>
        <span className="rounded-full bg-warn-soft px-3 py-1 text-xs font-semibold text-warn">시연용 시뮬레이션 · 기관·인물·수치는 모두 가상</span>
        <div className="ml-auto flex items-center gap-2">
          <div className="flex rounded-full bg-card p-1 shadow-card">
            {(["busan", "sejong"] as City[]).map((id) => (
              <button key={id} type="button" onClick={() => act({ type: "city", city: id })}
                className={`min-h-0 rounded-full px-4 py-2 text-sm font-semibold ${s.city === id ? "bg-accent-soft text-accent" : "text-muted"}`}>
                {CITY[id].name}
              </button>
            ))}
          </div>
          <span className="rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white tabular-nums">{dayLabel(s.hour)}</span>
          <button type="button" onClick={() => setS(initial(s.city))} className="min-h-0 rounded-full px-3 py-2 text-sm text-muted hover:text-ink">처음부터</button>
          <button type="button" disabled={!next} onClick={() => next && act(next)} className="min-h-0 bg-primary px-5 py-2 text-sm font-bold text-ink">
            {next ? "다음 장면 ▶" : "시연 끝"}
          </button>
        </div>
      </header>

      {/* 지표 */}
      <section className="mt-5 grid grid-cols-4 gap-3">
        <Kpi label="필수 지원 연결" value={`${k.requiredLinked} / ${k.requiredTotal || "-"}`} hint="72시간 안에 연결돼야 하는 지원" />
        <Kpi label="서식 자동 채움" value={`${k.autoFilled}칸`} hint="병원·지자체 재입력 없이 전달" />
        <Kpi label="미완료 재알림" value={`${k.pending}건`} hint="담당자 확인 대기" warn={k.pending > 0} />
        <Kpi label="제공 시작" value={`${k.started} / ${k.total || "-"}`} hint="계획된 지원 중 실제 시작" />
      </section>

      {/* 네 기관 화면 */}
      <section className="mt-5 grid grid-cols-[1fr_1.15fr_1fr_320px] gap-4">
        <Pane title="병원 퇴원지원" who="병원" sub={c.hospital} on={focus.hospital}>
          <Hospital s={s} act={act} />
        </Pane>
        <Pane title="지자체 인계 장부" who="지자체" sub={c.office} on={focus.gov}>
          <Gov s={s} act={act} />
        </Pane>
        <Pane title="돌봄 제공기관" who="제공기관" sub="지역 돌봄 제공기관 (가상)" on={focus.provider}>
          <Provider s={s} act={act} />
        </Pane>
        <Phone key={`${s.city}-${s.log.length === 0}`} s={s} act={act} on={focus.patient || focus.family} />
      </section>

      {/* 장부 기록 + 생활권 현황 */}
      <section className="mt-5 grid grid-cols-[1.4fr_1fr] gap-4">
        <div className="rounded-xl bg-card p-5 shadow-card">
          <h2 className="text-headline font-bold">장부 기록</h2>
          <p className="text-xs text-muted">퇴원 한 건을 중심으로 기관마다 한 일이 시간순으로 쌓여요. 각 기관은 권한에 맞는 상태만 봐요.</p>
          <ol className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
            {s.log.length === 0 && <li className="text-sm text-muted">아직 기록이 없어요. ‘다음 장면’을 눌러 시작하세요.</li>}
            {s.log.map((l, i) => ({ ...l, i })).sort((a, b) => b.hour - a.hour || b.i - a.i).map((l) => (
              <li key={l.i} className="flex items-start gap-2 text-sm">
                <span className="w-24 shrink-0 pt-0.5 text-xs tabular-nums text-muted">{dayLabel(l.hour)}</span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${ROLE_STYLE[l.who]}`}>{l.who}</span>
                <span>{l.text}</span>
              </li>
            ))}
          </ol>
        </div>
        <Zones s={s} />
      </section>
    </main>
  );
}

function Kpi({ label, value, hint, warn = false }: { label: string; value: string; hint: string; warn?: boolean }) {
  return (
    <div className="rounded-xl bg-card px-5 py-4 shadow-card">
      <p className="text-xs font-semibold text-muted">{label}</p>
      <p className={`font-display text-[2rem] leading-tight tabular-nums ${warn ? "text-[#b91c1c]" : "text-ink"}`}>{value}</p>
      <p className="text-caption text-muted">{hint}</p>
    </div>
  );
}

function Pane({ title, who, sub, on, children }: { title: string; who: Role; sub: string; on: boolean; children: React.ReactNode }) {
  return (
    <div data-pane={who} className={`flex min-h-[460px] flex-col rounded-xl bg-card p-4 shadow-card transition-shadow ${on ? "ring-2 ring-primary" : ""}`}>
      <div className="flex items-center gap-2">
        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${ROLE_STYLE[who]}`}>{who}</span>
        <h2 className="text-headline font-bold">{title}</h2>
      </div>
      <p className="mb-3 text-xs text-muted">{sub}</p>
      <div className="flex flex-1 flex-col gap-3">{children}</div>
    </div>
  );
}

function Chip({ st }: { st: Support["status"] }) {
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[st]}`}>{STATUS_LABEL[st]}</span>;
}

function Btn({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} className="mt-auto min-h-0 w-full bg-primary py-2.5 text-sm font-bold text-ink">{children}</button>;
}

function Empty({ text }: { text: string }) {
  return <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-sm text-muted"><Mascot size={48} mood="rest" />{text}</div>;
}

function Hospital({ s, act }: { s: State; act: (a: Action) => void }) {
  const patient = (
    <div className="rounded-lg bg-background p-3 text-sm">
      <p className="font-semibold">A씨 · 70대 · 정형외과 병동 (가상)</p>
      <p className="text-muted">무릎 수술 후 회복 · 퇴원 후 혼자 지냄 · 보호자 원거리</p>
    </div>
  );
  if (s.phase === "idle") return <>{patient}<p className="text-sm text-muted">퇴원 3일 전. 등록하면 환자에게 항목별 동의 요청이 가요.</p><Btn onClick={() => act({ type: "register" })}>퇴원 예정 등록 · 동의 요청</Btn></>;
  if (s.phase === "registered") return <>{patient}<Empty text="환자 동의를 기다리는 중이에요" /></>;
  if (s.phase === "consented") return (
    <>
      <p className="text-sm font-semibold">통합지원 신청서 초안 <span className="font-normal text-muted">(AI 작성 · 담당자 검토)</span></p>
      <table className="w-full text-xs">
        <tbody>
          {s.form.map((f) => (
            <tr key={f.label} className="border-b border-line last:border-0">
              <td className="py-1.5 pr-2 text-muted">{f.label}</td>
              <td className="py-1.5">{f.value}</td>
              <td className="py-1.5 text-right">
                <span className={`whitespace-nowrap rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${f.from === "병원 전달" ? "bg-[#e6f0ff] text-[#1d4ed8]" : f.from === "AI 초안" ? "bg-accent-soft text-accent" : "bg-line text-muted"}`}>{f.from}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Btn onClick={() => act({ type: "send" })}>검토 완료 · 지자체로 전송</Btn>
    </>
  );
  return (
    <>
      {patient}
      <div className="rounded-lg bg-accent-soft p-3 text-sm text-ink">
        <p className="font-semibold">지자체 전송 완료 · 재입력 0회</p>
        <p className="text-xs">동의받은 항목만 전달됐어요. 진행 상황은 장부에서 함께 봐요.</p>
      </div>
      <ul className="space-y-1.5 text-sm">
        {s.supports.map((x) => <li key={x.id} className="flex items-center justify-between gap-2"><span>{x.name}</span><Chip st={x.status} /></li>)}
      </ul>
    </>
  );
}

function Gov({ s, act }: { s: State; act: (a: Action) => void }) {
  if (s.phase === "idle" || s.phase === "registered" || s.phase === "consented") return <Empty text="들어온 퇴원 연계가 없어요" />;
  const until72 = Math.max(0, 72 - s.hour);
  return (
    <>
      <div className="flex items-center justify-between rounded-lg bg-background p-3 text-sm">
        <div>
          <p className="font-semibold">A씨 퇴원 연계 1건</p>
          <p className="text-xs text-muted">병원 신청서 초안 · 동의 범위 내 정보</p>
        </div>
        {s.phase !== "d14" && s.phase !== "d5" && (
          <div className="text-right">
            <p className="text-xs text-muted">72시간 이행 확인까지</p>
            <p className={`font-display text-headline tabular-nums ${s.hour >= 72 ? "text-[#b91c1c]" : "text-ink"}`}>{s.hour < 0 ? "퇴원 후 시작" : s.hour >= 72 ? "확인 시점" : `${until72}시간`}</p>
          </div>
        )}
      </div>
      {s.alerts.map((m) => {
        const sup = s.supports.find((x) => m.startsWith(`'${x.name}'`));
        return (
          <div key={m} className="rounded-lg border border-[#fca5a5] bg-[#fef2f2] p-3 text-sm">
            <p className="font-semibold text-[#b91c1c]">미완료 재알림</p>
            <p className="text-xs">{m}</p>
            {sup && <button type="button" onClick={() => act({ type: "reassign", id: sup.id })} className="mt-2 min-h-0 rounded-full bg-[#b91c1c] px-3 py-1.5 text-xs font-bold text-white">대체 기관 배정 ({sup.altProvider})</button>}
          </div>
        );
      })}
      {s.phase === "d5" && s.risk && (
        <div className="rounded-lg border border-[#fdba74] bg-[#fff7ed] p-3 text-sm">
          <p className="font-semibold text-[#9a3412]">회복 위험 신호 · {s.risk.level}</p>
          <ul className="mt-1 space-y-0.5 text-xs">{s.risk.signals.map((x) => <li key={x}>· {x}</li>)}</ul>
          <p className="mt-1.5 text-xs">→ {s.risk.nurse} 오늘 방문 확인 요청됨 · 딸(서울)에게도 알림</p>
          <p className="mt-1 text-[11px] text-muted">AI는 진단하지 않고 ‘확인이 필요한 상황’만 분류해요</p>
        </div>
      )}
      <ul className="space-y-2 text-sm">
        {s.supports.map((x) => (
          <li key={x.id} className="rounded-lg border border-line p-2.5">
            <div className="flex items-center justify-between gap-2"><span className="font-semibold">{x.name}{x.required && <span className="ml-1 text-xs text-[#b91c1c]">필수</span>}</span><Chip st={x.status} /></div>
            <p className="text-xs text-muted">{x.program} · {x.provider}{x.via ? ` · ${x.via}` : ""}</p>
          </li>
        ))}
      </ul>
      {s.phase === "sent" && <Btn onClick={() => act({ type: "decide" })}>지원 결정 · 제공기관에 요청</Btn>}
      {s.phase === "decided" && !s.supports.some((x) => x.status === "approved") && <Btn onClick={() => act({ type: "discharge" })}>퇴원 당일로 ▶</Btn>}
      {s.phase === "discharged" && <Btn onClick={() => act({ type: "check72" })}>퇴원 후 72시간 이행 확인 ▶</Btn>}
      {s.phase === "h72" && s.alerts.length === 0 && <Btn onClick={() => act({ type: "risk" })}>퇴원 후 5일 회복 기록 확인 ▶</Btn>}
      {s.phase === "d5" && <Btn onClick={() => act({ type: "close14" })}>퇴원 후 14일 마무리 ▶</Btn>}
    </>
  );
}

function Provider({ s, act }: { s: State; act: (a: Action) => void }) {
  const list = s.supports.filter((x) => x.status !== "proposed");
  if (list.length === 0) return <Empty text="들어온 돌봄 요청이 없어요" />;
  return (
    <ul className="space-y-2 text-sm">
      {list.map((x) => (
        <li key={x.id} className="rounded-lg border border-line p-2.5">
          <div className="flex items-center justify-between gap-2"><span className="font-semibold">{x.name}</span><Chip st={x.status} /></div>
          <p className="text-xs text-muted">{x.provider}{x.via ? ` → ${x.via}로 전달` : ""}</p>
          {x.reason && x.status !== "reassigned" && x.status !== "done" && <p className="text-xs text-warn">사유: {x.reason}</p>}
          {x.status === "approved" && (
            <div className="mt-2 flex gap-2">
              <button type="button" onClick={() => act({ type: "respond", id: x.id, accept: true })} className="min-h-0 flex-1 rounded-full bg-accent-soft py-1.5 text-xs font-bold text-accent">수락 · 일정 등록</button>
              <button type="button" onClick={() => act({ type: "respond", id: x.id, accept: false })} className="min-h-0 flex-1 rounded-full bg-warn-soft py-1.5 text-xs font-bold text-warn">보류 (일정 부족)</button>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function Phone({ s, act, on }: { s: State; act: (a: Action) => void; on: boolean }) {
  const [manual, setManual] = useState<null | "patient" | "family">(null);
  const [picked, setPicked] = useState<Record<ConsentId, boolean>>({ discharge: true, meds: true, care: true, contact: true, diagnosis: false });
  const view = manual ?? (s.family.joined && s.phase !== "d14" && s.phase !== "d5" ? "family" : s.phase === "decided" ? "family" : "patient");
  const town = s.city === "busan" ? "부산" : "세종";
  const tabs = (
    <div className="mb-2 grid w-[280px] grid-cols-2 rounded-full bg-background p-1 text-xs font-semibold">
      {([["patient", `A씨 (${town})`], ["family", "딸 (서울)"]] as const).map(([id, label]) => (
        <button key={id} type="button" onClick={() => setManual(id)} className={`min-h-0 rounded-full py-1.5 ${view === id ? "bg-card text-ink shadow-card" : "text-muted"}`}>{label}</button>
      ))}
    </div>
  );
  if (view === "family") return (
    <div data-pane="phone" className={`flex flex-col items-center rounded-xl bg-card p-4 shadow-card ${on ? "ring-2 ring-primary" : ""}`}>
      <div className="mb-2 flex w-full items-center gap-2">
        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${ROLE_STYLE["가족"]}`}>원거리 가족</span>
        <h2 className="text-headline font-bold">씩씩케어 앱</h2>
      </div>
      {tabs}
      <div className="flex h-[480px] w-[280px] flex-col gap-2.5 rounded-[2rem] border-[6px] border-ink bg-background p-4">
        <FamilyView s={s} act={act} town={town} />
      </div>
    </div>
  );

  const ok = CONSENT_ITEMS.filter((i) => i.need).every((i) => picked[i.id]);
  let body: React.ReactNode;

  if (s.phase === "idle") body = <Empty text="입원 중이에요. 병원이 퇴원을 등록하면 알려 드릴게요." />;
  else if (s.phase === "registered") body = (
    <>
      <p className="text-headline font-bold">퇴원 정보를 어디까지 보낼까요?</p>
      <p className="text-xs text-muted">고른 항목만 행정복지센터·돌봄 기관에 전달돼요. 14일 뒤 씩씩케어의 연계 정보는 지워져요.</p>
      <ul className="space-y-2">
        {CONSENT_ITEMS.map((i) => (
          <li key={i.id}>
            <label className="flex min-h-0 items-center gap-2 text-sm">
              <input type="checkbox" checked={!!picked[i.id]} onChange={(e) => setPicked({ ...picked, [i.id]: e.target.checked })} />
              <span>{i.label}</span>
              <span className={`ml-auto text-xs ${i.need ? "text-accent" : "text-muted"}`}>{i.need ? "필수" : "선택"}</span>
            </label>
          </li>
        ))}
      </ul>
      <button type="button" disabled={!ok} onClick={() => act({ type: "consent", items: CONSENT_ITEMS.map((i) => i.id).filter((id) => picked[id]) })} className="mt-auto min-h-0 w-full bg-primary py-3 text-sm font-bold text-ink">동의하고 보내기</button>
    </>
  );
  else if (s.phase === "consented" || s.phase === "sent") body = (
    <>
      <p className="text-headline font-bold">퇴원 후 계획을 준비하고 있어요</p>
      <p className="text-xs text-muted">병원과 행정복지센터가 확인 중이에요. 다시 설명하거나 신청할 필요 없어요.</p>
      <Plan s={s} />
    </>
  );
  else if (s.phase === "d5") body = (
    <>
      <p className="text-headline font-bold">오늘 몸 상태가 달라졌어요</p>
      <div className="rounded-lg bg-[#fff7ed] p-2.5 text-xs text-[#9a3412]">통증이 사흘째 올라가고 미열이 있어요. 오늘 보건소 간호사님이 들르기로 했어요.</div>
      <div className="rounded-lg border-2 border-[#b91c1c] bg-card p-2.5 text-xs">
        <p className="font-bold text-[#b91c1c]">응급카드 · 119에 함께 전달</p>
        <ul className="mt-1 space-y-0.5">
          <li>수술: 무릎 수술 · 퇴원 5일째</li>
          <li>복용약: 4종 (진통제 포함)</li>
          <li>보호자: 딸 (서울)</li>
          <li>협력병원: 협력병원 A (가상)</li>
        </ul>
        <p className="mt-1 text-[10px] text-muted">동의한 항목만 담겨요</p>
      </div>
      <button type="button" className="mt-auto min-h-0 w-full rounded-full bg-[#b91c1c] py-3 text-sm font-bold text-white">숨이 차거나 많이 아프면 119</button>
    </>
  );
  else if (s.phase === "d14") body = (
    <div className="flex flex-1 flex-col gap-2.5">
      <div className="flex items-center gap-2"><Mascot size={44} mood="cheer" /><div><p className="text-headline font-bold leading-tight">집중 인계 완료</p><p className="text-xs text-muted">지원 {s.supports.length}건 모두 도착했어요</p></div></div>
      <div className="rounded-lg bg-accent-soft p-2.5 text-xs text-ink">이제 행정복지센터 정기 관리로 이어져요. 기관 사이 연계 정보만 지웠고, 내 기록은 그대로예요.</div>
      <p className="text-xs font-semibold">앞으로의 일정 · 앱이 계속 챙겨요</p>
      <ul className="space-y-1.5 text-xs">
        {[["다음 외래", "회복 리포트 보여주기"], ["퇴원 30일", "아직 신청 안 한 지원 점검"], ["퇴원 90일", "빠진 보험 청구 확인"], ["퇴원 150일", "재난적의료비 신청 기한 확인"]].map(([d, t]) => (
          <li key={d} className="flex items-center gap-2 rounded-lg bg-card p-2 shadow-card"><span className="w-[4.5rem] shrink-0 font-semibold text-accent">{d}</span><span>{t}</span></li>
        ))}
      </ul>
      <p className="text-[11px] text-muted">다시 입원하거나 이상 신호가 이어지면 장부가 다시 열려요.</p>
    </div>
  );
  else body = (
    <>
      <p className="text-headline font-bold">{s.phase === "decided" ? "퇴원 준비가 끝났어요" : "오늘의 회복"}</p>
      {s.family.joined && <div className="rounded-lg bg-[#ffeee6] p-2.5 text-xs text-[#9a3412]">딸(서울)이 함께 보는 중 · 첫 외래 동행 맡음</div>}
      <Plan s={s} />
      {s.phase !== "decided" && <div className="rounded-lg bg-background p-2.5 text-xs">오늘 기록: 통증 4/10 · 체온 정상 · 약 모두 먹음</div>}
    </>
  );

  return (
    <div data-pane="phone" className={`flex flex-col items-center rounded-xl bg-card p-4 shadow-card ${on ? "ring-2 ring-primary" : ""}`}>
      <div className="mb-2 flex w-full items-center gap-2">
        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${ROLE_STYLE["환자"]}`}>환자·가족</span>
        <h2 className="text-headline font-bold">씩씩케어 앱</h2>
      </div>
      {tabs}
      <div className="flex h-[480px] w-[280px] flex-col gap-3 rounded-[2rem] border-[6px] border-ink bg-background p-4">
        {body}
      </div>
    </div>
  );
}

function Plan({ s }: { s: State }) {
  return (
    <ul className="space-y-1.5">
      {s.supports.map((x) => (
        <li key={x.id} className="rounded-lg bg-card p-2.5 text-xs shadow-card">
          <div className="flex items-center justify-between gap-2"><span className="font-semibold">{x.name}</span><Chip st={x.status} /></div>
          <p className="text-muted">{x.status === "proposed" || x.status === "approved" ? x.program : `${x.provider}${x.via ? ` · ${x.via}` : ""}`}</p>
        </li>
      ))}
    </ul>
  );
}

function Zones({ s }: { s: State }) {
  const c = CITY[s.city];
  return (
    <div data-pane="zones" className="rounded-xl bg-card p-5 shadow-card">
      <h2 className="text-headline font-bold">생활권 돌봄 현황 <span className="text-xs font-normal text-muted">(이름 없는 집계 · 가상 데이터)</span></h2>
      <p className="text-xs text-muted">퇴원 3일 전 등록이 쌓이면, 다음 7일 돌봄 수요를 미리 예측해 제공기관 일정을 먼저 확보해요.</p>
      <div data-shot="forecast" className="mt-2 rounded-lg bg-[#f1e9ff] p-2.5 text-xs text-[#5b21b6]"><b>AI 수요 예측</b> · {c.forecastNote}</div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {c.zones.map((z) => (
          <div key={z.id} className="rounded-lg border border-line p-3">
            <div className="flex items-center justify-between text-sm"><span className="font-semibold">{z.label}</span><span className="text-xs text-muted">퇴원 {z.discharges}건 · 미연결 <b className={z.unlinked ? "text-[#b91c1c]" : ""}>{z.unlinked}</b></span></div>
            <ul className="mt-2 space-y-1.5">
              {Object.keys(z.demand).map((r) => {
                const d = z.demand[r], sp = z.supply[r], short = d > sp, f = z.forecast[r], fshort = f > sp;
                return (
                  <li key={r} className="text-xs">
                    <div className="flex justify-between"><span>{r}</span><span className={short ? "font-semibold text-[#b91c1c]" : "text-muted"}>수요 {d} / 공급 {sp}{short ? " · 부족" : ""}</span></div>
                    <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-line">
                      <div className={`h-full rounded-full ${short ? "bg-[#f87171]" : "bg-primary"}`} style={{ width: `${Math.min(100, (d / Math.max(d, sp, f)) * 100)}%` }} />
                    </div>
                    <div className="mt-0.5 flex justify-between text-[10px] text-[#6d28d9]"><span>다음 7일 예측</span><span className={fshort ? "font-semibold" : ""}>수요 {f}{fshort ? ` · ${f - sp}명분 부족 예상` : ""}</span></div>
                    <div className="h-1 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-[#a78bfa]" style={{ width: `${Math.min(100, (f / Math.max(d, sp, f)) * 100)}%` }} /></div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

function FamilyView({ s, act, town }: { s: State; act: (a: Action) => void; town: string }) {
  if (!s.family.joined) {
    if (s.phase === "idle" || s.phase === "registered") return <Empty text="엄마가 퇴원 정보를 보내면 초대 링크가 와요" />;
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
        <Mascot size={56} />
        <p className="text-headline font-bold">엄마의 퇴원 계획에 초대됐어요</p>
        <p className="text-xs text-muted">{town}에 가지 않아도 같은 계획과 진행 상황을 실시간으로 볼 수 있어요.</p>
        <button type="button" onClick={() => act({ type: "familyJoin" })} className="min-h-0 w-full bg-primary py-3 text-sm font-bold text-ink">초대 링크로 참여 · 외래 동행 맡기</button>
      </div>
    );
  }
  const feed = s.log.map((l, i) => ({ ...l, i })).filter((l) => l.hour >= (s.family.joinedAt ?? 0) && l.who !== "씩씩케어").sort((a, b) => b.hour - a.hour || b.i - a.i).slice(0, 4);
  const delayed = s.supports.filter((x) => x.status === "delayed");
  return (
    <>
      <div>
        <p className="text-xs text-muted">서울에서 보는 중 · 실시간</p>
        <p className="text-headline font-bold">엄마 회복 현황 <span className="text-sm font-semibold text-accent">{dayLabel(s.hour)}</span></p>
      </div>
      {s.phase === "d5" && <div className="rounded-lg bg-[#fff7ed] p-2.5 text-xs text-[#9a3412]">엄마 기록에서 확인이 필요한 변화가 있어요 · 오늘 방문간호 확인 예정</div>}
      {delayed.length > 0 && <div className="rounded-lg bg-[#fef2f2] p-2.5 text-xs text-[#b91c1c]">‘{delayed[0].name}’이 아직 시작되지 않아 행정복지센터가 확인 중이에요.</div>}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-lg bg-card p-2 shadow-card"><p className="text-muted">지원 진행</p><p className="font-display text-headline">{s.supports.filter((x) => ["started", "reassigned", "done"].includes(x.status)).length}/{s.supports.length}</p></div>
        <div className="rounded-lg bg-card p-2 shadow-card"><p className="text-muted">내 역할</p><p className="font-semibold">{s.family.role}</p></div>
      </div>
      <p className="text-xs font-semibold">실시간 소식</p>
      <ul className="space-y-1.5">
        {feed.map((l) => (
          <li key={l.i} className="rounded-lg bg-card p-2 text-[11px] leading-snug shadow-card">
            <span className={`mr-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${ROLE_STYLE[l.who]}`}>{l.who}</span>
            <span className="text-muted">{dayLabel(l.hour)}</span>
            <p className="mt-0.5">{l.text}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
