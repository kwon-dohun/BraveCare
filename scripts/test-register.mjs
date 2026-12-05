// 서버 코드(lib/db·app/actions)를 DB·Next 없이 테스트하기 위한 로더. node --import 로 불러온다.
// "@/" 별칭, 확장자 없는 import, server-only·next·react·supabase 대역을 붙인다. 가짜 DB는 globalThis.__fakeDb.
import { register } from "node:module";
import { randomUUID } from "node:crypto";

register("./test-loader.mjs", import.meta.url);

// ---- 메모리 가짜 supabase: 서버 코드가 쓰는 질의 메서드만. 지원하지 않는 메서드는 TypeError로 바로 드러난다.
class Query {
  constructor(db, table) { this.db = db; this.table = table; this.op = "select"; this.filters = []; this.opts = {}; }
  select(_cols, opts) { if (this.op !== "select") this.returning = true; else if (opts) this.opts = opts; return this; }
  insert(row) { this.op = "insert"; this.payload = row; return this; }
  update(patch) { this.op = "update"; this.payload = patch; return this; }
  delete() { this.op = "delete"; return this; }
  upsert(row) { this.op = "insert"; this.payload = row; return this; }
  eq(col, val) { return this.f((r) => this.get(r, col) === val); }
  neq(col, val) { return this.f((r) => this.get(r, col) !== val); }
  is(col, val) { return this.f((r) => (val === null ? this.get(r, col) == null : this.get(r, col) === val)); }
  not(col, _op, val) { return this.f((r) => (val === null ? this.get(r, col) != null : this.get(r, col) !== val)); }
  in(col, arr) { return this.f((r) => arr.includes(this.get(r, col))); }
  order() { return this; }
  limit() { return this; }
  single() { this.one = "single"; return this; }
  maybeSingle() { this.one = "maybe"; return this; }
  f(fn) { this.filters.push(fn); return this; }
  // "cases.admin_token" 처럼 점이 있으면 case_id로 이어진 케이스 행의 값을 본다(!inner 조인 흉내)
  get(r, col) {
    if (!col.includes(".")) return r[col];
    const [t, c] = col.split(".");
    return this.db.tables[t]?.find((x) => x.id === r.case_id)?.[c];
  }
  run() {
    const rows = (this.db.tables[this.table] ??= []);
    const hit = rows.filter((r) => this.filters.every((fn) => fn(r)));
    let data, count = null;
    if (this.op === "insert") {
      const list = (Array.isArray(this.payload) ? this.payload : [this.payload]).map((x) => ({ id: randomUUID(), ...x }));
      rows.push(...list);
      data = list;
    } else if (this.op === "update") {
      hit.forEach((r) => Object.assign(r, this.payload));
      data = hit;
    } else if (this.op === "delete") {
      this.db.tables[this.table] = rows.filter((r) => !hit.includes(r));
      data = hit;
    } else {
      data = hit;
      if (this.opts.count) count = hit.length;
      if (this.opts.head) data = null;
    }
    if (this.one) {
      const row = data?.[0] ?? null;
      if (!row && this.one === "single") return { data: null, error: { message: "no rows" }, count };
      data = row ? { ...row } : null;
    } else if (data) data = data.map((r) => ({ ...r }));
    if (!this.returning && this.op !== "select") data = null;
    return { data, error: null, count };
  }
  then(res, rej) { return Promise.resolve(this.run()).then(res, rej); }
}

const fake = {
  tables: {},
  reset(tables) { this.tables = structuredClone(tables); },
  from(table) { return new Query(this, table); },
};
globalThis.__fakeDb = fake;
