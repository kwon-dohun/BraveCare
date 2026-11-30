// 지원 제도를 질문에서 찾기 위한 "사람이 적은 말" 목록. 제도 데이터(benefits)와 분리해 이 파일만 고치면 된다.
// 규칙(어기면 lib/benefit-search.test.ts가 실패한다):
//  - exact: 그 제도만 가리키는 이름·줄임말·약칭. 띄어쓰기·대소문자는 무시한다. 다른 제도의 exact와 같거나 서로 포함되면 안 된다.
//  - phrase: 일상어 표현. 띄어쓰기로 낱말 몇 개를 나눠 적으면 그 사이에 조사·어미(최대 4글자)가 끼어도 찾는다("병원비 너무 많이 나" -> "병원비가 너무 많이 나와서"). 뒤 낱말은 어간만("빌") 적어도 된다. 대상+행동을 함께 적어야 하고 한 낱말만 적으면 오탐이 난다.
//  - not: 이 말이 질문에 있으면 이 제도로 보지 않는다(검증된 충돌의 국소 방어에만 쓴다).
//  - areas: 분야 태그(AREAS의 id). 분야만 묻는 질문에서 이 제도를 목록에 넣는 기준이다.
//  - 지역 제도는 지역 이름이 들어간 말만 exact로 둔다("병원동행서비스"만 적으면 모든 지역 제도가 겹친다).
// 새 제도를 추가하면 여기에도 반드시 한 줄을 추가하고 골든 질문(search-golden.ts)에 질문 2~3개를 넣는다.

export interface AliasEntry { exact: string[]; phrase?: string[]; not?: string[]; areas: string[] }

// 분야 사전: 여러 제도에 걸친 넓은 말. 이 말이 나오면 특정 제도가 아니라 분야 질문으로 보고 그 분야의 제도 목록을 보여 준다.
// 이 말들은 어떤 제도의 exact에도 쓰지 않는다(검사기가 막는다).
export const AREAS: { id: string; label: string; triggers: string[] }[] = [
  { id: "medical_cost", label: "병원비·의료비", triggers: ["의료비", "병원비", "치료비", "진료비", "수술비", "입원비", "의료지원"] },
  { id: "care_visit", label: "간병·방문 돌봄", triggers: ["간병", "돌봄", "요양", "가사", "방문", "도우미", "요양보호사", "방문요양", "배달", "도시락", "반찬"] },
  { id: "escort", label: "병원 동행·이동", triggers: ["병원동행", "동행서비스", "병원동행서비스", "동행", "병원이동", "이동지원", "교통", "같이가", "함께가", "택시"] },
  { id: "device", label: "보조기기·대여", triggers: ["보조기기", "휠체어", "보행기", "대여", "지팡이", "빌려"] },
  { id: "income", label: "휴가·생활비·소득", triggers: ["생활비", "입원생활비", "휴가", "휴직", "수당", "소득", "생계비", "돈나오"] },
  { id: "tax_insurance", label: "세금·보험·환급", triggers: ["연말정산", "공제", "환급", "세금", "보험"] },
  { id: "integrated", label: "지역 통합돌봄", triggers: ["통합돌봄", "지역돌봄", "지역사회돌봄"] },
];

export const ALIASES: Record<string, AliasEntry> = {
  seoul_recovery: { exact: ["서울퇴원후일상회복서비스", "일상회복서비스", "일상회복매니저", "퇴원후일상회복", "서울일상회복"], phrase: ["퇴원하고 집에서 도와주는"], areas: ["care_visit"] },
  ltc_grade: { exact: ["노인장기요양", "장기요양", "장기요양등급", "요양등급", "장기요양보험", "요양보험"], phrase: ["요양등급 받", "요양보호사 신청", "주야간보호", "복지용구"], areas: ["care_visit"] },
  integrated_care: { exact: ["퇴원환자연계", "퇴원환자통합돌봄", "퇴원연계통합돌봄", "퇴원환자연계서비스"], areas: ["integrated", "care_visit"] },
  nhis_cap: { exact: ["본인부담상한제", "상한제환급", "본인부담금환급", "본인부담상한액"], phrase: ["낸 병원비 돌려받", "건강보험 환급", "건강보험 돌려", "공단 환급 안내문"], areas: ["medical_cost", "tax_insurance"] },
  private_insurance: { exact: ["민간보험청구", "실손보험", "실손보험청구", "실손청구", "보험금청구", "진단비청구", "실손의료보험"], phrase: ["보험사 청구", "보험금 받", "보험사 돈 달라"], not: ["실손24"], areas: ["tax_insurance", "medical_cost"] },
  family_care_leave: { exact: ["가족돌봄휴가", "가족돌봄휴직", "가족돌봄휴가휴직", "돌봄휴가", "돌봄휴직", "간병휴직", "간병휴가"], phrase: ["회사 쉬고 간병", "휴가 내고 돌봐", "간병 휴가", "간병 휴직", "가족 아픈 쉴"], areas: ["income"] },
  idolbom: { exact: ["아이돌봄서비스", "아이돌봄", "아이돌보미", "돌보미서비스"], phrase: ["아이 맡길", "아이 봐줄", "자녀 돌봄", "초등학생 봐줄", "어린이집 맡길"], areas: ["care_visit"] },
  sickness_benefit: { exact: ["상병수당", "상병수당시범사업"], phrase: ["아파서 일을 못", "일 못 하면 생계비", "아파서 쉬는 동안"], areas: ["income"] },
  seoul_paid_sick: { exact: ["서울형입원생활비", "서울입원생활비", "서울시입원생활비"], phrase: ["서울 입원하면 생활비"], areas: ["income"] },
  catastrophic_medical: { exact: ["재난적의료비", "재난적의료비지원", "재난의료비"], phrase: ["병원비 너무 많이 나", "큰 병원비 지원", "병원비 폭탄", "병원비 감당"], areas: ["medical_cost"] },
  emergency_medical: { exact: ["긴급복지", "긴급복지의료지원", "긴급의료지원", "긴급복지지원"], phrase: ["갑자기 병원비", "병원비 낼 돈이 없"], areas: ["medical_cost"] },
  special_calc: { exact: ["산정특례", "중증질환산정특례", "중증산정특례", "암산정특례", "희귀난치산정특례"], phrase: ["중증 등록", "본인부담 줄여 등록"], areas: ["medical_cost"] },
  cancer_cost: { exact: ["암환자의료비", "암환자의료비지원", "암의료비"], phrase: ["암 치료비 지원", "암 환자 병원비", "암 환자 보건소 치료비"], areas: ["medical_cost"] },
  nursing_integrated: { exact: ["간호간병통합서비스", "간호간병통합병동", "간병통합서비스", "간호통합병동", "간호간병통합"], phrase: ["간병인 없이 입원", "보호자 없이 입원", "간호사 봐주 병실", "간호사 돌봐주 병실", "간병까지 해주 병동"], areas: ["care_visit"] },
  disabled_cert_tax: { exact: ["연말정산장애인공제", "장애인증명서", "장애인공제", "중증환자공제", "장애인추가공제"], phrase: ["소득세 줄여 증명서"], areas: ["tax_insurance"] },
  seoul_escort: { exact: ["서울건강동행", "건강동행", "서울병원안심동행", "서울병원동행"], phrase: ["서울 병원 같이 가", "서울 병원 모시고", "서울 병원 데려가"], areas: ["escort", "care_visit"] },
  senior_short_care: { exact: ["노인맞춤돌봄", "퇴원환자단기집중서비스", "노인맞춤돌봄단기집중", "단기집중서비스"], phrase: ["퇴원한 어르신 한 달 돌봄", "퇴원한 어르신 한 달", "퇴원 어르신 한 달", "한 달 집중 봐주"], areas: ["care_visit"] },
  seoul_sos: { exact: ["돌봄sos", "서울돌봄sos", "서울형통합돌봄", "서울통합돌봄", "에스오에스돌봄", "돌봄에스오에스"], phrase: ["서울 갑자기 돌봄 필요"], areas: ["integrated", "care_visit"] },
  gyeonggi_care: { exact: ["경기누구나돌봄", "누구나돌봄", "경기돌봄", "경기통합돌봄", "경기도돌봄", "경기도누구나돌봄", "경기도통합돌봄"], phrase: ["경기도 나이 상관없이 돌봄"], areas: ["integrated", "care_visit"] },
  gwangju_care: { exact: ["광주다움통합돌봄", "광주다움", "광주광역시통합돌봄", "광주광역시돌봄"], areas: ["integrated", "care_visit"] },
  daily_care: { exact: ["일상돌봄서비스", "일상돌봄", "청중장년돌봄"], phrase: ["젊은 사람 돌봄", "65세 미만 돌봄"], areas: ["care_visit"] },
  home_care_visit: { exact: ["가사간병방문지원", "가사간병", "가사간병서비스", "가사간병지원"], phrase: ["중증질환자 요양보호사", "저소득 간병 방문"], areas: ["care_visit"] },
  visit_health: { exact: ["방문건강관리", "보건소방문건강관리", "보건소방문"], phrase: ["보건소 간호사가 집에", "보건소 혈압 재러 집"], areas: ["care_visit"] },
  home_visit_doctor: { exact: ["방문진료", "일차의료방문진료", "왕진", "재택진료", "방문진료시범사업"], phrase: ["의사가 집으로 와", "집으로 의사", "의사 선생님이 집", "집에서 진료", "동네 의원 오신", "의사 와주면"], areas: ["care_visit"] },
  assistive_rental: { exact: ["휠체어대여", "보행기대여", "보조기기대여", "공유누리", "휠체어보행기대여"], phrase: ["휠체어 빌", "보행기 빌", "지팡이 빌", "워커 빌", "휠체어 무료", "보행기 무료", "보행보조기", "휠체어 잠깐 쓰", "잠깐 쓸 휠체어", "목발 워커 필요"], areas: ["device"] },
  mobility_taxi: { exact: ["장애인콜택시", "콜택시", "장애인택시", "휠체어택시", "교통약자콜택시"], phrase: ["휠체어 탄 채로 택시", "콜택시 타", "휠체어 탄 채로 타는 차", "휠체어 싣고 가는 차", "택시 휠체어 안 들어"], areas: ["escort"] },
  gyeongnam_care: { exact: ["경남형통합돌봄", "경남통합돌봄", "경남돌봄", "경상남도돌봄", "경상남도통합돌봄"], phrase: ["경남 방문목욕", "경상남도 방문목욕"], areas: ["integrated", "care_visit"] },
  chungbuk_joint_nursing: { exact: ["충북공동간병", "공동간병", "청주의료원간병", "충주의료원간병", "공동간병실"], phrase: ["간병 같이 해주 병실"], areas: ["care_visit", "medical_cost"] },
  gangjin_escort: { exact: ["강진군병원동행", "강진병원동행", "강진군동행서비스", "강진동행"], phrase: ["강진 양로원 병원"], areas: ["escort"] },
  hwacheon_escort: { exact: ["화천군병원동행", "화천병원동행", "화천군동행", "화천동행", "화천군어르신병원동행서비스", "화천어르신병원동행"], phrase: ["화천 자활센터 병원"], areas: ["escort"] },
  buyeo_escort: { exact: ["부여군병원동행", "부여병원동행", "부여군동행", "부여동행", "부여군홀몸어르신병원동행서비스", "부여홀몸어르신병원동행"], phrase: ["부여 홀몸 어르신 병원"], areas: ["escort"] },
  busan_seogu_escort: { exact: ["부산서구병원동행", "부산서구동행", "부산서구동행서비스"], phrase: ["부산 서구 병원 같이"], areas: ["escort"] },
  gangwon_escort: { exact: ["강원병원동행", "강원어르신병원동행", "강원동행", "강원도병원동행"], phrase: ["강원 어르신 병원 같이"], areas: ["escort"] },
  busan_care: { exact: ["부산형통합돌봄", "부산통합돌봄", "퇴원환자안심돌봄", "부산병원안심동행", "부산안심돌봄", "부산돌봄"], phrase: ["부산 퇴원 환자 240시간"], areas: ["integrated", "care_visit", "escort"] },
  daejeon_care: { exact: ["대전형지역사회통합돌봄", "대전통합돌봄", "대전돌봄", "대전지역사회통합돌봄"], phrase: ["대전 방문목욕", "대전 영양급식"], areas: ["integrated", "care_visit"] },
  jeju_care: { exact: ["제주가치통합돌봄", "제주가치돌봄", "제주통합돌봄", "제주가치", "제주도돌봄", "제주도통합돌봄"], areas: ["integrated", "care_visit"] },
  hamyang_care: { exact: ["함양군통합돌봄", "함양통합돌봄", "함양돌봄"], areas: ["integrated", "care_visit"] },
  chuncheon_care: { exact: ["춘천형노인통합돌봄", "춘천노인통합돌봄", "춘천통합돌봄", "춘천돌봄"], areas: ["integrated", "care_visit"] },
  yesan_discharge_care: { exact: ["예산군진료이송", "예산군의료취약계층", "예산진료이송", "예산돌봄", "예산군돌봄"], areas: ["care_visit", "escort"] },
  jeonju_escort: { exact: ["전주시병원동행", "전주병원동행", "전주시동행", "전주동행", "전주시어르신병원동행서비스", "전주어르신병원동행"], phrase: ["전주 자활센터 병원"], areas: ["escort"] },
  damyang_escort: { exact: ["담양군병원동행", "담양병원동행", "담양동행", "담양군동행", "담양군거동불편어르신병원동행서비스", "담양거동불편어르신병원동행"], phrase: ["담양 자활센터 병원", "담양 거동 불편 병원"], areas: ["escort"] },
  changnyeong_ward: { exact: ["창녕365안심병동", "365안심병동", "창녕안심병동", "창녕간병"], areas: ["care_visit", "medical_cost"] },
  namwon_care: { exact: ["남원시무료간병", "남원무료간병", "남원간병", "온종일서비스", "남원간병서비스"], areas: ["care_visit", "medical_cost"] },
  jeju_nursing: { exact: ["제주저소득층간병", "제주간병인부임", "제주간병", "간병인부임지원", "제주간병지원"], areas: ["care_visit", "medical_cost"] },
  chungnam_sick_pay: { exact: ["충남입원생활비", "충남입원생활비지원", "충남생활비"], areas: ["income"] },
  andong_visit_care: { exact: ["안동시틈새방문요양", "안동틈새방문요양", "틈새방문요양", "안동방문요양", "안동돌봄"], areas: ["care_visit"] },
  chungbuk_medical_loan: { exact: ["충북의료비후불제", "의료비후불제", "의료비융자", "충북후불제", "후불제의료비", "의료비후불"], areas: ["medical_cost"] },
};

// 지역 이름은 있는데 어느 제도인지 정할 수 없는 말: 제도 하나로 확정하지 않고 분야 목록으로 보내며, note가 있으면 씩씩이가 먼저 되묻는다.
// 어떤 제도의 exact와 같으면 안 된다(검사기가 막는다).
export const VAGUE: { phrase: string; areas: string[]; note?: string }[] = [
  { phrase: "서울돌봄", areas: ["integrated", "care_visit", "escort"], note: "서울에는 돌봄SOS, 퇴원 후 일상회복서비스, 건강동행이 있어요. 어떤 도움이 필요한지(집으로 오는 돌봄, 병원 동행 등) 먼저 되물어 주세요." },
  { phrase: "광주돌봄", areas: ["integrated", "care_visit"], note: "광주광역시인지 경기도 광주시인지 먼저 되물어 주세요." },
  { phrase: "광주통합돌봄", areas: ["integrated", "care_visit"], note: "광주광역시인지 경기도 광주시인지 먼저 되물어 주세요." },
];

// 검사기가 보고하는 "별칭이 용어 사전 낱말의 일부인 경우" 중 의도한 것(뜻이 같은 말의 줄임). 새로 생기면 이유를 적어 여기에 올린다
export const APPROVED_GLOSSARY_OVERLAPS: { alias: string; term: string; why: string }[] = [
  { alias: "장기요양", term: "장기요양등급", why: "장기요양등급을 물으면 장기요양 제도 안내도 함께 필요" },
  { alias: "요양등급", term: "장기요양등급", why: "같은 말의 줄임" },
];
