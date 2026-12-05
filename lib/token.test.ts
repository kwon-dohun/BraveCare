import test from "node:test";
import assert from "node:assert/strict";
import { isMemberToken, isAdminToken, isLegacyMemberUrl } from "./token.ts";

const UUID = "123e4567-e89b-42d3-a456-426614174000";
const HEX = "0123456789abcdef0123456789abcdef";

test("토큰 모양: 구성원 ID(UUID)는 어느 열쇠로도 통하지 않는다", () => {
  assert.equal(isMemberToken(UUID), false);
  assert.equal(isAdminToken(UUID), false);
  assert.equal(isLegacyMemberUrl(UUID), true);
});

test("토큰 모양: 관리자 열쇠와 구성원 열쇠는 서로 겹치지 않는다", () => {
  assert.equal(isAdminToken(HEX), true);
  assert.equal(isMemberToken(HEX), false);
  assert.equal(isMemberToken(`m${HEX}`), true);
  assert.equal(isAdminToken(`m${HEX}`), false);
  assert.equal(isMemberToken(`m${HEX}x`), false);
  assert.equal(isLegacyMemberUrl(`m${HEX}`), false);
});
