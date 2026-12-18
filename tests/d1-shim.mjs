/**
 * 테스트용 D1 흉내 (node:sqlite 사용, Node 22.13 이상).
 * Cloudflare D1의 prepare().bind().first/all/run 과 batch 만 흉내 낸다.
 */
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

class Stmt {
  constructor(db, sql, params = []) {
    this.db = db;
    this.sql = sql;
    this.params = params;
  }
  bind(...params) {
    return new Stmt(this.db, this.sql, params);
  }
  _exec(kind) {
    const st = this.db.prepare(this.sql);
    if (kind === 'first') {
      return st.get(...this.params) ?? null;
    }
    if (kind === 'all') {
      return { results: st.all(...this.params) };
    }
    st.run(...this.params);
    return { success: true };
  }
  async first() {
    return this._exec('first');
  }
  async all() {
    return this._exec('all');
  }
  async run() {
    return this._exec('run');
  }
}

export function createD1(schemaPath) {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(schemaPath, 'utf8'));
  return {
    prepare: (sql) => new Stmt(db, sql),
    async batch(stmts) {
      db.exec('BEGIN');
      try {
        const out = stmts.map((s) => s._exec(/^\s*select/i.test(s.sql) ? 'all' : 'run'));
        db.exec('COMMIT');
        return out;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
    raw: db
  };
}
