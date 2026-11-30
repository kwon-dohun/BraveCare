// 질문에서 지원 제도를 찾는 검색기. AI를 부르지 않고 코드만으로 돌며(질문 한 건 수십 ms 이하) 결과는 항상 같다.
// 사람이 적은 말(benefit-aliases.ts)만 근거로 삼는다: 이름을 자동으로 쪼갠 조각은 쓰지 않는다.
// 단계(앞 단계에서 찾으면 뒤 단계는 보지 않는다): 1 exact 별칭 → 2 phrase(일상어) → 3 자모 오타 → 분야 질문 → 해당 없음.
// 확신이 없으면 엉뚱한 제도를 붙이지 않고 분야 목록으로 물러난다.
import { BENEFITS, type Benefit } from "./benefits.ts";
import { ALIASES, AREAS, VAGUE } from "./benefit-aliases.ts";

// 검색용으로 글자·숫자만 남기고 소문자로 통일(띄어쓰기·기호·대소문자 무시)
export const compact = (s: string) => s.toLowerCase().replace(/[^0-9a-z가-힣]/g, "");

// 한글을 자모로 쪼갠다. 초성 0x1100.., 중성 0x1161.., 종성 0x11A8..
const jamo = (s: string): string[] =>
  Array.from(s).flatMap((ch) => {
    const c = ch.charCodeAt(0) - 0xac00;
    if (c < 0 || c > 11171) return [ch];
    const jong = c % 28;
    return [String.fromCharCode(0x1100 + Math.floor(c / 588)), String.fromCharCode(0x1161 + Math.floor((c % 588) / 28)), ...(jong ? [String.fromCharCode(0x11a7 + jong)] : [])];
  });

// 소리가 비슷해 어르신이 자주 바꿔 쓰는 자모는 바꿈 비용을 낮춘다(ㅐ/ㅔ, 받침 ㅅ/ㄷ/ㅈ…, 된소리·거센소리)
const near = new Map<string, number>();
for (const [cost, groups] of [
  [0.35, [[0x1162, 0x1166], [0x1164, 0x1168], [0x116a, 0x116c, 0x116f], [0x1174, 0x1175], [0x11a8, 0x11a9, 0x11bf], [0x11ae, 0x11ba, 0x11bb, 0x11bd, 0x11be, 0x11c0, 0x11c2], [0x11b8, 0x11c1]]],
  [0.5, [[0x1100, 0x1101, 0x110f], [0x1103, 0x1104, 0x1110], [0x1107, 0x1108, 0x1111], [0x1109, 0x110a], [0x110c, 0x110d, 0x110e]]],
] as [number, number[][]][])
  for (const g of groups) for (const a of g) for (const b of g) if (a !== b) near.set(String.fromCharCode(a) + String.fromCharCode(b), cost);
const isJong = (c: string) => c >= "ᆨ" && c <= "ᇂ";
const subCost = (a: string, b: string) => (a === b ? 0 : near.get(a + b) ?? 1);
const gapCost = (c: string) => (isJong(c) ? 0.6 : 1); // 받침이 빠지거나 더 붙는 건 흔한 실수

// 가중 편집 거리(max를 넘으면 일찍 멈춘다)
function within(a: string[], b: string[], max: number): boolean {
  let prev = [0];
  for (let j = 1; j <= b.length; j++) prev[j] = prev[j - 1] + gapCost(b[j - 1]);
  for (let i = 1; i <= a.length; i++) {
    const cur = [prev[0] + gapCost(a[i - 1])];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + gapCost(a[i - 1]), cur[j - 1] + gapCost(b[j - 1]), prev[j - 1] + subCost(a[i - 1], b[j - 1]));
    if (Math.min(...cur) > max) return false;
    prev = cur;
  }
  return prev[b.length] <= max;
}

// 4글자 이상 exact 별칭만 오타를 본다: 자모 거리 1(6글자 이상은 1.5) 이내이거나, 5글자 이상에서 글자 하나가 빠지거나 다르면
function fuzzyHas(qn: string, have: Set<string>, memo: Map<string, string[]>, alias: string, aliasJamo: string[]): boolean {
  // 빠른 거름: 별칭 글자 중 질문에 그대로 있는 것이 너무 적으면 오타일 수 없다(대부분의 별칭이 여기서 걸러진다)
  if (Array.from(alias).filter((ch) => have.has(ch)).length < alias.length - (alias.length >= 6 ? 2 : 1)) return false;
  const tol = alias.length >= 6 ? 1.5 : 1;
  for (let len = alias.length - 1; len <= alias.length + 1; len++)
    for (let i = 0; i + len <= qn.length; i++) {
      const piece = qn.slice(i, i + len);
      let pj = memo.get(piece);
      if (!pj) memo.set(piece, (pj = jamo(piece)));
      // 글자가 하나 빠진 것("재난의료비")은 허용하지만 글자 하나를 다른 글자로 바꾼 것은 오타로 보지 않는다(지역 이름이 한 글자 다른 제도끼리 섞이지 않게)
      const dropped = alias.length >= 5 && len === alias.length - 1 && Array.from(alias).some((_, k) => k >= 2 && k <= alias.length - 2 && alias.slice(0, k) + alias.slice(k + 1) === piece); // 맨 앞·둘째·맨 뒤 글자가 빠진 것은 제외(둘째 글자: "서울통합돌봄"에서 "울"이 빠진 "서통합돌봄"은 "인천에서 통합돌봄"의 끝과 같아진다. "제주통합돌봄"에서 "제"가 빠지면 "광주통합돌봄"의 끝과 같아진다)
      if (within(pj, aliasJamo, tol) || dropped) return true;
    }
  return false;
}

const SUPPORT_INTENT = /지원|혜택|보조|감면|면제|받을수|도움|제도|서비스|신청|대여|빌려|돌봐|수당|환급|휴가|주는|해주|공제|나오는|배달|도와줄|줄수/;

export interface SearchResult {
  kind: "specific" | "category" | "none";
  ids: string[]; // specific: 찾은 제도(최대 2). category: 분야에 속한 제도(최대 25), 분야를 못 정했으면 빈 배열
  areas: string[];
  note?: string; // 어느 제도인지 정할 수 없을 때 씩씩이가 먼저 되물을 말
}

const byId = new Map(BENEFITS.map((b) => [b.id, b]));
// phrase는 낱말 사이에 조사·어미(최대 4글자)가 끼어도 맞도록 정규식으로 만든다
const phraseRe = (p: string) => new RegExp(p.split(/\s+/).map((w) => compact(w).replace(/[^0-9a-z가-힣]/g, "")).join("[가-힣]{0,4}"));
const entries = Object.entries(ALIASES).map(([id, a]) => ({ id, ...a, exactJ: a.exact.map((x) => [x, jamo(x)] as const), phraseRe: (a.phrase ?? []).map(phraseRe) }));

// verdicts: 이 집 조건 판정(high·check·no). 후보가 많을 때 "해당 어려움"을 뒤로 보내 이 집 지역 제도를 먼저 쓴다
export function searchBenefits(q: string, verdicts: Record<string, string> = {}): SearchResult {
  const qn = compact(q);
  if (!qn) return { kind: "none", ids: [], areas: [] };
  const rank = (ids: string[]) => [...ids].sort((a, b) => Number(verdicts[a] === "no") - Number(verdicts[b] === "no"));
  const live = entries.filter((e) => !(e.not ?? []).some((n) => qn.includes(compact(n))));

  const exact = live.filter((e) => e.exact.some((x) => qn.includes(x))).map((e) => e.id);
  const phrase = live.filter((e) => !exact.includes(e.id) && e.phraseRe.some((r) => r.test(qn))).map((e) => e.id);
  let hits = [...exact, ...phrase];
  // 정확히 맞는 것이 없을 때만 오타를 본다(대부분의 질문은 여기까지 오지 않는다)
  const have = new Set(qn), memo = new Map<string, string[]>();
  if (!hits.length) hits = live.filter((e) => e.exactJ.some(([x, j]) => x.length >= 4 && fuzzyHas(qn, have, memo, x, j))).map((e) => e.id);
  if (hits.length) return { kind: "specific", ids: rank(hits).slice(0, 2), areas: [] };

  const vague = VAGUE.filter((v) => qn.includes(v.phrase));
  if (vague.length) {
    const areas = [...new Set(vague.flatMap((v) => v.areas))];
    return { kind: "category", ids: rank(entries.filter((e) => e.areas.some((x) => areas.includes(x))).map((e) => e.id)).slice(0, 25), areas, note: vague.map((v) => v.note).filter(Boolean).join(" ") || undefined };
  }
  const areas = AREAS.filter((a) => a.triggers.some((t) => qn.includes(t))).map((a) => a.id);
  if (SUPPORT_INTENT.test(qn)) {
    const ids = areas.length ? entries.filter((e) => e.areas.some((x) => areas.includes(x))).map((e) => e.id) : [];
    return { kind: "category", ids: rank(ids).slice(0, 25), areas };
  }
  return { kind: "none", ids: [], areas };
}

export const benefitsOf = (ids: string[]): Benefit[] => ids.map((id) => byId.get(id)).filter((b): b is Benefit => !!b);
export const areaLabel = (id: string) => AREAS.find((a) => a.id === id)?.label ?? id;
