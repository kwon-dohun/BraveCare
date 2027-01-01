// 식약처 의약품 제품 허가정보(공공데이터포털). 전문·일반의약품 모두, 효능효과·용법용량·사용상의 주의사항 본문이 있다.
// 키는 Encoding·Decoding 어느 쪽으로 넣어도 되게 한 번 풀었다가 다시 인코딩한다.
const BASE = "https://apis.data.go.kr/1471000/DrugPrdtPrmsnInfoService08";

interface Item { ITEM_NAME: string; ETC_OTC_CODE?: string; EE_DOC_DATA?: string; UD_DOC_DATA?: string; NB_DOC_DATA?: string; STORAGE_METHOD?: string; CHART?: string; ENTP_NAME?: string; MAIN_ITEM_INGR?: string }

async function call(op: string, itemName: string, rows: number): Promise<Item[]> {
  const raw = process.env.DATA_GO_KR_KEY;
  if (!raw) return [];
  const url = `${BASE}/${op}?serviceKey=${encodeURIComponent(decodeURIComponent(raw))}&type=json&numOfRows=${rows}&item_name=${encodeURIComponent(itemName)}`;
  try {
    // 허가 정보는 자주 안 바뀌어 하루 캐시. 느리거나 막히면 없는 셈 치고 넘어간다(서류 흐름을 막지 않게)
    const r = await fetch(url, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return [];
    const j = await r.json();
    const items = j?.body?.items;
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

// "다이크로짇정 25mg", "슈가메트서방정5/1000밀리그램", "다이크로짇정(히드로클로로티아지드)" → 제품 이름만
export const baseName = (n: string) =>
  n.replace(/\(.*?\)/g, " ").replace(/\d.*$/, "").replace(/[A-Za-z].*$/, "").trim().split(/\s+/)[0] ?? "";

// 두 글자 사이 편집 거리(오타 한두 글자를 잡는 데만 쓴다). sub를 주면 글자 바꿈 비용을 그걸로 잰다
export function editDistance(a: string, b: string, sub = (x: string, y: string): number => (x === y ? 0 : 1)): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + sub(a[i - 1], b[j - 1]));
  return d[a.length][b.length];
}

// 흐린 사진에서 헷갈리기 쉬운 글자 바꿈은 반값: 생김새가 비슷한 초성(ㅅㅆㅈㅉㅊ, ㄷㄸㅌ, ㄱㄲㅋ, ㅂㅃㅍ, ㅇㅎ), ㅐ/ㅔ, 받침만 다름
const CHO_GROUP = [0, 0, 1, 2, 2, 3, 4, 5, 5, 6, 6, 7, 6, 6, 6, 0, 2, 5, 7]; // 초성 19개 → 비슷한 무리 번호
const JUNG_GROUP = (v: number) => (v === 5 ? 1 : v === 7 ? 3 : v); // ㅔ→ㅐ, ㅖ→ㅒ
export function lookAlike(x: string, y: string): number {
  if (x === y) return 0;
  const p = x.charCodeAt(0) - 0xac00, q = y.charCodeAt(0) - 0xac00;
  if (p < 0 || q < 0 || p > 11171 || q > 11171) return 1;
  const [c1, v1, f1] = [Math.floor(p / 588), Math.floor((p % 588) / 28), p % 28];
  const [c2, v2, f2] = [Math.floor(q / 588), Math.floor((q % 588) / 28), q % 28];
  const sameCho = c1 === c2, sameJung = v1 === v2, sameJong = f1 === f2;
  if ((CHO_GROUP[c1] === CHO_GROUP[c2] && sameJung && sameJong) || (sameCho && JUNG_GROUP(v1) === JUNG_GROUP(v2) && sameJong) || (sameCho && sameJung)) return 0.5;
  return 1;
}

// 사진에서 읽은 약 이름이 허가 목록에 없으면, 한두 글자만 다른 제품 이름을 가까운 순으로 최대 max개 돌려준다.
// 같은 거리면 생김새가 비슷한 글자로 바뀐 후보가 먼저(사누비아 → 자누비아가 나누비아보다 앞)
export function pickSuggestions(name: string, official: string[], max = 3): string[] {
  const b = baseName(name);
  const names = [...new Set(official.map(baseName).filter(Boolean))];
  if (b.length < 2 || names.includes(b)) return [];
  return names.map((n) => [n, editDistance(b, n), editDistance(b, n, lookAlike)] as const).filter((x) => x[1] <= 2)
    .sort((x, y) => x[1] - y[1] || x[2] - y[2] || x[0].localeCompare(y[0])).slice(0, max).map((x) => x[0]);
}

// 허가 목록 검색은 이름에 그 글자가 들어 있으면 찾아 준다. 틀린 글자가 한 개일 때 어느 위치든 피해 가도록 짧은 조각 3개(앞 두 글자, 가운데, 끝 두 글자)로 찾는다.
// 끝의 제형(정·캡슐 등)은 빼고 조각을 만든다: "캡슐"로 찾으면 아무 캡슐 50개만 와서 호출만 낭비된다
export async function suggestNames(name: string): Promise<string[]> {
  const b = baseName(name);
  if (b.length < 3) return [];
  const core = b.replace(/(연질캡슐|서방정|캡슐|정|시럽|액|과립)$/, "");
  const c = core.length >= 2 ? core : b;
  const queries = [...new Set([c.slice(0, 2), c.slice(1, 3), c.slice(-2)])];
  const lists = await Promise.all(queries.map((q) => call("getDrugPrdtPrmsnInq08", q, 50)));
  return pickSuggestions(name, lists.flat().map((x) => x.ITEM_NAME));
}

const text = (xml = "") => xml.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<ARTICLE title="([^"]+)"/g, "\n$1\n<").replace(/<[^>]+>/g, " ").replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();

// 씩씩이 근거용: 효능·용법은 다, 주의사항은 앞부분(경고·금기)만. 허가 내용이지 이 환자 처방이 아니라는 걸 붙인다
export async function drugInfo(name: string): Promise<{ name: string; text: string } | null> {
  const b = baseName(name);
  if (b.length < 2) return null;
  const [it] = await call("getDrugPrdtPrmsnDtlInq08", b, 1);
  if (!it) return null;
  // 일반의약품이면 식약처가 환자용 쉬운 말로 쓴 'e약은요'(효능·사용법·주의·함께 먹으면 안 되는 것·부작용·보관)를 앞에 둔다
  const easy = it.ETC_OTC_CODE?.includes("일반") ? await easyInfo(b) : null;
  return {
    name: it.ITEM_NAME,
    text: [
      easy,
      `제품명: ${it.ITEM_NAME} (${it.ETC_OTC_CODE ?? ""}, ${it.ENTP_NAME ?? ""})`,
      it.CHART && `모양: ${it.CHART}`,
      `효능효과: ${text(it.EE_DOC_DATA)}`,
      `용법용량(허가 기준, 실제 먹는 법은 처방을 따름): ${text(it.UD_DOC_DATA).slice(0, 800)}`,
      `사용상의 주의사항(앞부분): ${text(it.NB_DOC_DATA).slice(0, 1500)}`,
      it.STORAGE_METHOD && `보관: ${it.STORAGE_METHOD}`,
    ].filter(Boolean).join("\n"),
  };
}

// 식약처 '의약품개요정보(e약은요)': 일반의약품만, 환자용 쉬운 말. 제품 이름이 같은 것을 고른다
interface Easy { itemName: string; efcyQesitm?: string; useMethodQesitm?: string; atpnWarnQesitm?: string; atpnQesitm?: string; intrcQesitm?: string; seQesitm?: string; depositMethodQesitm?: string }
async function easyInfo(b: string): Promise<string | null> {
  const raw = process.env.DATA_GO_KR_KEY;
  if (!raw) return null;
  try {
    const r = await fetch(`https://apis.data.go.kr/1471000/DrbEasyDrugInfoService/getDrbEasyDrugList?serviceKey=${encodeURIComponent(decodeURIComponent(raw))}&type=json&numOfRows=10&itemName=${encodeURIComponent(b)}`, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(8000) });
    const items: Easy[] = r.ok ? ((await r.json())?.body?.items ?? []) : [];
    const e = items.find((x) => baseName(x.itemName) === b);
    if (!e) return null;
    const t = (s?: string) => (s ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    return [
      "[식약처 e약은요: 환자용 쉬운 설명]",
      t(e.efcyQesitm) && `효능: ${t(e.efcyQesitm)}`,
      t(e.useMethodQesitm) && `사용법(일반 기준, 처방이 있으면 처방을 따름): ${t(e.useMethodQesitm)}`,
      t(e.atpnWarnQesitm) && `경고: ${t(e.atpnWarnQesitm)}`,
      t(e.atpnQesitm) && `주의사항: ${t(e.atpnQesitm)}`,
      t(e.intrcQesitm) && `함께 먹으면 안 되는 것: ${t(e.intrcQesitm)}`,
      t(e.seQesitm) && `부작용: ${t(e.seQesitm)}`,
      t(e.depositMethodQesitm) && `보관: ${t(e.depositMethodQesitm)}`,
      "[식약처 허가정보]",
    ].filter(Boolean).join("\n");
  } catch {
    return null;
  }
}

// ---- 식약처 DUR(의약품 안전사용 정보): 병용금기·노인주의·효능군중복 ----
interface Taboo { INGR_KOR_NAME?: string; MIXTURE_INGR_KOR_NAME?: string; MIXTURE_CLASS_NAME?: string; PROHBT_CONTENT?: string | null }
interface DurItem { EFFECT_NAME?: string; INGR_NAME?: string; PROHBT_CONTENT?: string | null }
// failed: 성분이나 DUR 목록 가운데 조회하지 못한 것이 있는 약
export interface DurMed { name: string; ingr: string; taboo: Taboo[]; elderly: DurItem[]; effect: DurItem[]; failed?: boolean }

// 해당 내용이 없으면 빈 배열, 조회하지 못했으면 null. 둘을 섞으면 확인하지 못한 약도 '걸리는 조합이 없다'가 된다
async function dur<T>(op: string, itemName: string, rows: number): Promise<T[] | null> {
  const raw = process.env.DATA_GO_KR_KEY;
  if (!raw) return null;
  try {
    const r = await fetch(`https://apis.data.go.kr/1471000/DURPrdlstInfoService03/${op}?serviceKey=${encodeURIComponent(decodeURIComponent(raw))}&type=json&numOfRows=${rows}&itemName=${encodeURIComponent(itemName)}`, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const j = await r.json();
    const code = j?.header?.resultCode;
    if (code && code !== "00" && code !== "03") return null; // 00 정상, 03 해당 자료 없음
    const items = j?.body?.items;
    return Array.isArray(items) ? items : [];
  } catch {
    return null;
  }
}

// 약마다 성분(허가정보)과 DUR 목록을 모은다. 약이 많아도 하루 캐시라 같은 약은 다시 묻지 않는다
export async function durMeds(names: string[]): Promise<DurMed[]> {
  return Promise.all(names.slice(0, 8).map(async (name) => {
    const b = baseName(name);
    if (b.length < 2) return { name, ingr: "", taboo: [], elderly: [], effect: [], failed: true }; // 영문 이름처럼 제품 이름을 못 뽑은 약
    const [[detail], taboo, elderly, effect] = await Promise.all([
      call("getDrugPrdtPrmsnDtlInq08", b, 1),
      dur<Taboo>("getUsjntTabooInfoList03", b, 300),
      dur<DurItem>("getOdsnAtentInfoList03", b, 5),
      dur<DurItem>("getEfcyDplctInfoList03", b, 5),
    ]);
    const ingr = detail?.MAIN_ITEM_INGR ?? "";
    return { name: b, ingr, taboo: taboo ?? [], elderly: elderly ?? [], effect: effect ?? [], failed: !ingr || !taboo || !elderly || !effect };
  }));
}

// a의 병용금기 목록에 b의 성분이 있는지
const tabooHit = (a: DurMed, b: DurMed) => a.taboo.find((t) => t.MIXTURE_INGR_KOR_NAME && b.ingr.includes(t.MIXTURE_INGR_KOR_NAME));

// 서류함 약들끼리 맞춰 본 결과를 씩씩이 근거용 줄로. 순수 함수라 테스트한다
export function durFindings(meds: DurMed[], senior: boolean): string[] {
  const out: string[] = [];
  const uniq = <T,>(xs: T[]) => [...new Set(xs)];
  for (const a of meds) {
    for (const b of meds) {
      if (a.name >= b.name) continue; // 쌍마다 한 번만
      const hit = tabooHit(a, b) ?? tabooHit(b, a); // 한쪽 약의 목록에만 있을 수도 있어 둘 다 본다
      if (hit) out.push(`함께 먹으면 안 되는 조합(병용금기): ${a.name} + ${b.name}${hit.PROHBT_CONTENT ? ` — ${hit.PROHBT_CONTENT}` : ""}`);
    }
    const others = uniq(a.taboo.map((t) => t.MIXTURE_CLASS_NAME).filter((c): c is string => !!c)).slice(0, 5);
    if (others.length) out.push(`${a.name}과 함께 쓰면 안 되는 약 종류(병용금기): ${others.join(", ")}`);
    if (senior && a.elderly.length) out.push(`노인주의: ${a.name}${a.elderly[0].PROHBT_CONTENT ? ` — ${a.elderly[0].PROHBT_CONTENT}` : ""}`);
  }
  const byEffect = new Map<string, string[]>();
  for (const m of meds) for (const e of uniq(m.effect.map((x) => x.EFFECT_NAME).filter((x): x is string => !!x))) byEffect.set(e, [...(byEffect.get(e) ?? []), m.name]);
  for (const [e, ns] of byEffect) if (ns.length > 1) out.push(`같은 효능군 약이 겹침(효능군중복, ${e}): ${ns.join(", ")}`);
  return out;
}

// 씩씩이 근거로 넣을 DUR 글. 조회하지 못한 약과 durMeds가 보지 않은 약(8개 초과)은 '없어요'에 넣지 않고 따로 적는다
export function durText(names: string[], meds: DurMed[], senior: boolean): string {
  const lines = durFindings(meds, senior);
  const ok = meds.filter((m) => !m.failed).map((m) => m.name);
  const missed = [...meds.filter((m) => m.failed).map((m) => m.name), ...names.slice(meds.length).map((n) => baseName(n) || n)];
  if (!lines.length && (ok.length > 1 || !missed.length)) lines.push(`가장 최근 약봉투의 약(${ok.join(", ")})끼리는 식약처 DUR 병용금기·효능군중복에 걸리는 조합이 없어요.`);
  if (missed.length) lines.push(`확인하지 못한 약: ${missed.join(", ")}. 이 약을 다른 약과 함께 먹어도 되는지는 식약처 DUR로 확인하지 못했어요.`);
  return lines.join("\n");
}
