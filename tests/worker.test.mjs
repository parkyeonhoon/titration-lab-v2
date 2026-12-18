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

// ---------- AI 조교 (OpenAI는 가짜 응답으로 대신한다) ----------

function mockOpenAI(replyFor) {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith('https://api.openai.com/')) {
      const body = JSON.parse(init.body);
      calls.push(body);
      const content = replyFor(body);
      return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
    }
    return original(url, init);
  };
  return { calls, restore: () => { globalThis.fetch = original; } };
}

function aiEnv() {
  const env = makeEnv();
  env.API_KEY = 'test-key';
  return env;
}

const SAMPLE_CONTEXT = {
  round: 1,
  titrantConc: 0.1,
  indicator: 'phenolphthalein',
  titrantReason: '중간 농도',
  points: [{ volumeMl: 0, ph: 2.88 }, { volumeMl: 5, ph: 4.27 }],
  unknownAcid: 'acetic', // 화면이 실수로 보내도 걸러져야 한다
  unknownConc: 0.137
};

test('잠금 페이지(4차시, 평가)에서 온 AI 요청은 거절하고 AI를 부르지 않는다', async () => {
  const env = aiEnv();
  const id = await register(env);
  const mock = mockOpenAI(() => '질문');
  try {
    for (const page of ['9', '10', '13', 'E2']) {
      const r = await call(env, 'POST', '/api/ai/chat', {
        student_id: id, page, messages: [{ role: 'user', content: '답 알려줘' }], context: SAMPLE_CONTEXT
      });
      assert.equal(r.status, 403, `${page}번은 잠금`);
    }
    assert.equal(mock.calls.length, 0);
  } finally {
    mock.restore();
  }
});

test('AI에게 미지 시료의 정체와 농도를 보내지 않는다', async () => {
  const env = aiEnv();
  await call(env, 'PUT', '/api/teacher/settings', { unknown_acid: 'formic', unknown_conc: 0.137 });
  const id = await register(env);
  const mock = mockOpenAI(() => '처음 pH와 지금 pH를 비교해 보았나요?');
  try {
    const r = await call(env, 'POST', '/api/ai/chat', {
      student_id: id, page: '6', messages: [{ role: 'user', content: '이거 무슨 산이야?' }], context: SAMPLE_CONTEXT
    });
    assert.equal(r.status, 200);
    assert.equal(r.data.mode, 'question');
    const sent = JSON.stringify(mock.calls[0]);
    for (const word of ['formic', 'acetic', '0.137', '폼산', '아세트산', 'test-key']) {
      assert.ok(!sent.includes(word), `${word}가 AI 요청에 있으면 안 됨`);
    }
    assert.ok(mock.calls[0].max_completion_tokens > 0);
  } finally {
    mock.restore();
  }
});

test('AI에게는 최근 12개 메시지만 보낸다', async () => {
  const env = aiEnv();
  const id = await register(env);
  const mock = mockOpenAI(() => '답');
  try {
    const messages = [];
    for (let i = 0; i < 20; i += 1) {
      messages.push({ role: i % 2 ? 'assistant' : 'user', content: `m${i}` });
    }
    messages.push({ role: 'user', content: '마지막 질문' });
    await call(env, 'POST', '/api/ai/chat', { student_id: id, page: '6', messages, context: {} });
    const nonSystem = mock.calls[0].messages.filter((m) => m.role !== 'system');
    assert.equal(nonSystem.length, 12);
    assert.equal(nonSystem[nonSystem.length - 1].content, '마지막 질문');
  } finally {
    mock.restore();
  }
});

test('이름표 하나당 1분에 6번까지만 물을 수 있다', async () => {
  const env = aiEnv();
  const id = await register(env);
  const mock = mockOpenAI(() => '답');
  try {
    const ask = () => call(env, 'POST', '/api/ai/chat', {
      student_id: id, page: '6', messages: [{ role: 'user', content: '질문' }], context: {}
    });
    for (let i = 0; i < 6; i += 1) {
      assert.equal((await ask()).status, 200);
    }
    const seventh = await ask();
    assert.equal(seventh.status, 429);
    assert.match(seventh.data.error, /잠깐 생각해 보고/);
  } finally {
    mock.restore();
  }
});

test('교사가 AI를 끄면 질문 모드도 거절한다', async () => {
  const env = aiEnv();
  await call(env, 'PUT', '/api/teacher/settings', { ai_enabled: false });
  const id = await register(env);
  const r = await call(env, 'POST', '/api/ai/chat', {
    student_id: id, page: '6', messages: [{ role: 'user', content: '질문' }], context: {}
  });
  assert.equal(r.status, 403);
});

test('하루 전체 사용량을 넘으면 거절한다', async () => {
  const env = aiEnv();
  env.DAILY_AI_LIMIT = '2';
  const a = await register(env, 1, 1);
  const b = await register(env, 1, 2);
  const mock = mockOpenAI(() => '답');
  try {
    const ask = (sid) => call(env, 'POST', '/api/ai/chat', {
      student_id: sid, page: '6', messages: [{ role: 'user', content: '질문' }], context: {}
    });
    assert.equal((await ask(a)).status, 200);
    assert.equal((await ask(b)).status, 200);
    assert.equal((await ask(a)).status, 429);
  } finally {
    mock.restore();
  }
});

test('비교 모드는 13번 제출 후에만 쓰고, AI 결과는 한 번 만들면 그대로 유지한다', async () => {
  const env = aiEnv();
  const id = await register(env);
  const mock = mockOpenAI((body) => (body.response_format ? JSON.stringify({
    equivalence_volume_ml: 20.0, equivalence_ph: 8.7, equivalence_reason: 'pH가 급격히 변함',
    half_equivalence_volume_ml: 10.0, half_equivalence_ph: 4.75,
    acid_strength: 'weak', acid_strength_reason: '처음 pH가 높음',
    concentration_m: 0.1, concentration_process: '0.1×20/20',
    recommended_indicator: 'phenolphthalein', recommended_indicator_reason: '변색 범위'
  }) : '근거 설명'));
  try {
    const early = await call(env, 'POST', '/api/ai/compare', { student_id: id });
    assert.equal(early.status, 403);
    const earlyChat = await call(env, 'POST', '/api/ai/chat', {
      student_id: id, page: '15', messages: [{ role: 'user', content: '왜?' }]
    });
    assert.equal(earlyChat.status, 403);

    const points = [0, 5, 10, 15, 19, 20, 21, 25].map((v, i) => ({ seq: i, volumeMl: v, ph: 3 + i }));
    await call(env, 'POST', '/api/student/sync', {
      student_id: id,
      runs: [{ mode: 'practice', round: 1, titrantConc: 0.1, indicator: 'btb', points }],
      events: []
    });
    await call(env, 'POST', '/api/student/submit', {
      student_id: id, kind: 'interpretation',
      payload: { selectedRound: 1, selectedPointSeqs: [0, 1, 2, 3, 4, 5], interpretation: { acidStrength: 'weak' } }
    });

    const first = await call(env, 'POST', '/api/ai/compare', { student_id: id });
    assert.equal(first.status, 200);
    assert.equal(first.data.result.acid_strength, 'weak');
    assert.equal(first.data.result.point_count, 6, '학생이 고른 점만 보낸다');
    const sentPoints = mock.calls[0].messages[1].content;
    assert.ok(!sentPoints.includes('25, '), '고르지 않은 점은 보내지 않는다');

    const again = await call(env, 'POST', '/api/ai/compare', { student_id: id });
    assert.equal(again.data.cached, true);
    assert.equal(mock.calls.length, 1, '두 번째에는 AI를 다시 부르지 않는다');

    const chat = await call(env, 'POST', '/api/ai/chat', {
      student_id: id, page: '15', messages: [{ role: 'user', content: '왜 약산이야?' }]
    });
    assert.equal(chat.status, 200);
    assert.equal(chat.data.mode, 'compare');
  } finally {
    mock.restore();
  }
});

test('17번 최종 제출 때 비교 활동(수용·거부)이 함께 저장된다', async () => {
  const env = aiEnv();
  const id = await register(env);
  await call(env, 'POST', '/api/student/submit', { student_id: id, kind: 'interpretation', payload: { a: 1 } });
  const r = await call(env, 'POST', '/api/student/submit', {
    student_id: id, kind: 'final',
    payload: { comparisons: [{ item: 'strength', mine: '약산', ai: '약산', decision: 'accept', reason: '같음' }] }
  });
  assert.equal(r.status, 200);
  const rows = env.DB.raw.prepare('SELECT * FROM comparisons').all();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].decision, 'accept');
});

// ---------- 7차시 평가 모드 ----------

test('평가는 교사가 열어야 시작되고, 학생 응답에는 배정된 시료 정답이 없다', async () => {
  const env = makeEnv();
  const id = await register(env);
  const closed = await call(env, 'POST', '/api/eval/start', { student_id: id });
  assert.equal(closed.status, 403);

  await call(env, 'PUT', '/api/teacher/settings', { eval_open: true });
  const r = await call(env, 'POST', '/api/eval/start', { student_id: id });
  assert.equal(r.status, 200);
  const curve = await call(env, 'GET', `/api/eval/curve?student_id=${id}&titrant=0.1`);
  assert.equal(curve.status, 200);
  const raw = JSON.stringify([r.data, curve.data]).toLowerCase();
  for (const word of ['acetic', 'formic', 'hcl', '"conc"', 'acid']) {
    assert.ok(!raw.includes(word), `${word}가 학생 응답에 있으면 안 됨`);
  }
  const again = await call(env, 'POST', '/api/eval/start', { student_id: id });
  assert.equal(again.status, 200);
  const n = env.DB.raw.prepare('SELECT COUNT(*) AS n FROM eval_assignments').get();
  assert.equal(n.n, 1, '다시 시작해도 시료는 한 번만 배정');
});

test('평가 실험은 딱 1회: 끝낸 뒤에는 기록을 바꿀 수 없다', async () => {
  const env = makeEnv();
  await call(env, 'PUT', '/api/teacher/settings', { eval_open: true });
  const id = await register(env);
  await call(env, 'POST', '/api/eval/start', { student_id: id });

  const early = await call(env, 'POST', '/api/student/submit', { student_id: id, kind: 'eval', payload: { a: 1 } });
  assert.equal(early.status, 409, '실험을 끝내기 전에는 평가 제출 불가');

  const run = {
    mode: 'eval', round: 1, titrantConc: 0.1, indicator: 'phenolphthalein',
    points: [{ seq: 0, volumeMl: 0, ph: 2.9 }, { seq: 1, volumeMl: 1, ph: 3.5 }],
    endpointVolume: 20.1, endedAt: '2026-12-18T10:00:00Z'
  };
  await call(env, 'POST', '/api/student/sync', { student_id: id, runs: [run], events: [] });
  // 끝난 뒤 다시 실험한 것처럼 보내도 바뀌지 않는다.
  await call(env, 'POST', '/api/student/sync', {
    student_id: id,
    runs: [{ ...run, endpointVolume: 30, points: [{ seq: 0, volumeMl: 0, ph: 1 }], endedAt: '2026-12-18T11:00:00Z' }],
    events: []
  });
  const saved = env.DB.raw.prepare("SELECT * FROM runs WHERE mode = 'eval'").all();
  assert.equal(saved.length, 1);
  assert.equal(saved[0].endpoint_volume, 20.1);
  const pts = env.DB.raw.prepare('SELECT COUNT(*) AS n FROM run_points WHERE run_id = ?').get(saved[0].id);
  assert.equal(pts.n, 2);

  const otherTitrant = await call(env, 'GET', `/api/eval/curve?student_id=${id}&titrant=0.2`);
  assert.equal(otherTitrant.status, 409, '처음 고른 표준 용액만 사용');

  const sub = await call(env, 'POST', '/api/student/submit', { student_id: id, kind: 'eval', payload: { a: 1 } });
  assert.equal(sub.status, 200);
  const sub2 = await call(env, 'POST', '/api/student/submit', { student_id: id, kind: 'eval', payload: { a: 2 } });
  assert.equal(sub2.status, 409);
});

test('교사 평가 관리 화면에는 정답이 있고, 점수를 저장할 수 있다', async () => {
  const env = makeEnv();
  await call(env, 'PUT', '/api/teacher/settings', { eval_open: true });
  const id = await register(env);
  await call(env, 'POST', '/api/eval/start', { student_id: id });
  const ev = await call(env, 'GET', '/api/teacher/eval');
  assert.equal(ev.status, 200);
  assert.ok(['hcl', 'formic', 'acetic'].includes(ev.data.rows[0].acid));
  assert.ok(ev.data.rows[0].conc >= 0.05 && ev.data.rows[0].conc <= 0.2);

  const score = await call(env, 'PUT', '/api/teacher/eval-score', {
    student_id: id, scores: { design: 3, data: 2, bad_key_X: 9 }, comment: '좋아요'
  });
  assert.equal(score.status, 200);
  assert.deepEqual(score.data.scores, { design: 3, data: 2 });
});

test('시연 데이터 넣기: 학생 3명의 실험·제출·비교 기록이 생기고, 다시 눌러도 중복되지 않는다', async () => {
  const env = makeEnv();
  const r = await call(env, 'POST', '/api/teacher/demo', {});
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.created, ['1-1', '1-2', '2-1']);
  await call(env, 'POST', '/api/teacher/demo', {});
  const count = (sql) => env.DB.raw.prepare(sql).get().n;
  assert.equal(count('SELECT COUNT(*) AS n FROM students'), 3);
  assert.equal(count("SELECT COUNT(*) AS n FROM runs WHERE mode = 'practice'"), 9);
  assert.equal(count("SELECT COUNT(*) AS n FROM submissions WHERE kind = 'interpretation'"), 3);
  assert.equal(count("SELECT COUNT(*) AS n FROM submissions WHERE kind = 'final'"), 2);
  assert.equal(count('SELECT COUNT(*) AS n FROM comparisons'), 8);

  const overview = await call(env, 'GET', '/api/teacher/overview');
  assert.equal(overview.data.students.length, 3);
  const detail = await call(env, 'GET', `/api/teacher/student?id=${overview.data.students[0].id}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.data.runs.filter((x) => x.mode === 'practice').length, 3);
  assert.ok(detail.data.runs[0].points.length > 10);
  assert.ok(detail.data.submissions.interpretation);
  assert.ok(detail.data.submissions.final);

  const exp = await call(env, 'GET', '/api/teacher/export');
  assert.equal(exp.data.students.length, 3);
});
