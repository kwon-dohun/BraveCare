"use client";
import Segmented from "@/components/Segmented";
import { useEffect, useState } from "react";
import { updateCase, deleteCase } from "@/app/actions/case";
import { leaveCase, unlinkKakao, rotateAdminToken } from "@/app/actions/family";
import type { Auth } from "@/lib/db";
import type { CaseInput, Income, Living, Reason } from "@/lib/benefits";
import { SIDO, SIGUNGU, REASON_LABEL, LIVING_LABEL, INCOME_OPTIONS } from "@/lib/options";
import { useAct } from "@/components/useAct";
import Mascot from "@/components/Mascot";
import Sheet from "@/components/Sheet";

const field = "mt-1 w-full rounded-xl border border-line bg-card px-4 py-3";

export function CaseForm({ auth, input, selfCare, onSaved }: { auth: Auth; input: CaseInput; selfCare: boolean; onSaved?: () => void }) {
  const [v, setV] = useState({ ...input, self: selfCare, undecided: input.dischargeDate === null, date: input.dischargeDate ?? "", birth: String(input.birthYear) });
  const [saved, setSaved] = useState(false);
  const { run, pending, err } = useAct();
  const set = (p: Partial<typeof v>) => { setSaved(false); setV((s) => ({ ...s, ...p })); };
  const ok = (v.undecided || !!v.date) && /^\d{4}$/.test(v.birth) && (!SIGUNGU[v.sido]?.length || !!v.sigungu);

  return (
    <form
      className="mt-3 space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => updateCase(auth, { ...input, dischargeDate: v.undecided ? null : v.date, birthYear: Number(v.birth), sido: v.sido, sigungu: v.sigungu, reason: v.reason, living: v.living, income: v.income, isSelfCare: v.living === "alone" && v.self }), () => { setSaved(true); onSaved?.(); });
      }}
    >
      <div>
        <label htmlFor="sd" className="text-sm font-medium">퇴원일</label>
        <input id="sd" type="date" disabled={v.undecided} value={v.date} onChange={(e) => set({ date: e.target.value })} className={`${field} disabled:opacity-40`} />
        <label className="mt-2 flex items-center gap-3"><input type="checkbox" className="h-5 w-5" checked={v.undecided} onChange={(e) => set({ undecided: e.target.checked })} /> 아직 미정이에요</label>
      </div>
      <div>
        <label htmlFor="sb" className="text-sm font-medium">태어난 해</label>
        <input id="sb" inputMode="numeric" maxLength={4} value={v.birth} onChange={(e) => set({ birth: e.target.value.replace(/\D/g, "") })} className={field} />
      </div>
      <div>
        <label htmlFor="ss" className="text-sm font-medium">지내실 곳</label>
        <div className="grid grid-cols-2 gap-2">
          <select
            id="ss"
            value={v.sido}
            onChange={(e) => {
              const nextSido = e.target.value;
              const list = SIGUNGU[nextSido] ?? [];
              set({ sido: nextSido, sigungu: list.length === 1 ? list[0] : "" });
            }}
            className={field}
          >
            {SIDO.map((s) => <option key={s}>{s}</option>)}
          </select>
          {SIGUNGU[v.sido]?.length ? (
            <select aria-label="시·군·구" value={v.sigungu} onChange={(e) => set({ sigungu: e.target.value })} className={field}>
              <option value="">시·군·구 선택</option>
              {SIGUNGU[v.sido].map((s) => <option key={s}>{s}</option>)}
            </select>
          ) : null}
        </div>
      </div>
      <div>
        <label htmlFor="sr" className="text-sm font-medium">입원 이유</label>
        <select id="sr" value={v.reason} onChange={(e) => set({ reason: e.target.value as Reason })} className={field}>{REASON_LABEL.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      </div>
      <div>
        <label htmlFor="sl" className="text-sm font-medium">낮 시간 돌봄</label>
        <select id="sl" value={v.living} onChange={(e) => set({ living: e.target.value as Living })} className={field}>{LIVING_LABEL.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      </div>
      {v.living === "alone" && (
        <div className="view-in">
          <p className="text-sm font-medium">이 앱은 누가 쓰나요</p>
          <div className="mt-1"><Segmented label="이 앱은 누가 쓰나요" active={v.self ? 0 : 1} items={[{ label: "환자 본인", onClick: () => set({ self: true }) }, { label: "떨어져 사는 가족", onClick: () => set({ self: false }) }]} /></div>
          <p className="mt-1 text-xs text-muted">바꿔도 할 일과 기록은 그대로 남아요. 화면만 쓰는 사람에 맞게 바뀌어요.</p>
        </div>
      )}
      <div>
        <label htmlFor="si" className="text-sm font-medium">가구 소득</label>
        <select id="si" value={v.income} onChange={(e) => set({ income: e.target.value as Income })} className={field}>{INCOME_OPTIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      </div>
      {err && <p role="alert" className="text-warn">{err}</p>}
      {saved && <p role="status" className="text-accent">저장했어요. 지원 판정과 날짜를 다시 계산했어요.</p>}
      <button disabled={pending || !ok} className="w-full rounded-xl bg-primary px-5 py-3.5 font-semibold text-ink disabled:opacity-40">{pending ? "저장하는 중…" : "저장"}</button>
    </form>
  );
}

// 환자 정보: 평소엔 요약만 보이고, 수정할 때만 아래에서 올라오는 창에서 폼을 연다(다른 화면의 수정과 같은 방식)
export function PatientInfo({ auth, input, selfCare, summary }: { auth: Auth; input: CaseInput; selfCare: boolean; summary: [string, string][] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-2 rounded-xl bg-card p-4 shadow-card">
      <dl className="divide-y divide-line">
        {summary.map(([k, val]) => (
          <div key={k} className="flex gap-4 py-2 first:pt-0 last:pb-0">
            <dt className="w-16 shrink-0 text-sm text-muted">{k}</dt>
            <dd className="min-w-0 flex-1 text-callout">{val}</dd>
          </div>
        ))}
      </dl>
      <button type="button" onClick={() => setOpen(true)} className="mt-3 w-full rounded-full bg-accent-soft px-5 py-2.5 text-sm font-semibold text-accent">수정</button>
      <Sheet open={open} onClose={() => setOpen(false)} title="환자 정보 고치기">
        {open && <CaseForm auth={auth} input={input} selfCare={selfCare} onSaved={() => setOpen(false)} />}
      </Sheet>
    </div>
  );
}

export function KeyLink({ path }: { path: string }) {
  const [msg, setMsg] = useState("");
  const copy = async () => {
    const url = `${location.origin}${path}`;
    try { await navigator.clipboard.writeText(url); setMsg("주소를 복사했어요."); } catch { setMsg(url); }
  };
  return (
    <>
      <button onClick={copy} className="mt-3 w-full rounded-full bg-accent-soft px-5 py-3 font-semibold text-accent">내 주소 복사</button>
      {msg && <p role="status" className="mt-2 break-all text-sm text-accent">{msg}</p>}
    </>
  );
}

export function RotateKey({ auth }: { auth: Auth }) {
  const [ask, setAsk] = useState(false);
  const { run, pending, err } = useAct();
  if (!ask) return <button onClick={() => setAsk(true)} className="mt-2 w-full text-sm text-muted underline">주소가 새어 나갔다면 새 주소로 바꾸기</button>;
  return (
    <div className="mt-3 rounded-xl border border-warn bg-warn-soft p-4">
      <p className="text-warn">새 주소로 바꾸면 지금 주소는 바로 멈춰요. 저장해 둔 링크와 달력 구독 주소도 새로 받아야 해요.</p>
      {err && <p role="alert" className="mt-1 text-warn">{err}</p>}
      <div className="mt-3 flex gap-2">
        <button onClick={() => setAsk(false)} className="flex-1 rounded-xl bg-card px-4 py-3 shadow-card">취소</button>
        <button disabled={pending} onClick={() => run(() => rotateAdminToken(auth))} className="flex-1 rounded-xl bg-warn px-4 py-3 font-semibold text-white">바꾸기</button>
      </div>
    </div>
  );
}

export function DeleteCase({ auth, stats }: { auth: Auth; stats?: { doneTasks: number; dailyDays: number; docCount: number } }) {
  const [text, setText] = useState("");
  const { run, pending, err } = useAct();
  return (
    <div className="mt-3">
      {stats && (stats.doneTasks > 0 || stats.dailyDays > 0) && (
        <div className="mb-4 rounded-2xl bg-card p-4 shadow-card border border-line">
          <div className="flex items-center gap-3">
            <Mascot size={44} mood="cheer" />
            <div>
              <p className="font-semibold text-ink">그동안 회복을 위해 정말 고생 많으셨어요</p>
              <p className="mt-0.5 text-xs text-muted">
                지금까지 할 일 {stats.doneTasks}개를 끝냈고, {stats.dailyDays}일의 데일리 체크를 기록했어요.
              </p>
            </div>
          </div>
        </div>
      )}

      <aside className="mb-4 rounded-xl bg-[#fff4cc] p-3.5 text-xs text-[#7a5a00] leading-relaxed" aria-label="삭제 전 확인사항">
        <p className="font-bold uppercase tracking-wide">삭제 전 마지막 확인</p>
        <ul className="mt-1 list-disc pl-4 space-y-0.5">
          <li>내년에 쓸 <b>연말정산 장애인증명서</b>와 <b>실손보험 청구 서류</b>는 모두 내려받으셨나요?</li>
          {stats?.docCount ? <li>내 서류함의 <b>서류 {stats.docCount}건</b>도 영구 삭제되어 다시 열람할 수 없어요.</li> : null}
        </ul>
      </aside>

      <label htmlFor="del" className="text-sm">확인을 위해 <b>삭제</b>라고 입력해주세요</label>
      <input id="del" value={text} onChange={(e) => setText(e.target.value)} className={field} autoComplete="off" />
      {err && <p role="alert" className="mt-1 text-warn">{err}</p>}
      <button disabled={pending || text.trim() !== "삭제"} onClick={() => run(() => deleteCase(auth))} className="mt-3 w-full rounded-xl bg-warn px-5 py-3 font-semibold text-white disabled:opacity-40">
        {pending ? "삭제하는 중…" : "기록 전체 삭제"}
      </button>
    </div>
  );
}

const FONTS = [["", "보통"], ["l", "크게"], ["xl", "아주 크게"]] as const;
export function FontSize() {
  const [cur, setCur] = useState("");
  // eslint-disable-next-line react-hooks/set-state-in-effect -- 저장소는 클라이언트에서만 읽을 수 있다
  useEffect(() => { setCur(document.documentElement.dataset.font ?? ""); }, []);
  const pick = (v: string) => {
    setCur(v);
    document.documentElement.setAttribute("data-font", v);
    try { localStorage.setItem("bc:font", v); } catch {}
  };
  return (
    <div className="mt-3"><Segmented label="글자 크기" active={FONTS.findIndex(([v]) => v === cur)} items={FONTS.map(([v, label]) => ({ label, onClick: () => pick(v) }))} /></div>
  );
}

export function UnlinkKakao({ auth }: { auth: Auth }) {
  const { run, pending, err } = useAct();
  return (
    <>
      <p className="mt-3 rounded-xl bg-accent-soft px-4 py-3 text-sm font-medium text-accent">카카오 계정이 연결되어 있어요</p>
      {err && <p role="alert" className="mt-1 text-warn">{err}</p>}
      <button disabled={pending} onClick={() => run(() => unlinkKakao(auth))} className="mt-1 w-full text-sm text-muted underline">연결 끊기</button>
    </>
  );
}

export function LeaveCase({ auth }: { auth: Auth }) {
  const [ask, setAsk] = useState(false);
  const { run, pending, err } = useAct();
  if (!ask) return <button onClick={() => setAsk(true)} className="mt-3 w-full rounded-xl border border-line px-5 py-3 text-muted">가족에서 나가기</button>;
  return (
    <div className="mt-3 rounded-xl border border-warn bg-warn-soft p-4">
      <p className="text-warn">정말 나갈까요? 다시 들어오려면 새 초대 링크가 필요해요.</p>
      {err && <p role="alert" className="mt-1 text-warn">{err}</p>}
      <div className="mt-3 flex gap-2">
        <button onClick={() => setAsk(false)} className="flex-1 rounded-xl bg-card px-4 shadow-card">취소</button>
        <button disabled={pending} onClick={() => run(() => leaveCase(auth))} className="flex-1 rounded-xl bg-warn px-4 font-semibold text-white">나가기</button>
      </div>
    </div>
  );
}
