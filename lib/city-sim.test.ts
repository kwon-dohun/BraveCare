import { test } from "node:test";
import assert from "node:assert/strict";
import { initial, step, kpis, type State, type Action } from "./city-sim";

const run = (s: State, ...as: Action[]) => as.reduce(step, s);
const path = (city: "busan" | "sejong") => run(
  initial(city),
  { type: "register" },
  { type: "consent", items: ["discharge", "meds", "care"] },
  { type: "send" },
  { type: "decide" },
  { type: "respond", id: "meal", accept: true },
  { type: "respond", id: "escort", accept: true },
  { type: "respond", id: "nurse", accept: true },
  { type: "respond", id: "care", accept: false },
  { type: "discharge" },
  { type: "check72" },
);

test("필수 동의 항목이 빠지면 다음 단계로 가지 않는다", () => {
  const s = run(initial(), { type: "register" }, { type: "consent", items: ["discharge", "meds"] });
  assert.equal(s.phase, "registered");
});

test("동의하지 않은 항목은 서식에 채워지지 않는다", () => {
  const s = run(initial(), { type: "register" }, { type: "consent", items: ["discharge", "meds", "care"] });
  const dx = s.form.find((f) => f.label === "진단·수술");
  assert.equal(dx?.from, "확인 필요");
  assert.match(dx!.value, /전달 안 됨/);
});

test("순서를 건너뛴 동작은 무시된다", () => {
  const s = run(initial(), { type: "decide" }, { type: "check72" });
  assert.equal(s.phase, "idle");
});

test("72시간에 시작 안 된 필수 지원만 재알림되고, 대체 배정하면 알림이 풀린다", () => {
  const s = path("busan");
  assert.equal(s.phase, "h72");
  assert.equal(s.alerts.length, 1);
  assert.equal(s.supports.find((x) => x.id === "care")?.status, "delayed");
  assert.equal(kpis(s).pending, 1);
  const r = step(s, { type: "reassign", id: "care" });
  assert.equal(r.alerts.length, 0);
  assert.equal(r.supports.find((x) => x.id === "care")?.provider, "재가돌봄센터 나 (가상)");
  assert.equal(kpis(r).requiredLinked, kpis(r).requiredTotal);
});

test("부산은 배송로봇 전달 기록이 장부에 남는다", () => {
  const s = path("busan");
  assert.ok(s.log.some((l) => l.who === "도시 인프라" && l.text.includes("배송로봇")));
});

test("세종은 외래 이동이 모빌리티로 연결된다", () => {
  const s = path("sejong");
  assert.ok(s.log.some((l) => l.who === "도시 인프라" && l.text.includes("셔틀")));
});

test("14일 마무리에서 임시 연계정보를 파기한다", () => {
  const s = run(path("busan"), { type: "reassign", id: "care" }, { type: "close14" });
  assert.equal(s.phase, "d14");
  assert.equal(s.erased, true);
  assert.ok(s.supports.every((x) => x.status === "done"));
});

test("원거리 가족이 참여하면 지연·재배정 소식이 가족에게도 기록된다", () => {
  const s = run(initial("busan"), { type: "register" }, { type: "consent", items: ["discharge", "meds", "care"] }, { type: "send" }, { type: "decide" }, { type: "familyJoin" },
    { type: "respond", id: "meal", accept: true }, { type: "respond", id: "care", accept: false }, { type: "discharge" }, { type: "check72" }, { type: "reassign", id: "care" });
  const fam = s.log.filter((l) => l.who === "가족");
  assert.ok(fam.some((l) => l.text.includes("지연")));
  assert.ok(fam.some((l) => l.text.includes("새 방문 일정")));
});

test("72시간 확인 뒤 회복 기록에서 위험 신호를 찾아 확인 요청하고 응급카드를 준비한다", () => {
  const s = run(path("busan"), { type: "reassign", id: "care" }, { type: "risk" });
  assert.equal(s.phase, "d5");
  assert.equal(s.risk?.level, "확인 필요");
  assert.ok(s.log.some((l) => l.text.includes("응급카드")));
  assert.equal(step(s, { type: "close14" }).phase, "d14");
});

test("재알림이 남아 있으면 위험 신호 단계로 넘어가지 않는다", () => {
  const s = step(path("busan"), { type: "risk" });
  assert.equal(s.phase, "h72");
});
