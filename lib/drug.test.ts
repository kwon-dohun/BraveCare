import test from "node:test";
import assert from "node:assert/strict";
import { baseName, pickSuggestions, editDistance } from "./drug.ts";

test("약 이름: 용량·성분 괄호·영문을 떼고 제품 이름만", () => {
  assert.equal(baseName("다이크로짇정 25mg"), "다이크로짇정");
  assert.equal(baseName("슈가메트서방정5/1000밀리그램"), "슈가메트서방정");
  assert.equal(baseName("다이크로짇정(히드로클로로티아지드)"), "다이크로짇정");
  assert.equal(baseName("알마겔정 Almagel Tab 500mg"), "알마겔정");
});

test("약 이름 제안: 허가 목록과 한두 글자 다를 때만, 정확히 있으면 제안 안 함", () => {
  assert.equal(editDistance("다이크로진정", "다이크로짇정"), 1);
  assert.deepEqual(pickSuggestions("다이크로진정 25mg", ["다이크로짇정(히드로클로로티아지드)"]), ["다이크로짇정"]);
  assert.deepEqual(pickSuggestions("다이크로짇정 25mg", ["다이크로짇정(히드로클로로티아지드)"]), []);
  assert.deepEqual(pickSuggestions("타이레놀정", ["다이크로짇정"]), []); // 너무 다르면 제안 안 함
  assert.deepEqual(pickSuggestions("다이크로진정", []), []);
});

test("약 이름 후보: 가까운 순으로 여러 개, 같은 제품 이름은 한 번만, 최대 3개", () => {
  const list = ["프로프정", "모프졸정10mg", "모프졸정20mg", "모프롤정", "오프몬정", "모프졸캡슐", "아주다른약"];
  assert.deepEqual(pickSuggestions("오프졸정", list), ["모프졸정", "오프몬정", "모프롤정"]);
  assert.deepEqual(pickSuggestions("모프졸정", list), []); // 이미 허가 이름이면 제안 안 함
});

test("약 이름 후보: 같은 거리면 생김새가 비슷한 글자로 바뀐 후보가 먼저", () => {
  // 실제 식약처 검색 결과에서 가나다순으로 자르면 자누비아가 빠지던 경우
  assert.deepEqual(pickSuggestions("사누비아정100mg", ["나누비아정", "다누비아정", "리누비아정", "자누비아정100mg"]), ["자누비아정", "나누비아정", "다누비아정"]);
  assert.equal(pickSuggestions("크레스톤정", ["크레스논정", "크레스토정"])[0], "크레스토정"); // 받침만 다름
  assert.equal(pickSuggestions("에어달정", ["에어낙정", "에어탈정"])[0], "에어탈정"); // ㄷ/ㅌ
  assert.equal(pickSuggestions("세레브렉스캡슐", ["세레브캡슐", "쎄레브렉스캡슐"])[0], "쎄레브렉스캡슐"); // ㅅ/ㅆ
});

test("DUR: 서류함 약끼리 병용금기·효능군중복, 65세 이상만 노인주의", async () => {
  const { durFindings } = await import("./drug.ts");
  const met = { name: "슈가메트서방정", ingr: "[M244179]메트포르민염산염", taboo: [{ MIXTURE_INGR_KOR_NAME: "이오헥솔", MIXTURE_CLASS_NAME: "X선조영제", PROHBT_CONTENT: "유산 산성증" }], elderly: [], effect: [] };
  const a = { name: "가약정", ingr: "[M1]아세트아미노펜", taboo: [{ MIXTURE_INGR_KOR_NAME: "졸피뎀", MIXTURE_CLASS_NAME: "최면진정제", PROHBT_CONTENT: "호흡 억제" }], elderly: [{ PROHBT_CONTENT: "낙상 위험" }], effect: [{ EFFECT_NAME: "해열진통소염제" }] };
  const b = { name: "나약정", ingr: "[M2]졸피뎀타르타르산염/[M1]아세트아미노펜", taboo: [], elderly: [], effect: [{ EFFECT_NAME: "해열진통소염제" }] };
  const f = durFindings([met, a, b], false);
  assert.ok(f.includes("함께 먹으면 안 되는 조합(병용금기): 가약정 + 나약정 — 호흡 억제"));
  assert.ok(f.includes("슈가메트서방정과 함께 쓰면 안 되는 약 종류(병용금기): X선조영제"));
  assert.ok(f.includes("같은 효능군 약이 겹침(효능군중복, 해열진통소염제): 가약정, 나약정"));
  assert.ok(!f.some((x) => x.startsWith("노인주의")));
  assert.ok(durFindings([a], true).includes("노인주의: 가약정 — 낙상 위험"));
});

test("DUR: 병용금기가 가나다순으로 뒤인 약의 목록에만 있어도 한 번 알린다", async () => {
  const { durFindings } = await import("./drug.ts");
  const a = { name: "가약정", ingr: "[M1]심바스타틴", taboo: [], elderly: [], effect: [] };
  const b = { name: "나약정", ingr: "[M2]이트라코나졸", taboo: [{ MIXTURE_INGR_KOR_NAME: "심바스타틴", PROHBT_CONTENT: "횡문근융해증" }], elderly: [], effect: [] };
  const line = "함께 먹으면 안 되는 조합(병용금기): 가약정 + 나약정 — 횡문근융해증";
  assert.deepEqual(durFindings([a, b], false), [line]);
  assert.deepEqual(durFindings([b, a], false), [line]);
});

test("DUR: 조회하지 못한 약과 8개를 넘은 약은 '없어요'에 넣지 않고 따로 적는다", async () => {
  const { durText } = await import("./drug.ts");
  const med = (name: string, failed = false) => ({ name, ingr: "[M1]성분", taboo: [], elderly: [], effect: [], failed });
  assert.equal(durText(["가약정", "나약정 5mg"], [med("가약정"), med("나약정")], false), "가장 최근 약봉투의 약(가약정, 나약정)끼리는 식약처 DUR 병용금기·효능군중복에 걸리는 조합이 없어요.");
  const partial = durText(["가약정", "나약정", "다약정 5mg"], [med("가약정"), med("나약정", true)], false);
  assert.ok(partial.startsWith("확인하지 못한 약: 나약정, 다약정."));
  assert.ok(!partial.includes("조합이 없어요"));
});

test("DUR: 식약처 조회가 실패하면 빈 결과가 아니라 확인하지 못한 약으로 표시한다", async () => {
  const { durMeds } = await import("./drug.ts");
  const { fetch } = globalThis;
  const key = process.env.DATA_GO_KR_KEY;
  process.env.DATA_GO_KR_KEY = "test";
  globalThis.fetch = async () => { throw new Error("timeout"); };
  try {
    assert.deepEqual((await durMeds(["가약정 5mg", "Tylenol Tab"])).map((m) => [m.name, m.failed]), [["가약정", true], ["Tylenol Tab", true]]);
  } finally {
    globalThis.fetch = fetch;
    if (key === undefined) delete process.env.DATA_GO_KR_KEY;
    else process.env.DATA_GO_KR_KEY = key;
  }
});
