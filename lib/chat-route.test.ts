import test from "node:test";
import assert from "node:assert/strict";
import { routeChatModel } from "./chat-route.ts";
import { chatJson } from "./llm-call.ts";

const r = (q: string, o: { historyLen?: number; benefitAttached?: boolean } = {}) => routeChatModel({ q, historyLen: o.historyLen ?? 0, benefitAttached: o.benefitAttached ?? false }).route;

test("라우팅: 자료가 직접 답을 담은 질문은 가벼운 모델", () => {
  assert.equal(r("재난적의료비 신청 조건이 뭐야?", { benefitAttached: true }), "light");
  assert.equal(r("의료비 지원 있어?", { benefitAttached: true }), "light");
  assert.equal(r("실손24가 뭐야?"), "light");
  assert.equal(r("산정특례가 뭐야?"), "light");
  assert.equal(r("오늘 먹을 약 몇 개야?"), "light");
  assert.equal(r("이 약 언제 먹어?"), "light");
  assert.equal(r("다음 병원 일정은 언제야?"), "light");
  assert.equal(r("영수증에 비급여 금액이 얼마야?"), "light");
  assert.equal(r("진단서에 적힌 질병명과 코드가 뭐야?"), "light");
});

test("라우팅: 일반 지식·기관 안내·보호자 마음은 강한 모델", () => {
  for (const q of ["치매 검사 어디서 받아?", "보호자가 너무 지쳐요", "당뇨 식단은 어떻게 해?", "장애 등록은 어디서 해?", "간병인은 어떻게 구해?", "요양병원이 뭐야?"]) assert.equal(r(q), "strong", q);
});

test("라우팅: 응급·위기·판단을 구하는 질문은 항상 강한 모델(자료가 붙어 있어도)", () => {
  for (const q of ["숨이 안 쉬어져요", "죽고 싶어요", "어지러운데 이 약 끊어도 돼?", "약을 두 알씩 먹어도 돼?", "혈압이 150인데 괜찮아?", "수술 부위가 빨간데 괜찮아?", "이 약 부작용이 뭐야?"])
    assert.equal(r(q, { benefitAttached: true }), "strong", q);
});

test("라우팅: 앞 대화가 길게 이어졌거나 애매하면 강한 모델", () => {
  assert.equal(r("재난적의료비 조건이 뭐야?", { benefitAttached: true, historyLen: 3 }), "strong");
  assert.equal(r("그럼 얼마나 걸려?"), "strong");
});

// ---- 모델 호출: 한도·오류면 서로 대신한다 ----
// 기본값(둘 다 luna)과 상관없이 대신하기 동작을 보려고 서로 다른 모델로 고정한다
process.env.GPT_MODEL = "gpt-4o";
process.env.GPT_LIGHT_MODEL = "gpt-4.1-mini";
const realFetch = globalThis.fetch;
const fakeFetch = (responses: { status: number }[], seen: string[]) => (async (_url: unknown, init: { body: string }) => {
  seen.push(JSON.parse(init.body).model);
  const s = responses[Math.min(seen.length - 1, responses.length - 1)].status;
  return { ok: s === 200, status: s, text: async () => "err", json: async () => ({ choices: [{ message: { content: '{"summary":"ok"}' } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }) } as unknown as Response;
}) as unknown as typeof fetch;

test("모델 호출: 강한 모델이 한도(429)면 가벼운 모델이 대신 답한다", async () => {
  const seen: string[] = [];
  globalThis.fetch = fakeFetch([{ status: 429 }, { status: 200 }], seen);
  try {
    const out = await chatJson("s", [{ type: "text", text: "q" }], { prefer: "strong", key: "k" });
    assert.deepEqual(seen, ["gpt-4o", "gpt-4.1-mini"]);
    assert.equal(out?.fellBack, true);
    assert.equal(out?.model, "gpt-4.1-mini");
  } finally { globalThis.fetch = realFetch; }
});

test("모델 호출: 가벼운 모델이 먼저일 때도 반대로 대신하고, 둘 다 실패하면 null", async () => {
  const seen: string[] = [];
  globalThis.fetch = fakeFetch([{ status: 500 }, { status: 500 }], seen);
  try {
    assert.equal(await chatJson("s", [{ type: "text", text: "q" }], { prefer: "light", key: "k" }), null);
    assert.deepEqual(seen, ["gpt-4.1-mini", "gpt-4o"]);
  } finally { globalThis.fetch = realFetch; }
});

test("모델 호출: 두 모델이 같아도 오류면 같은 모델로 한 번 더 시도한다", async () => {
  const seen: string[] = [];
  globalThis.fetch = fakeFetch([{ status: 500 }, { status: 200 }], seen);
  process.env.GPT_LIGHT_MODEL = "gpt-4o";
  try {
    assert.equal((await chatJson("s", [{ type: "text", text: "q" }], { prefer: "strong", key: "k" }))?.fellBack, true);
    assert.deepEqual(seen, ["gpt-4o", "gpt-4o"]);
  } finally { globalThis.fetch = realFetch; process.env.GPT_LIGHT_MODEL = "gpt-4.1-mini"; }
});

test("모델 호출: 키가 틀리면(401) 다른 모델로 넘어가지 않고, only는 대신하지 않는다", async () => {
  const seen: string[] = [];
  globalThis.fetch = fakeFetch([{ status: 401 }], seen);
  try {
    assert.equal(await chatJson("s", [{ type: "text", text: "q" }], { prefer: "strong", key: "k" }), null);
    assert.equal(seen.length, 1);
    seen.length = 0;
    globalThis.fetch = fakeFetch([{ status: 429 }], seen);
    assert.equal(await chatJson("s", [{ type: "text", text: "q" }], { only: "gpt-4o", key: "k" }), null);
    assert.equal(seen.length, 1);
  } finally { globalThis.fetch = realFetch; }
});
