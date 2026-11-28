// 지원 제도 찾기 골든 질문. 정답은 사람이 정한다. 새 제도를 추가하면 질문 2~3개를 여기에 더한다.
// kind: specific(제도 id를 찾아야 함) / category(분야 목록으로 가야 함) / none(제도를 붙이면 안 됨)
export type Golden = { q: string; kind: "specific"; id: string } | { q: string; kind: "category"; area?: string } | { q: string; kind: "none" };

const s = (q: string, id: string): Golden => ({ q, kind: "specific", id });
const c = (q: string, area?: string): Golden => ({ q, kind: "category", area });
const n = (q: string): Golden => ({ q, kind: "none" });

export const GOLDEN: Golden[] = [
  // 정확한 이름
  s("노인장기요양 등급 신청 방법", "ltc_grade"), s("재난적의료비 지원 조건", "catastrophic_medical"), s("긴급복지 의료지원 받을 수 있어?", "emergency_medical"),
  s("중증질환 산정특례 신청", "special_calc"), s("암환자 의료비 지원 대상이 뭐야", "cancer_cost"), s("간호·간병통합서비스 병동이 뭐야", "nursing_integrated"),
  s("연말정산 장애인 공제 받을 수 있어?", "disabled_cert_tax"), s("서울 건강동행 신청", "seoul_escort"), s("노인맞춤돌봄 퇴원환자 단기집중서비스", "senior_short_care"),
  s("서울 돌봄SOS 알려줘", "seoul_sos"), s("경기 누구나 돌봄 신청", "gyeonggi_care"), s("광주다움 통합돌봄", "gwangju_care"), s("일상돌봄 서비스 대상", "daily_care"),
  s("가사·간병 방문지원 신청", "home_care_visit"), s("보건소 방문건강관리가 뭐야", "visit_health"), s("방문진료 받을 수 있어?", "home_visit_doctor"),
  s("장애인콜택시 이용 방법", "mobility_taxi"), s("상병수당 시범사업 신청", "sickness_benefit"), s("아이돌봄서비스 신청", "idolbom"), s("가족돌봄휴가 쓸 수 있어?", "family_care_leave"),
  // 용어 사전에도 있는 말: 제도도 같이 찾는다
  s("재난적의료비가 뭐야?", "catastrophic_medical"), s("산정특례가 뭐야?", "special_calc"), s("본인부담상한제가 뭐야?", "nhis_cap"), s("장기요양등급이 뭐야?", "ltc_grade"),
  // 줄임말·약칭·띄어쓰기
  s("장기요양 신청하고 싶어", "ltc_grade"), s("요양등급 받으려면", "ltc_grade"), s("콜택시 타려면?", "mobility_taxi"), s("상한제 환급", "nhis_cap"), s("재난의료비 신청", "catastrophic_medical"),
  s("건강동행이 뭐야?", "seoul_escort"), s("실손보험 청구 어떻게 해?", "private_insurance"), s("돌봄휴가 쓸 수 있어?", "family_care_leave"), s("왕진 오는 의사 있어?", "home_visit_doctor"),
  s("후불제 의료비 알려줘", "chungbuk_medical_loan"), s("공동간병 입원", "chungbuk_joint_nursing"), s("일상회복서비스 신청", "seoul_recovery"), s("간병휴직 쓰고 싶어", "family_care_leave"),
  s("누구나돌봄이 뭐야", "gyeonggi_care"), s("상병 수당 받으려면", "sickness_benefit"), s("장기 요양 등급 신청", "ltc_grade"), s("돌봄 에스오에스 알려줘", "seoul_sos"), s("서울돌봄sos 신청", "seoul_sos"),
  // 오타·소리 나는 대로
  s("제난적의료비 조건이 뭐야", "catastrophic_medical"), s("산정특래 신청", "special_calc"), s("상병수땅 받을수있어", "sickness_benefit"), s("본인부담상한재 환급", "nhis_cap"),
  s("가족돌봄휴갸 쓸수있어", "family_care_leave"), s("일상회복써비스 신청", "seoul_recovery"), s("휠체어 대어", "assistive_rental"),
  // 일상어
  s("휠체어 빌려주는 데 있어?", "assistive_rental"), s("보행기 빌릴 수 있어?", "assistive_rental"), s("병원비 너무 많이 나왔어요", "catastrophic_medical"), s("병원비 폭탄 맞았어", "catastrophic_medical"),
  s("갑자기 병원비 낼 돈이 없어요", "emergency_medical"), s("아파서 일을 못 해요 생계비", "sickness_benefit"), s("회사 쉬고 간병하고 싶어", "family_care_leave"),
  s("의사가 집으로 와서 진료해줘?", "home_visit_doctor"), s("집에서 진료 받을 수 있어?", "home_visit_doctor"), s("암 치료비 지원 있어?", "cancer_cost"), s("요양보호사 신청하고 싶어", "ltc_grade"),
  s("아이 맡길 곳이 없어요", "idolbom"), s("간병인 없이 입원할 수 있어?", "nursing_integrated"), s("보호자 없이 입원 가능해?", "nursing_integrated"), s("휠체어 탄 채로 택시 타고 싶어", "mobility_taxi"),
  // 지역 제도 (지역 이름이 들어간 말만 특정 제도)
  s("서울 통합돌봄 신청", "seoul_sos"), s("부산 통합돌봄", "busan_care"), s("대전 통합돌봄", "daejeon_care"), s("강진 병원동행 신청", "gangjin_escort"), s("전주 병원 동행", "jeonju_escort"),
  s("서울 병원 동행", "seoul_escort"), s("부산 서구 병원 동행서비스", "busan_seogu_escort"), s("제주 간병 지원", "jeju_nursing"), s("충북 의료비 후불제", "chungbuk_medical_loan"),
  s("충남 입원생활비", "chungnam_sick_pay"), s("서울 입원 생활비", "seoul_paid_sick"), s("장애인 공제", "disabled_cert_tax"),
  // 분야만 묻는 질문 → 목록
  c("의료비 지원 있어?", "medical_cost"), c("병원비 도움 받을 수 있어?", "medical_cost"), c("병원비 지원해주는 제도", "medical_cost"), c("간병 지원 있어?", "care_visit"), c("간병 도움 받고 싶어요", "care_visit"),
  c("집에서 돌봐주는 서비스 뭐 있어?"), c("통합돌봄 신청은 어디서 해?", "integrated"), c("병원 동행 서비스", "escort"), c("병원 동행 지원해주는 곳 있어?", "escort"), c("보조기기 지원은?", "device"),
  c("생활비 지원 있어?", "income"), c("입원하면 생활비 주는 데 있어?", "income"), c("교통 지원 있어?", "escort"), c("받을 수 있는 혜택 알려줘"), c("연말정산 혜택 있어?", "tax_insurance"),
  c("휴가 쓸 수 있는 제도 있어?", "income"), c("입원생활비 지원", "income"), c("장애인 지원 있어?"),
  // 따로 떼어 둔 새 질문(처음 설계 뒤에 사람이 던져 본 것): 회귀용
  s("병원비가 너무 많이 나와서 힘들어요", "catastrophic_medical"), s("휠체어 어디서 빌려요", "assistive_rental"), s("집으로 의사 선생님이 오시나요", "home_visit_doctor"),
  s("가족 간병 때문에 휴가 내고 싶어", "family_care_leave"), s("아이를 맡길 데가 없어요 아빠가 입원했어요", "idolbom"), s("경기도 돌봄 서비스", "gyeonggi_care"),
  c("수술하고 일을 못 쉬는데 돈 나오는 거 있어?", "income"), c("누가 병원까지 같이 가 줄 수 있나요", "escort"), c("퇴원 후 식사 배달", "care_visit"), c("연말정산 때 공제", "tax_insurance"),
  c("서울 돌봄", "integrated"), c("광주 돌봄", "integrated"), c("광주 통합돌봄", "integrated"), n("방문간호가 뭐야"), c("암환자지원 뭐 있어"), s("제주 통합돌봄", "jeju_care"),
  n("휠체어 구매하고 싶어"), n("휠체어 수리는 어디서 해요"), n("휠체어 사용법 알려줘"), n("휠체어 무게가 얼마야"), n("보행기 사는 법"), n("재난 문자 어떻게 설정해"),
  n("반찬 뭐 먹지"), n("도와줘 샤워 어떻게 해"), n("택시 타도 돼?"), n("보험 서류 뭐가 필요해?"),
  // 제도와 무관하거나 용어 사전 질문 → 아무것도 붙이지 않는다
  n("오늘 뭐부터 하면 돼?"), n("샤워는 언제부터 돼?"), n("이 약 언제 먹어?"), n("다음 병원 일정은 언제야?"), n("실손24가 뭐야?"), n("열이 나면 어떻게 해?"), n("식사는 뭘 먹어야 해?"),
  n("상처 소독은 어떻게 해?"), n("진단서에 적힌 질병명과 코드가 뭐야?"), n("재활 치료는 언제부터 해요"), n("보호자가 너무 힘들어요"), n("퇴원 후 집에서 낙상 예방은 어떻게 해요"),
  n("병원에 연락해야 하는 증상이 뭐야?"), n("영수증에 비급여 금액이 얼마야?"), n("오늘 날씨 어때?"), n("외래가 뭐야?"), n("회진이 뭐야?"), n("복약지도가 뭐야?"), n("본인부담금이 뭐야?"),
  n("처방전은 어디서 받아?"), n("통합돌봄이 뭐야?"), n("실손 24는 어떻게 써?"),
];
