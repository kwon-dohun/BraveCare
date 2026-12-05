// 권한 회귀 테스트: 열쇠(토큰)로 누가 되는지, 남의 케이스 데이터를 건드릴 수 있는지.
// scripts/test-register.mjs가 가짜 DB를 붙여 준다(npm test가 --import로 불러온다).
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const fake = (globalThis as any).__fakeDb as { tables: Record<string, any[]>; reset(t: Record<string, any[]>): void };
const { actorFromMemberToken, actorFromAdminToken, resolve } = await import("./db.ts");
const tasks = await import("../app/actions/tasks.ts");
const fam = await import("../app/actions/family.ts");
const cs = await import("../app/actions/case.ts");

const HEX = (c: string) => c.repeat(32);
const ID = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const A = { token: HEX("a"), admin: ID(1), member: ID(2), memberToken: "m" + HEX("1"), task: ID(5), case: ID(8) };
const B = { token: HEX("b"), admin: ID(3), member: ID(4), memberToken: "m" + HEX("2"), task: ID(6), case: ID(9) };
const authA = { k: "m", v: A.memberToken } as const; // A 케이스의 참여 가족
const adminA = { k: "c", v: A.token } as const;

beforeEach(() => {
  fake.reset({
    cases: [{ id: A.case, admin_token: A.token }, { id: B.case, admin_token: B.token }],
    members: [
      { id: A.admin, case_id: A.case, name: "관리A", role: "admin", access_token: null },
      { id: A.member, case_id: A.case, name: "가족A", role: "member", access_token: A.memberToken },
      { id: B.admin, case_id: B.case, name: "관리B", role: "admin", access_token: null },
      { id: B.member, case_id: B.case, name: "가족B", role: "member", access_token: B.memberToken },
    ],
    tasks: [
      { id: A.task, case_id: A.case, title: "A의 일", kind: "custom", assignee_id: null, done: false, repeat: null, source: "manual", due_date: null },
      { id: B.task, case_id: B.case, title: "B의 일", kind: "custom", assignee_id: null, done: false, repeat: null, source: "manual", due_date: null },
    ],
    activity: [], events: [], benefit_status: [],
  });
});

test("열쇠: 구성원 접근 토큰으로만 들어온다. 구성원 ID(PK)는 열쇠가 아니다", async () => {
  assert.equal((await actorFromMemberToken(A.memberToken))?.memberId, A.member);
  assert.equal(await actorFromMemberToken(A.member), null); // 화면에 보이는 ID
  assert.equal(await actorFromMemberToken(A.admin), null);
  await assert.rejects(resolve({ k: "m", v: A.member }), /접근 권한/);
  assert.equal((await actorFromAdminToken(A.token))?.memberId, A.admin);
});

test("열쇠: 처음 만든 가족은 접근 토큰으로 못 들어온다(재발급이 유일한 폐기 수단)", async () => {
  fake.tables.members.find((m) => m.id === A.admin)!.access_token = "m" + HEX("9"); // 혹시 admin 행에 토큰이 생겨도
  assert.equal(await actorFromMemberToken("m" + HEX("9")), null);
});

test("남의 케이스: 다른 케이스의 할 일을 완료·수정할 수 없다", async () => {
  await assert.rejects(tasks.toggleTask(authA, B.task, true), /찾을 수 없/);
  await assert.rejects(tasks.assignTask(authA, B.task, A.member), /찾을 수 없/);
  await assert.rejects(tasks.updateTask(authA, B.task, { title: "x", dueDate: null, dueTime: null, repeat: null, assigneeId: null, memo: "" }), /찾을 수 없/);
  assert.equal(fake.tables.tasks.find((t) => t.id === B.task)!.done, false);
});

test("남의 케이스: 다른 케이스 가족에게 할 일을 맡길 수 없다", async () => {
  await assert.rejects(tasks.assignTask(authA, A.task, B.member), /가족을 찾을 수 없/);
  await assert.rejects(tasks.updateTask(authA, A.task, { title: "x", dueDate: null, dueTime: null, repeat: null, assigneeId: B.member, memo: "" }), /가족을 찾을 수 없/);
  assert.equal(fake.tables.tasks.find((t) => t.id === A.task)!.assignee_id, null);
});

test("자기 케이스: 할 일 완료는 되고 한 사람이 기록된다", async () => {
  await tasks.toggleTask(authA, A.task, true);
  const t = fake.tables.tasks.find((x) => x.id === A.task)!;
  assert.equal(t.done, true);
  assert.equal(t.done_by, "가족A");
});

test("가족 내보내기: 처음 만든 가족과 남의 케이스 가족은 못 내보낸다", async () => {
  await assert.rejects(fam.removeMember(authA, A.admin), /내보낼 수 없/);
  await assert.rejects(fam.removeMember(authA, B.member), /찾을 수 없/);
  assert.equal(fake.tables.members.length, 4);
});

test("주소 재발급: 처음 만든 가족만 하고, 이전 주소는 바로 멈춘다", async () => {
  await assert.rejects(fam.rotateAdminToken(authA), /처음 만든 가족만/);
  await assert.rejects(fam.rotateAdminToken(adminA), /NEXT_REDIRECT/);
  assert.equal(await actorFromAdminToken(A.token), null);
  assert.equal((await actorFromMemberToken(A.memberToken))?.memberId, A.member); // 다른 가족의 열쇠는 그대로
});

test("전체 삭제: 처음 만든 가족만 할 수 있다", async () => {
  await assert.rejects(cs.deleteCase(authA), /처음 만든 가족만/);
  assert.equal(fake.tables.cases.length, 2);
});
