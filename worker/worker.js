/**
 * 가상 중화 적정 실험실 Cloudflare Worker
 * - 데이터 저장 API (D1)
 * - 미지 시료 pH 계산 (정답은 서버에만 둔다)
 * - (5단계에서 추가) AI 조교 중계
 *
 * 환경 변수
 *   DB              D1 바인딩
 *   ALLOWED_ORIGIN  허용할 실험실 주소 (쉼표로 여러 개)
 */
import { calculatePH, ACIDS, TITRANT_CONCS } from '../js/chem.js';

export const LIMITS = {
  teamMax: 8,
  studentMax: 6,
  volumeStepMl: 0.05,
  maxBuretMl: 50.0,
  maxBodyBytes: 256 * 1024,
  maxPointsPerRun: 2000,
  maxEventsPerSync: 300,
  maxPracticeRounds: 3
};

const PUBLIC_SETTING_KEYS = [
  'sample_volume_ml',
  'error_mode',
  'open_stage',
  'reflection_open',
  'ai_enabled',
  'eval_open',
  'updated_at'
];

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// ---------- 공통 도우미 ----------

function allowedOrigins(env) {
  return String(env.ALLOWED_ORIGIN || '')
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean);
}

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  };
}

function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...(origin ? corsHeaders(origin) : {})
    }
  });
}

async function readJson(request) {
  const text = await request.text();
  if (text.length > LIMITS.maxBodyBytes) {
    throw new HttpError(413, '보내는 데이터가 너무 커요.');
  }
  if (!text) {
    return {};
  }
  try {
    const data = JSON.parse(text);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('not object');
    }
    return data;
  } catch {
    throw new HttpError(400, '데이터 형식이 올바르지 않아요.');
  }
}

function intIn(value, min, max, name) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new HttpError(400, `${name} 값이 올바르지 않아요.`);
  }
  return n;
}

function numOrNull(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function text(value, max = 4000) {
  if (value === null || value === undefined) {
    return null;
  }
  return String(value).slice(0, max);
}

function boolInt(value) {
  return value === true || value === 1 || value === '1' ? 1 : 0;
}

async function getSettings(env) {
  let row = await env.DB.prepare('SELECT * FROM settings WHERE id = 1').first();
  if (!row) {
    await env.DB.prepare('INSERT OR IGNORE INTO settings (id) VALUES (1)').run();
    row = await env.DB.prepare('SELECT * FROM settings WHERE id = 1').first();
  }
  return row;
}

/** 학생 화면에 보내도 되는 설정만 고른다. 미지 시료 정체와 농도는 절대 넣지 않는다. */
export function toPublicSettings(row) {
  const out = {};
  for (const key of PUBLIC_SETTING_KEYS) {
    out[key] = row[key];
  }
  out.error_mode = Boolean(row.error_mode);
  out.reflection_open = Boolean(row.reflection_open);
  out.ai_enabled = Boolean(row.ai_enabled);
  out.eval_open = Boolean(row.eval_open);
  return out;
}

async function requireStudent(env, studentId) {
  const id = intIn(studentId, 1, Number.MAX_SAFE_INTEGER, '이름표');
  const row = await env.DB.prepare('SELECT id, team_no, student_no FROM students WHERE id = ?')
    .bind(id)
    .first();
  if (!row) {
    throw new HttpError(404, '이름표를 찾을 수 없어요. 0번 페이지에서 다시 골라 주세요.');
  }
  return row;
}

// ---------- 학생 API ----------

async function registerStudent(env, body) {
  const teamNo = intIn(body.team_no, 1, LIMITS.teamMax, '모둠 번호');
  const studentNo = intIn(body.student_no, 1, LIMITS.studentMax, '개인 번호');
  await env.DB.prepare('INSERT OR IGNORE INTO students (team_no, student_no) VALUES (?, ?)')
    .bind(teamNo, studentNo)
    .run();
  const row = await env.DB.prepare('SELECT id FROM students WHERE team_no = ? AND student_no = ?')
    .bind(teamNo, studentNo)
    .first();
  return { student_id: row.id, team_no: teamNo, student_no: studentNo };
}

/**
 * 고른 표준 용액 농도에 대한 pH 표 (0.05 mL 간격, 0~50 mL).
 * 정체와 농도 대신 측정값 표만 내려준다.
 */
export function buildCurve(settings, titrantConc) {
  const steps = Math.round(LIMITS.maxBuretMl / LIMITS.volumeStepMl);
  const phs = new Array(steps + 1);
  for (let i = 0; i <= steps; i += 1) {
    const ph = calculatePH({
      acidId: settings.unknown_acid,
      acidConcM: settings.unknown_conc,
      acidVolumeMl: settings.sample_volume_ml,
      titrantConcM: titrantConc,
      titrantVolumeMl: i * LIMITS.volumeStepMl
    });
    phs[i] = Math.round(ph * 10000) / 10000;
  }
  return phs;
}

async function getCurve(env, url) {
  const titrant = Number(url.searchParams.get('titrant'));
  if (!TITRANT_CONCS.some((c) => Math.abs(c - titrant) < 1e-9)) {
    throw new HttpError(400, '표준 용액 농도 값이 올바르지 않아요.');
  }
  const settings = await getSettings(env);
  return {
    titrant,
    step_ml: LIMITS.volumeStepMl,
    max_ml: LIMITS.maxBuretMl,
    sample_volume_ml: settings.sample_volume_ml,
    settings_updated_at: settings.updated_at,
    phs: buildCurve(settings, titrant)
  };
}

async function syncStudent(env, body) {
  const student = await requireStudent(env, body.student_id);
  const runs = Array.isArray(body.runs) ? body.runs : [];
  const events = Array.isArray(body.events) ? body.events.slice(0, LIMITS.maxEventsPerSync) : [];

  let savedRuns = 0;
  for (const run of runs) {
    if (!run || run.mode !== 'practice') {
      continue; // 평가 모드 기록은 6단계의 평가 전용 API로만 받는다.
    }
    const round = intIn(run.round, 1, LIMITS.maxPracticeRounds, '회차');
    const points = Array.isArray(run.points) ? run.points.slice(0, LIMITS.maxPointsPerRun) : [];

    const saved = await env.DB.prepare(
      `INSERT INTO runs (student_id, mode, round, titrant_conc, indicator, titrant_reason,
         indicator_reason, endpoint_volume, restarted_count, started_at, ended_at)
       VALUES (?, 'practice', ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (student_id, mode, round) DO UPDATE SET
         titrant_conc = excluded.titrant_conc,
         indicator = excluded.indicator,
         titrant_reason = excluded.titrant_reason,
         indicator_reason = excluded.indicator_reason,
         endpoint_volume = excluded.endpoint_volume,
         restarted_count = excluded.restarted_count,
         started_at = excluded.started_at,
         ended_at = excluded.ended_at
       RETURNING id`
    )
      .bind(
        student.id,
        round,
        numOrNull(run.titrantConc),
        text(run.indicator, 40),
        text(run.titrantReason),
        text(run.indicatorReason),
        numOrNull(run.endpointVolume),
        Number.isInteger(run.restartedCount) ? run.restartedCount : 0,
        text(run.startedAt, 40),
        text(run.endedAt, 40)
      )
      .first();

    const stmts = [env.DB.prepare('DELETE FROM run_points WHERE run_id = ?').bind(saved.id)];
    for (const pt of points) {
      const seq = Number(pt?.seq);
      const vol = numOrNull(pt?.volumeMl);
      const ph = numOrNull(pt?.ph);
      if (!Number.isInteger(seq) || vol === null || ph === null) {
        continue;
      }
      stmts.push(
        env.DB.prepare('INSERT OR REPLACE INTO run_points (run_id, seq, volume_ml, ph) VALUES (?, ?, ?, ?)')
          .bind(saved.id, seq, vol, ph)
      );
    }
    await env.DB.batch(stmts);
    savedRuns += 1;
  }

  const eventStmts = [];
  for (const ev of events) {
    if (!ev || !ev.action) {
      continue;
    }
    eventStmts.push(
      env.DB.prepare('INSERT INTO events (student_id, page, action, payload_json, ts) VALUES (?, ?, ?, ?, ?)')
        .bind(
          student.id,
          text(ev.page, 20),
          text(ev.action, 60),
          text(JSON.stringify(ev.payload ?? {}), 8000),
          text(ev.ts, 40) || new Date().toISOString()
        )
    );
  }
  if (eventStmts.length) {
    await env.DB.batch(eventStmts);
  }

  return { ok: true, saved_runs: savedRuns, saved_events: eventStmts.length };
}

async function submit(env, body) {
  const student = await requireStudent(env, body.student_id);
  const kind = body.kind;
  if (kind !== 'interpretation' && kind !== 'final') {
    throw new HttpError(400, '제출 종류가 올바르지 않아요.');
  }
  if (!body.payload || typeof body.payload !== 'object') {
    throw new HttpError(400, '제출 내용이 비어 있어요.');
  }
  if (kind === 'final') {
    const first = await env.DB.prepare(
      "SELECT id FROM submissions WHERE student_id = ? AND kind = 'interpretation'"
    )
      .bind(student.id)
      .first();
    if (!first) {
      throw new HttpError(409, '4차시 해석(13번)을 먼저 제출해야 해요.');
    }
  }

  const existing = await env.DB.prepare('SELECT id, ts FROM submissions WHERE student_id = ? AND kind = ?')
    .bind(student.id, kind)
    .first();
  if (existing) {
    // 제출본은 절대 덮어쓰지 않는다.
    throw new HttpError(409, '이미 제출한 기록이라 바꿀 수 없어요.');
  }

  await env.DB.prepare(
    'INSERT INTO submissions (student_id, kind, payload_json, confidence_json, locked) VALUES (?, ?, ?, ?, 1)'
  )
    .bind(
      student.id,
      kind,
      JSON.stringify(body.payload),
      body.confidence ? JSON.stringify(body.confidence) : null
    )
    .run();
  return { ok: true, kind };
}

async function getOwnSubmissions(env, url) {
  const student = await requireStudent(env, url.searchParams.get('student_id'));
  const { results } = await env.DB.prepare(
    'SELECT kind, payload_json, confidence_json, locked, ts FROM submissions WHERE student_id = ? ORDER BY ts'
  )
    .bind(student.id)
    .all();
  return {
    submissions: results.map((r) => ({
      kind: r.kind,
      payload: JSON.parse(r.payload_json),
      confidence: r.confidence_json ? JSON.parse(r.confidence_json) : null,
      locked: Boolean(r.locked),
      ts: r.ts
    }))
  };
}

// ---------- 교사 API (프로토타입: 로그인 없음) ----------

async function updateSettings(env, body) {
  const current = await getSettings(env);
  const next = { ...current };

  if (body.unknown_acid !== undefined) {
    if (!ACIDS[body.unknown_acid]) {
      throw new HttpError(400, '미지 산 종류가 올바르지 않아요.');
    }
    next.unknown_acid = body.unknown_acid;
  }
  if (body.unknown_conc !== undefined) {
    const c = Number(body.unknown_conc);
    if (!Number.isFinite(c) || c < 0.05 || c > 0.2) {
      throw new HttpError(400, '미지 농도는 0.05~0.20 M 사이로 정해 주세요.');
    }
    next.unknown_conc = c;
  }
  if (body.sample_volume_ml !== undefined) {
    const v = Number(body.sample_volume_ml);
    if (!Number.isFinite(v) || v < 5 || v > 50) {
      throw new HttpError(400, '시료 부피는 5~50 mL 사이로 정해 주세요.');
    }
    next.sample_volume_ml = v;
  }
  if (body.open_stage !== undefined) {
    next.open_stage = intIn(body.open_stage, 1, 7, '열린 차시');
  }
  for (const key of ['error_mode', 'reflection_open', 'ai_enabled', 'eval_open']) {
    if (body[key] !== undefined) {
      next[key] = boolInt(body[key]);
    }
  }

  await env.DB.prepare(
    `UPDATE settings SET unknown_acid = ?, unknown_conc = ?, sample_volume_ml = ?, error_mode = ?,
       open_stage = ?, reflection_open = ?, ai_enabled = ?, eval_open = ?,
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
     WHERE id = 1`
  )
    .bind(
      next.unknown_acid,
      next.unknown_conc,
      next.sample_volume_ml,
      next.error_mode,
      next.open_stage,
      next.reflection_open,
      next.ai_enabled,
      next.eval_open
    )
    .run();
  return { settings: await getSettings(env) };
}

async function teacherOverview(env) {
  const { results } = await env.DB.prepare(
    `SELECT s.id, s.team_no, s.student_no,
       (SELECT COUNT(*) FROM runs r WHERE r.student_id = s.id AND r.mode = 'practice' AND r.ended_at IS NOT NULL) AS rounds_done,
       (SELECT e.page FROM events e WHERE e.student_id = s.id ORDER BY e.ts DESC, e.id DESC LIMIT 1) AS last_page,
       (SELECT MAX(e.ts) FROM events e WHERE e.student_id = s.id) AS last_active,
       (SELECT COUNT(*) FROM chats c WHERE c.student_id = s.id AND c.role = 'user') AS ai_questions,
       (SELECT GROUP_CONCAT(sub.kind) FROM submissions sub WHERE sub.student_id = s.id) AS submitted
     FROM students s
     ORDER BY s.team_no, s.student_no`
  ).all();
  return { students: results };
}

async function resetAll(env, body) {
  if (body.confirm !== '모든 기록 지우기') {
    throw new HttpError(400, '확인 문구가 필요해요.');
  }
  await env.DB.batch(
    ['run_points', 'runs', 'events', 'chats', 'submissions', 'ai_results', 'comparisons', 'students'].map(
      (t) => env.DB.prepare(`DELETE FROM ${t}`)
    )
  );
  return { ok: true };
}

// ---------- 라우터 ----------

async function route(request, env, url) {
  const { pathname } = url;
  const method = request.method;

  if (method === 'GET' && pathname === '/api/health') {
    return { ok: true };
  }
  if (method === 'GET' && pathname === '/api/settings') {
    return { settings: toPublicSettings(await getSettings(env)) };
  }
  if (method === 'POST' && pathname === '/api/students') {
    return registerStudent(env, await readJson(request));
  }
  if (method === 'GET' && pathname === '/api/curve') {
    return getCurve(env, url);
  }
  if (method === 'POST' && pathname === '/api/student/sync') {
    return syncStudent(env, await readJson(request));
  }
  if (method === 'POST' && pathname === '/api/student/submit') {
    return submit(env, await readJson(request));
  }
  if (method === 'GET' && pathname === '/api/student/submissions') {
    return getOwnSubmissions(env, url);
  }

  if (method === 'GET' && pathname === '/api/teacher/settings') {
    return { settings: await getSettings(env) };
  }
  if (method === 'PUT' && pathname === '/api/teacher/settings') {
    return updateSettings(env, await readJson(request));
  }
  if (method === 'GET' && pathname === '/api/teacher/overview') {
    return teacherOverview(env);
  }
  if (method === 'POST' && pathname === '/api/teacher/reset') {
    return resetAll(env, await readJson(request));
  }

  throw new HttpError(404, '없는 주소예요.');
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = (request.headers.get('Origin') || '').replace(/\/$/, '');
    const allowed = allowedOrigins(env);
    const originOk = origin && allowed.includes(origin);

    if (request.method === 'OPTIONS') {
      return originOk ? new Response(null, { status: 204, headers: corsHeaders(origin) }) : new Response(null, { status: 403 });
    }
    if (!originOk && url.pathname !== '/api/health') {
      return json({ error: '허용되지 않은 주소에서 온 요청이에요.' }, 403, null);
    }

    try {
      const data = await route(request, env, url);
      return json(data, 200, originOk ? origin : null);
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      const message = err instanceof HttpError ? err.message : '서버에서 문제가 생겼어요.';
      if (status === 500) {
        console.error(err);
      }
      return json({ error: message }, status, originOk ? origin : null);
    }
  }
};
