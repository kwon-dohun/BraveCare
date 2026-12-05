"use client";
import { useEffect, useRef, useState } from "react";
import { askChat } from "@/app/scan-actions";
import { addTask } from "@/app/actions/tasks";
import type { Auth } from "@/lib/db";
import { isEmergency, isCrisis, CRISIS_ANSWER, type ChatAnswer } from "@/lib/chat";
import Mascot from "@/components/Mascot";
import Icon from "@/components/Icon";

interface Turn { q: string; a?: ChatAnswer; err?: string }

const RED_FLAGS = ["숨쉬기 힘들어요", "가슴이 아프거나 답답해요", "의식이 흐리거나 쓰러졌어요", "말이 어눌하거나 한쪽이 마비돼요", "피가 멈추지 않아요", "열이 38도 이상이에요"];

// 메신저처럼 위에서 아래로 쌓이는 대화. 질문은 오른쪽 민트, 씩씩이 답은 왼쪽 흰 말풍선.
export default function ChatBox({ auth, chips, docCount, initial }: { auth: Auth; chips: string[]; docCount: number; initial: string }) {
  const [text, setText] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [urgent, setUrgent] = useState(false);
  const [crisis, setCrisis] = useState(false);
  const [addingQ, setAddingQ] = useState(false);
  const [addedQ, setAddedQ] = useState<Record<string, boolean>>({});
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  // 글이 길어지면 아랫줄로 늘어나고, 6줄쯤 넘으면 그 안에서 스크롤
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [turns, busy]);

  const ask = async (q: string) => {
    q = q.trim();
    if (!q || busy) return;
    if (isCrisis(q)) { // 모델에 묻지 않고 바로 상담전화를 안내한다
      setText(""); setCrisis(true);
      setTurns((t) => [...t, { q, a: CRISIS_ANSWER }]);
      return;
    }
    if (isEmergency(q)) setUrgent(true);
    setText("");
    setBusy(true);
    setTurns((t) => [...t, { q }]);
    try {
      const past = turns.filter((t) => t.a).slice(-3).map((t) => ({ q: t.q, a: t.a!.summary }));
      const a = await askChat(auth, q, past);
      if (a.urgent) setUrgent(true);
      if (a.summary === CRISIS_ANSWER.summary) setCrisis(true);
      setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, a } : x)));
    } catch (e) {
      // 응급 표현이 있는 질문은 AI가 실패해도 급할 때 할 일을 먼저 알린다
      const msg = isEmergency(q) ? "지금 답을 드리지 못했어요. 증상이 급하면 119나 담당 병원에 바로 연락해 주세요." : e instanceof Error ? e.message : "문제가 생겼어요";
      setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, err: msg } : x)));
    } finally {
      setBusy(false);
    }
  };

  const handleAddQuestion = async (qTitle: string) => {
    if (addingQ || addedQ[qTitle]) return;
    setAddingQ(true);
    try {
      await addTask(auth, qTitle, null, "question");
      setAddedQ((s) => ({ ...s, [qTitle]: true }));
    } catch {
      // ignore
    } finally {
      setAddingQ(false);
    }
  };

  // 홈의 질문창에서 넘어온 질문은 들어오자마자 묻는다
  const started = useRef(false);
  useEffect(() => {
    if (initial && !started.current) { started.current = true; ask(initial); }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 처음 한 번만
  }, []);

  return (
    <div className="flex flex-1 flex-col justify-between pt-3">
      {crisis && (
        <aside className="mb-4 rounded-xl bg-warn-soft p-4 text-ink" role="alert">
          <p className="text-sm font-semibold">지금 바로 이야기할 수 있어요</p>
          <a href="tel:109" className="mt-3 flex items-center justify-center rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-ink">자살예방상담전화 109 (24시간)</a>
          <a href="tel:119" className="mt-2 flex items-center justify-center rounded-full bg-card px-4 py-2.5 text-sm font-semibold shadow-card">당장 위험하면 119</a>
        </aside>
      )}

      {/* 위험 신호는 대화보다 먼저 */}
      {urgent && (
        <aside className="mb-4 rounded-xl bg-warn-soft p-4 text-warn" role="alert">
          <p className="text-sm font-semibold">이럴 땐 기다리지 말고 119·응급실</p>
          <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
            {RED_FLAGS.map((f) => <li key={f}>· {f}</li>)}
          </ul>
          <a href="tel:119" className="mt-3 flex items-center justify-center rounded-full bg-warn px-4 py-2.5 text-sm font-semibold text-white">119에 전화하기</a>
        </aside>
      )}

      <div className="space-y-4" aria-live="polite">
        <Bot>
          <p className="text-callout leading-relaxed">안녕하세요, 씩씩이예요. 일정과 할 일, 받을 수 있는 지원{docCount ? `, 내 서류함의 서류 ${docCount}장` : ""}을 보고 답해 드려요.</p>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">진단이나 약 처방은 하지 않아요. 몸 상태는 꼭 의료진에게 확인해 주세요.</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {chips.map((c) => (
              <button key={c} disabled={busy} onClick={() => ask(c)} className="h-8 min-h-0 rounded-full bg-accent-soft px-3 text-xs font-medium text-accent disabled:opacity-50">{c}</button>
            ))}
          </div>
        </Bot>

        {turns.map((t, i) => (
          <div key={i} className="view-in space-y-3">
            <p className="ml-auto w-fit max-w-[80%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-callout text-ink">{t.q}</p>
            {t.a ? (
              <Answer a={t.a} onGrow={() => end.current?.scrollIntoView({ block: "end" })}>
                {t.a.sourceQuote && t.a.source !== "씩씩케어 정보" ? ( // 우리 집 정보(할 일·일정)에서 온 답은 근거가 답을 되풀이할 뿐이라 칸을 두지 않는다
                  <details className="group mt-2 rounded-lg" onToggle={() => end.current?.scrollIntoView({ block: "end" })}>
                    <summary className="flex min-h-0 w-fit cursor-pointer list-none items-center gap-1 py-1 text-caption font-semibold text-accent [&::-webkit-details-marker]:hidden">
                      근거 보기
                    </summary>
                    <div className="mt-1 rounded-lg bg-background px-3 py-2">
                      <p className="text-caption font-semibold text-accent">{t.a.source}</p>
                      <p className="mt-0.5 text-sm leading-relaxed text-ink/80">“{t.a.sourceQuote}”</p>
                    </div>
                  </details>
                ) : t.a.unverified && (
                  <p className="mt-2 text-caption text-muted">서류 문장과 정확히 맞춰 보지 못한 답이에요. 중요한 건 서류나 병원에 한 번 더 확인해 주세요.</p>
                )}
                {t.a.advice && <p className="mt-2.5 text-sm leading-relaxed text-muted">{t.a.advice}</p>}
                {t.a.tier === "T2" && <p className="mt-2 text-caption text-muted">일반 안내예요. 내 상황에 맞는지는 의료진에게 확인해 주세요.</p>}
                {!!t.a.followUps?.length && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {t.a.followUps.map((f) => (
                      <button key={f} type="button" disabled={busy} onClick={() => ask(f)} className="min-h-0 rounded-full bg-accent-soft px-3 py-2 text-xs font-semibold text-accent disabled:opacity-50">{f}</button>
                    ))}
                  </div>
                )}

                {/* 민감한 의료 질문 발생 시 -> 의료진에게 물어볼 질문 리스트 추가 연결 */}
                {t.a.suggestDoctorQuestion && (
                  <div className="mt-3 rounded-xl border border-primary/40 bg-accent-soft p-3">
                    <p className="text-caption font-semibold text-accent">진료실에서 의료진에게 여쭤볼 수 있어요</p>
                    <p className="mt-1 text-sm leading-relaxed text-ink">“{t.a.suggestDoctorQuestion}”</p>
                    {addedQ[t.a.suggestDoctorQuestion] ? (
                      <p className="mt-2 flex items-center gap-1 text-caption font-semibold text-accent"><Icon name="check" size={12} />물어볼 것에 넣었어요. 외래 리포트에도 나와요</p>
                    ) : (
                      <button
                        type="button"
                        disabled={addingQ}
                        onClick={() => handleAddQuestion(t.a!.suggestDoctorQuestion!)}
                        className="mt-2 flex items-center gap-1 rounded-full bg-card px-3 py-1 text-xs font-semibold text-accent shadow-card hover:bg-accent-soft disabled:opacity-50"
                      >
                        <Icon name="plus" size={13} /> 질문 리스트에 추가
                      </button>
                    )}
                  </div>
                )}
              </Answer>
            ) : t.err ? (
              <Bot><p className="text-callout leading-relaxed text-warn">{t.err}</p></Bot>
            ) : (
              <ThinkingBubble />
            )}
          </div>
        ))}
        <div ref={end} className="scroll-mb-36" />
      </div>

      {/* 입력창은 하단 탭 바로 위에 mt-auto로 붙어 항상 최하단에 위치 */}
      <form className="sticky bottom-[4.5rem] z-10 mt-6 flex items-end gap-2 rounded-[1.5rem] border border-line bg-card/95 p-1.5 pl-4 shadow-lg backdrop-blur-md transition-colors focus-within:border-accent" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
        <label htmlFor="cq" className="sr-only">씩씩이에게 질문</label>
        {/* 16px 글씨라 휴대폰이 입력할 때 화면을 확대하지 않는다. 컴퓨터에서는 Enter로 보내고 Shift+Enter로 줄바꿈, 휴대폰은 Enter가 줄바꿈 */}
        <textarea id="cq" ref={box} rows={1} value={text} maxLength={300} onChange={(e) => setText(e.target.value)} placeholder="무엇이든 물어보세요"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) { e.preventDefault(); ask(text); }
          }}
          className="min-h-0 min-w-0 flex-1 resize-none bg-transparent py-2 text-base leading-6 outline-none" />
        <button disabled={busy || !text.trim()} aria-label="보내기" className="flex h-10 w-10 min-h-0 shrink-0 items-center justify-center rounded-full bg-primary text-ink disabled:opacity-30"><Icon name="send" size={18} /></button>
      </form>
    </div>
  );
}

function Bot({ children, mascotClass }: { children: React.ReactNode; mascotClass?: string }) {
  return (
    <div className="flex items-start gap-2">
      <Mascot size={36} className={`mt-1 ${mascotClass ?? ""}`} />
      <div className="max-w-[85%] rounded-2xl rounded-tl-md bg-card px-4 py-3 shadow-card">{children}</div>
    </div>
  );
}

// 답은 빠르게 타이핑하듯 나오고, 다 나오면 근거·조언이 이어서 떠오른다
function Answer({ a, onGrow, children }: { a: ChatAnswer; onGrow: () => void; children: React.ReactNode }) {
  const full = a.summary;
  // 답이 도착한 뒤에만 그려지므로 window를 바로 읽어도 된다. 움직임 줄이기면 한 번에 보여 준다
  const [n, setN] = useState(() => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? full.length : 0));
  useEffect(() => {
    let i = n;
    if (i >= full.length) return;
    const id = setInterval(() => {
      i = Math.min(full.length, i + 2);
      setN(i);
      if (i % 20 === 0 || i === full.length) onGrow();
      if (i === full.length) clearInterval(id);
    }, 18);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 답 하나에 한 번만
  }, [full]);
  const done = n >= full.length;
  return (
    <Bot>
      <p className="whitespace-pre-line text-callout leading-relaxed" aria-label={full}>
        <span aria-hidden>{full.slice(0, n)}</span>
      </p>
      {done && <div className="view-in">{children}</div>}
    </Bot>
  );
}

function ThinkingBubble() {
  const [delayed, setDelayed] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDelayed(true), 2500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Bot mascotClass="mascot-bob">
      <div className="py-1">
        <div className="flex items-center gap-1.5" aria-label="답을 작성하는 중">
          <span className="dot-bounce h-2.5 w-2.5 rounded-full bg-primary" style={{ animationDelay: "0ms" }} />
          <span className="dot-bounce h-2.5 w-2.5 rounded-full bg-primary" style={{ animationDelay: "150ms" }} />
          <span className="dot-bounce h-2.5 w-2.5 rounded-full bg-primary" style={{ animationDelay: "300ms" }} />
        </div>
        {delayed && (
          <p className="mt-2 text-xs text-muted transition-opacity duration-300">
            답변을 준비하고 있어요. 조금만 기다려 주세요.
          </p>
        )}
      </div>
    </Bot>
  );
}
