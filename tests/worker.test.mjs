import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import worker from '../worker/worker.js';
import { createD1 } from './d1-shim.mjs';

const SCHEMA = fileURLToPath(new URL('../worker/schema.sql', import.meta.url));
const ORIGIN = 'http://localhost:4173';

function makeEnv() {
  return { DB: createD1(SCHEMA), ALLOWED_ORIGIN: `${ORIGIN},https://parkyeonhoon.github.io` };
}

async function call(env, method, path, body, origin = ORIGIN) {
  const headers = { 'Content-Type': 'application/json' };
  if (origin) {
    headers.Origin = origin;
  }
  const res = await worker.fetch(
    new Request(`https://worker.test${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    }),
    env
  );
  return { status: res.status, data: await res.json().catch(() => null), headers: res.headers };
}

async function register(env, team = 1, no = 1) {
  const r = await call(env, 'POST', '/api/students', { team_no: team, student_no: no });
  assert.equal(r.status, 200);
  return r.data.student_id;
}

test('허용되지 않은 주소에서 온 요청은 거절한다', async () => {
  const env = makeEnv();
  const r = await call(env, 'GET', '/api/settings', undefined, 'https://evil.example');
  assert.equal(r.status, 403);
  const r2 = await call(env, 'GET', '/api/settings', undefined, null);
  assert.equal(r2.status, 403);
});

test('학생용 설정 응답에는 미지 시료 정체와 농도가 없다', async () => {
  const env = makeEnv();
  const r = await call(env, 'GET', '/api/settings');
  assert.equal(r.status, 200);
  const raw = JSON.stringify(r.data);
  assert.ok(!('unknown_acid' in r.data.settings));
  assert.ok(!('unknown_conc' in r.data.settings));
  assert.ok(!raw.includes('acetic'));
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), ORIGIN);
});

test('pH 표 응답에도 정답이 들어 있지 않고, 값은 화학 모델과 같다', async () => {
  const env = makeEnv();
  const r = await call(env, 'GET', '/api/curve?titrant=0.1');
  assert.equal(r.status, 200);
  const raw = JSON.stringify(r.data);
  for (const word of ['acetic', 'formic', 'hcl', 'unknown_conc', 'unknown_acid', 'ka']) {
    assert.ok(!raw.toLowerCase().includes(word), `${word}가 응답에 있으면 안 됨`);
  }
  assert.equal(r.data.phs.length, 1001);
  // 0.10 M 아세트산 20 mL: 처음 pH ≈ 2.88, 반당량점(10 mL) pH ≈ pKa 4.74
  assert.ok(Math.abs(r.data.phs[0] - 2.88) < 0.02);
  assert.ok(Math.abs(r.data.phs[200] - 4.74) < 0.03);

  const bad = await call(env, 'GET', '/api/curve?titrant=0.3');
  assert.equal(bad.status, 400);
});

test('같은 모둠·번호로 다시 등록하면 같은 이름표가 나온다', async () => {
  const env = makeEnv();
  const a = await register(env, 2, 3);
  const b = await register(env, 2, 3);
  assert.equal(a, b);
  const bad = await call(env, 'POST', '/api/students', { team_no: 99, student_no: 1 });
  assert.equal(bad.status, 400);
});

test('실험 기록 동기화는 회차별로 덮어쓰고 점을 저장한다', async () => {
  const env = makeEnv();
  const id = await register(env);
  const run = {
    mode: 'practice',
    round: 1,
    titrantConc: 0.1,
    indicator: 'phenolphthalein',
    points: [
      { seq: 0, volumeMl: 0, ph: 2.88 },
      { seq: 1, volumeMl: 1, ph: 3.5 }
    ]
  };
  let r = await call(env, 'POST', '/api/student/sync', {
    student_id: id,
    runs: [run],
    events: [{ page: 6, action: 'add_titrant', payload: { ml: 1 }, ts: '2026-12-18T00:00:00Z' }]
  });
  assert.equal(r.status, 200);
  run.points.push({ seq: 2, volumeMl: 2, ph: 3.8 });
  run.endpointVolume = 20.1;
  r = await call(env, 'POST', '/api/student/sync', { student_id: id, runs: [run], events: [] });
  assert.equal(r.status, 200);

  const runs = env.DB.raw.prepare('SELECT * FROM runs').all();
  assert.equal(runs.length, 1);
  assert.equal(runs[0].endpoint_volume, 20.1);
  const pts = env.DB.raw.prepare('SELECT COUNT(*) AS n FROM run_points').get();
  assert.equal(pts.n, 3);
  const evs = env.DB.raw.prepare('SELECT COUNT(*) AS n FROM events').get();
  assert.equal(evs.n, 1);
});

test('없는 이름표로 저장하려 하면 거절한다', async () => {
  const env = makeEnv();
  const r = await call(env, 'POST', '/api/student/sync', { student_id: 999, runs: [], events: [] });
  assert.equal(r.status, 404);
});

test('제출본은 한 번만 저장되고 덮어쓸 수 없다', async () => {
  const env = makeEnv();
  const id = await register(env);

  const early = await call(env, 'POST', '/api/student/submit', { student_id: id, kind: 'final', payload: { a: 1 } });
  assert.equal(early.status, 409, '13번 제출 전에는 17번 최종 제출 불가');

  const first = await call(env, 'POST', '/api/student/submit', {
    student_id: id,
    kind: 'interpretation',
    payload: { concentrationM: '0.1' },
    confidence: { strength: 4 }
  });
  assert.equal(first.status, 200);

  const second = await call(env, 'POST', '/api/student/submit', {
    student_id: id,
    kind: 'interpretation',
    payload: { concentrationM: '0.5' }
  });
  assert.equal(second.status, 409);

  const own = await call(env, 'GET', `/api/student/submissions?student_id=${id}`);
  assert.equal(own.data.submissions.length, 1);
  assert.equal(own.data.submissions[0].payload.concentrationM, '0.1');
});

test('교사 설정 변경은 pH 표에 반영되고, 범위를 벗어난 값은 거절한다', async () => {
  const env = makeEnv();
  const ok = await call(env, 'PUT', '/api/teacher/settings', { unknown_acid: 'hcl', unknown_conc: 0.1 });
  assert.equal(ok.status, 200);
  const curve = await call(env, 'GET', '/api/curve?titrant=0.1');
  assert.ok(Math.abs(curve.data.phs[0] - 1.0) < 0.01, '0.10 M 염산의 처음 pH는 1.00');

  const bad = await call(env, 'PUT', '/api/teacher/settings', { unknown_conc: 0.9 });
  assert.equal(bad.status, 400);
});

test('모든 기록 지우기는 확인 문구가 있어야 한다', async () => {
  const env = makeEnv();
  await register(env);
  const no = await call(env, 'POST', '/api/teacher/reset', {});
  assert.equal(no.status, 400);
  const yes = await call(env, 'POST', '/api/teacher/reset', { confirm: '모든 기록 지우기' });
  assert.equal(yes.status, 200);
  const n = env.DB.raw.prepare('SELECT COUNT(*) AS n FROM students').get();
  assert.equal(n.n, 0);
});
