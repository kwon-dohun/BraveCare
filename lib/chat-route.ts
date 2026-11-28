// 질문을 어느 모델이 답할지 정한다. AI를 부르지 않고 코드만으로 정하며, 애매하면 강한 모델이다.
// 기준은 "쉬운가"가 아니라 "자료가 질문에 직접 답을 담고 있어서 옮기기만 하면 되는가"다.
//  가벼운 모델: 지원 제도 정보·분야 목록이 붙은 질문, 용어 사전 낱말 질문, 내 서류(약·영수증·안내문)·일정을 묻는 질문
//  강한 모델: 그 밖의 모든 질문(일반 건강 지식, 기관 안내, 보호자 마음), 응급·위기, 판단을 구하는 질문, 앞 대화가 길게 이어진 질문
import { isCrisis, isEmergency } from "./chat.ts";
import { GLOSSARY } from "./glossary.ts";

const compact = (s: string) => s.replace(/\s+/g, "").toLowerCase();
// "괜찮아?", "끊어도 돼?", "더 먹어도 돼?"처럼 이 환자에 대한 판단을 구하는 말은 경계 판단이 중요해서 강한 모델로
const JUDGING = /괜찮|위험|안전|끊어|끊을|먹어도|늘려|줄여|더 먹|두 알|한꺼번에|안 가도|가도 돼|해도 돼|해도 되|돼요\?|돼\?|될까|왜 이|무슨 병|암일|병일/;
// 기억에 기대는 일반 지식 질문(원인·증상·효능·식단)은 자료가 있어도 강한 모델로
const GENERAL = /부작용|효능|효과|원인|왜|증상|좋은 음식|식단|예방|운동|재활|치료법/;
const OWN_DATA = /약봉투|처방전|처방|오늘 먹을|이 약|언제 먹|몇 개|복용|식전|식후|서류|영수증|세부내역|진단서|확인서|퇴원 안내|안내문|외래|일정|예약|할 일|질병코드|질병 코드/;

export interface RouteInput { q: string; historyLen: number; benefitAttached: boolean }
export interface Route { route: "light" | "strong"; reason: string }

export function routeChatModel({ q, historyLen, benefitAttached }: RouteInput): Route {
  if (isEmergency(q) || isCrisis(q)) return { route: "strong", reason: "응급·위기" };
  if (JUDGING.test(q)) return { route: "strong", reason: "판단 요청" };
  if (GENERAL.test(q)) return { route: "strong", reason: "일반 지식" };
  if (historyLen >= 3) return { route: "strong", reason: "긴 대화" };
  const cq = compact(q);
  if (benefitAttached) return { route: "light", reason: "지원 제도 자료" };
  if (GLOSSARY.some((t) => cq.includes(compact(t.word)))) return { route: "light", reason: "용어 사전" };
  if (OWN_DATA.test(q)) return { route: "light", reason: "내 서류·일정" };
  return { route: "strong", reason: "자료로 직접 답하는 질문이 아님" };
}
