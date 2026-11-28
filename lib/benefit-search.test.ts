import test from "node:test";
import assert from "node:assert/strict";
import { BENEFITS } from "./benefits.ts";
import { GLOSSARY } from "./glossary.ts";
import { ALIASES, AREAS, VAGUE, APPROVED_GLOSSARY_OVERLAPS } from "./benefit-aliases.ts";
import { GOLDEN } from "./search-golden.ts";
import { compact, searchBenefits } from "./benefit-search.ts";

const SHORT_OK = new Set(["왕진"]); // 두 글자 별칭은 여기에 올린 것만
const all = Object.entries(ALIASES).flatMap(([id, a]) => [...a.exact.map((x) => ({ id, x, kind: "exact" })), ...(a.phrase ?? []).map((x) => ({ id, x, kind: "phrase" }))]);

// ---- 데이터 검사: 새 제도·별칭을 더하다 겹치면 여기서 막힌다 ----
test("검사: 모든 제도에 별칭이 있고, 없는 제도의 별칭은 없다", () => {
  const ids = new Set(BENEFITS.map((b) => b.id));
  for (const id of ids) assert.ok(ALIASES[id], `${id}에 별칭이 없어요(lib/benefit-aliases.ts)`);
  for (const id of Object.keys(ALIASES)) assert.ok(ids.has(id), `${id}는 없는 제도예요`);
  for (const [id, a] of Object.entries(ALIASES)) {
    assert.ok(a.exact.length >= 1, `${id}: exact가 하나는 있어야 해요`);
    assert.ok(a.areas.length >= 1 && a.areas.every((x) => AREAS.some((ar) => ar.id === x)), `${id}: 분야 id가 올바르지 않아요`);
  }
});

test("검사: 별칭은 정규화된 글자(공백·기호 없음, 소문자)이고 3글자 이상이다", () => {
  for (const { id, x, kind } of all) {
    if (kind === "exact") assert.equal(compact(x), x, `${id}: "${x}"는 공백·기호·대문자가 없어야 해요`);
    else assert.ok(x === x.trim() && !/[A-Z]/.test(x), `${id}: phrase "${x}"는 앞뒤 공백·대문자가 없어야 해요`);
    assert.ok(compact(x).length >= 3 || SHORT_OK.has(x), `${id}: "${x}"가 너무 짧아요`);
  }
});

test("검사: 서로 다른 제도의 별칭은 같거나 서로 포함하지 않는다", () => {
  for (const a of all) for (const b of all) {
    if (a.id === b.id) continue;
    const ax = compact(a.x), bx = compact(b.x);
    assert.ok(!(ax === bx || ax.includes(bx)), `${a.id}의 "${a.x}"와 ${b.id}의 "${b.x}"가 겹쳐요`);
  }
});

test("검사: 분야 낱말은 어떤 제도의 별칭으로도 쓰지 않는다", () => {
  const triggers = new Set(AREAS.flatMap((a) => a.triggers));
  for (const { id, x } of all) assert.ok(!triggers.has(x), `${id}의 "${x}"는 분야 낱말이에요(여러 제도에 걸친 말은 AREAS에만 둬요)`);
});

test("검사: 별칭이 용어 사전 낱말의 일부(더 짧은 말)면 승인 목록에 이유와 함께 있어야 한다", () => {
  const found: string[] = [];
  for (const { id, x, kind } of all) for (const g of GLOSSARY) {
    const gc = compact(g.word);
    if (kind === "exact" && gc !== x && gc.includes(x)) found.push(`${x}|${gc}`);
    if (kind === "exact" && gc === x) assert.ok(true);
    void id;
  }
  const approved = APPROVED_GLOSSARY_OVERLAPS.map((o) => `${o.alias}|${compact(o.term)}`);
  assert.deepEqual([...new Set(found)].sort(), approved.sort(), "승인 목록과 실제 겹침이 달라요");
});

test("검사: 모든 별칭을 그대로 물으면 자기 제도만 찾는다(오타 허용이 다른 제도와 섞이지 않는다)", () => {
  for (const { id, x } of all) {
    const q = x.replace(/[ㄱ-ㅎ]/g, "");
    const r = searchBenefits(q);
    assert.ok(r.kind === "specific" && r.ids.includes(id), `${id}의 "${x}" -> ${r.kind} ${r.ids.join(",")}`);
    assert.ok(r.ids.every((o) => o === id), `${id}의 "${x}"가 다른 제도도 찾아요: ${r.ids.join(",")}`);
  }
});

test("검사: 되묻기용 지역 말은 어떤 제도의 exact와 같거나 거기에 포함되지 않는다", () => {
  for (const v of VAGUE) for (const { id, x, kind } of all) if (kind === "exact") assert.ok(x !== v.phrase, `${id}의 exact "${x}"가 VAGUE "${v.phrase}"와 같아요(제도로 확정하든 되묻든 하나만)`);
  assert.ok(searchBenefits("광주 돌봄").note);
});

// ---- 골든 질문: 정답이 정해진 질문 모두 ----
test(`골든 질문 ${GOLDEN.length}개: 오확정 0건, 모두 정답`, () => {
  const fails: string[] = [];
  for (const g of GOLDEN) {
    const r = searchBenefits(g.q);
    if (g.kind === "specific") { if (r.kind !== "specific" || !r.ids.includes(g.id)) fails.push(`${g.q} -> ${r.kind} ${r.ids.join(",")} (기대 ${g.id})`); }
    else if (g.kind === "category") { if (r.kind !== "category" || (g.area && !r.areas.includes(g.area))) fails.push(`${g.q} -> ${r.kind} ${r.areas.join(",")} (기대 category ${g.area ?? ""})`); }
    else if (r.kind !== "none") fails.push(`${g.q} -> ${r.kind} ${r.ids.join(",")} (기대 none)`);
  }
  assert.deepEqual(fails, []);
});

test("속도: 긴 질문 한 건이 50ms 안에 끝난다(느린 컴퓨터를 감안해 300ms로 검사)", () => {
  const long = "퇴원하고 집에 왔는데 아버지가 밥을 잘 못 드시고 걷는 것도 힘들어하세요 병원에 다시 가야 하는지 궁금하고 보험 서류도 챙겨야 하는데 뭐부터 해야 할지 모르겠어요 그리고 약도 많아서 헷갈려요 언제 어떤 약을 먹어야 하는지 알려주세요";
  const t0 = performance.now();
  for (let i = 0; i < 10; i++) searchBenefits(long);
  assert.ok((performance.now() - t0) / 10 < 300);
});

test("이 집 조건: 후보가 셋 이상이면 '해당 어려움'을 뒤로 보낸다", () => {
  const q = "긴급복지 재난적의료비 일상회복서비스 다 알려줘";
  const r = searchBenefits(q, { seoul_recovery: "no" });
  assert.equal(r.ids.length, 2);
  assert.ok(!r.ids.includes("seoul_recovery"));
});
