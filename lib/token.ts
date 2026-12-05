// 주소 속 열쇠의 모양. 서로 겹치면 안 된다(관리자 32자리 / 구성원 "m"+32자리). 구성원 ID(UUID)는 열쇠가 아니다.
export const isMemberToken = (t: string) => /^m[0-9a-f]{32}$/.test(t);
export const isAdminToken = (t: string) => /^[0-9a-f]{32}$/.test(t);
// 예전에 구성원 ID(UUID)를 주소로 쓰던 시절의 모양. 안내 화면으로 보내는 데만 쓴다
export const isLegacyMemberUrl = (t: string) => /^[0-9a-f-]{36}$/.test(t);
