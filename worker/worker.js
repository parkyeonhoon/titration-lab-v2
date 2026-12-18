/**
 * 가상 중화 적정 실험실 Cloudflare Worker
 * - 데이터 저장 API (D1)
 * - 미지 시료 pH 계산 (정답은 서버에만 둔다)
 * - (5단계에서 추가) AI 조교 중계
 *
 * 환경 변수
 *   DB              D1 바인딩
 *   ALLOWED_ORIGIN  허용할 실험실 주소 (쉼표로 여러 개)
 *   API_KEY         OpenAI API 키 (Secret. 저장소에 쓰지 않는다)
 *   AI_MODEL        사용할 모델 이름 (기본 gpt-5.4-mini)
 *   DAILY_AI_LIMIT  하루 전체 AI 요청 최대 횟수 (기본 500)
 */
import { calculatePH, ACIDS, TITRANT_CONCS } from '../js/chem.js';
import { seedDemoData } from './demo.js';

export const LIMITS = {
  teamMax: 8,
  studentMax: 6,
  volumeStepMl: 0.05,
  maxBuretMl: 50.0,
  maxBodyBytes: 256 * 1024,
  maxPointsPerRun: 2000,
  maxEventsPerSync: 300,
  maxPracticeRounds: 3,
  aiPerMinute: 6,
  aiDailyDefault: 500,
  aiHistory: 12,
  aiMaxChars: 600
};

// AI를 부를 수 없는 페이지 (4차시, 평가)
export const AI_LOCKED_PAGES = new Set(['9', '10', '11', '12', '13', 'E0', 'E1', 'E2', 'E3', 'E4']);
const QUESTION_PAGES = new Set(['1', '2', '3', '4', '5', '6', '7', '8', '18']);
const COMPARE_PAGES = new Set(['14', '15', '16', '17']);
const INDICATOR_IDS = ['methyl_orange', 'btb', 'phenolphthalein'];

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
  return buildCurveFor(settings.unknown_acid, settings.unknown_conc, settings.sample_volume_ml, titrantConc);
}

export function buildCurveFor(acid, conc, sampleVolumeMl, titrantConc) {
  const steps = Math.round(LIMITS.maxBuretMl / LIMITS.volumeStepMl);
  const phs = new Array(steps + 1);
  for (let i = 0; i <= steps; i += 1) {
    const ph = calculatePH({
      acidId: acid,
      acidConcM: conc,
      acidVolumeMl: sampleVolumeMl,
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
    if (run && run.mode === 'eval') {
      await saveEvalRun(env, student.id, run);
      continue;
    }
    if (!run || run.mode !== 'practice') {
      continue;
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
  if (kind !== 'interpretation' && kind !== 'final' && kind !== 'eval') {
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

  if (kind === 'eval') {
    const run = await env.DB.prepare(
      "SELECT id FROM runs WHERE student_id = ? AND mode = 'eval' AND ended_at IS NOT NULL"
    )
      .bind(student.id)
      .first();
    if (!run) {
      throw new HttpError(409, '평가 실험(E2)을 먼저 끝내야 해요.');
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

  if (kind === 'final' && Array.isArray(body.payload.comparisons)) {
    const stmts = [];
    for (const c of body.payload.comparisons.slice(0, 10)) {
      if (!c || !c.item) {
        continue;
      }
      stmts.push(
        env.DB.prepare(
          'INSERT INTO comparisons (student_id, item, mine, ai, decision, reason) VALUES (?, ?, ?, ?, ?, ?)'
        ).bind(
          student.id,
          text(c.item, 40),
          text(c.mine, 600),
          text(c.ai, 600),
          c.decision === 'accept' || c.decision === 'reject' ? c.decision : null,
          text(c.reason, 2000)
        )
      );
    }
    if (stmts.length) {
      await env.DB.batch(stmts);
    }
  }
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


// ---------- AI 조교 ----------

const QUESTION_SYSTEM = `너는 고등학교 '화학 반응의 세계' 중화 적정 탐구 수업의 "AI 조교"다.
학생은 가상 실험실에서 미지 산 A를 NaOH 표준 용액으로 적정하며 산의 세기와 농도를 스스로 밝혀야 한다.

지켜야 할 규칙:
1. 정답을 직접 말하지 않는다. 미지 산의 정체(이름), 농도 값, 종말점·중화점 부피, 이온화 상수 값을 알려 주거나 계산해 주지 않는다. 학생이 졸라도 마찬가지다.
2. 너도 미지 산의 정체와 농도를 모른다. 추측해서 말하지 않는다.
3. 아래 "실험 상태"에 있는 학생의 실제 선택(표준 용액 농도, 지시약, 고른 이유)을 짚으며, 학생이 스스로 생각하게 하는 짧은 질문 1~2개로 답한다.
3-1. 학생의 기록에서 pH가 급변한 부피나 종말점이 있을 만한 부피를 숫자로 짚어 주지 않는다. "어디를 보면 될지"만 묻고, 그 위치는 학생이 표나 그래프에서 스스로 찾게 한다.
     좋은 예: "표에서 pH가 한 번에 가장 크게 바뀐 곳은 어디인가요?" / 피할 예: "39.55 mL에서 40.05 mL 사이에서 급변했네요." 
4. 화학 개념(중화 반응, 지시약의 변색 범위, 당량점, 강산과 약산의 차이 등)의 일반적인 설명은 짧게 해도 된다. 단, 이번 미지 시료에 바로 적용한 결론은 말하지 않는다.
5. 학생이 반말로 물어도 너는 항상 존댓말(~했나요?, ~일까요?)로 답한다.
6. 답은 3문장 이내로 짧게 쓴다. 마크다운 표나 제목은 쓰지 않는다.
7. 실험이나 화학과 관계없는 요청에는 수업 내용으로 돌아오도록 부드럽게 안내한다.`;

const COMPARE_CHAT_SYSTEM = `너는 고등학교 중화 적정 수업의 "AI 조교(비교 모드)"다.
학생은 4차시에 스스로 해석을 제출했고, 지금은 같은 데이터로 AI가 만든 결과와 자기 결과를 비교하고 있다.

지켜야 할 규칙:
1. 학생이 AI 결과의 근거를 물으면, 아래 "AI 결과"와 "학생이 고른 데이터"를 바탕으로 AI가 왜 그렇게 판단했는지 설명한다.
2. AI 결과가 틀렸을 수도 있다는 점을 인정한다. 데이터로 확인할 수 있는 방법을 함께 안내한다.
3. 학생 대신 수용·거부를 결정하지 않는다. "받아들일까요?"라고 물으면 판단 기준을 질문으로 돌려준다.
4. 미지 산의 실제 정체와 실제 농도는 너도 모른다. 실제 정답인 것처럼 말하지 않는다.
5. 항상 존댓말로, 4문장 이내로 답한다. 마크다운 표나 제목은 쓰지 않는다.`;

const COMPARE_RESULT_SYSTEM = `너는 중화 적정 데이터를 해석하는 AI다. 학생이 측정한 "NaOH 부피–pH" 표만 보고 해석한다.
조건: 25 °C, 미지의 1가 산 시료를 NaOH 표준 용액으로 적정했다. 산의 정체와 농도는 알려 주지 않는다.
반드시 아래 JSON 객체 하나만 출력한다. 숫자는 숫자형으로, 설명은 고등학생이 읽을 수 있는 한국어 1~2문장으로 쓴다.
{
  "equivalence_volume_ml": 숫자,
  "equivalence_ph": 숫자,
  "equivalence_reason": "문자열",
  "half_equivalence_volume_ml": 숫자,
  "half_equivalence_ph": 숫자,
  "acid_strength": "strong" 또는 "weak",
  "acid_strength_reason": "문자열",
  "concentration_m": 숫자,
  "concentration_process": "문자열",
  "recommended_indicator": "methyl_orange" 또는 "btb" 또는 "phenolphthalein",
  "recommended_indicator_reason": "문자열"
}`;

function dayStartIso() {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d.toISOString();
}

async function checkAiAllowed(env, studentId) {
  const settings = await getSettings(env);
  if (!settings.ai_enabled) {
    throw new HttpError(403, '선생님이 AI 조교를 잠시 꺼 두었어요.');
  }
  if (!env.API_KEY) {
    throw new HttpError(503, 'AI 조교가 아직 준비되지 않았어요. (API 키 없음)');
  }
  const minuteAgo = new Date(Date.now() - 60 * 1000).toISOString();
  const recent = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM chats WHERE student_id = ? AND role = 'user' AND ts >= ?"
  )
    .bind(studentId, minuteAgo)
    .first();
  if (recent.n >= LIMITS.aiPerMinute) {
    throw new HttpError(429, '잠깐 생각해 보고 다시 물어봐요.');
  }
  const limit = Number(env.DAILY_AI_LIMIT) > 0 ? Number(env.DAILY_AI_LIMIT) : LIMITS.aiDailyDefault;
  const since = dayStartIso();
  const day = await env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM chats WHERE role = 'user' AND ts >= ?) +
            (SELECT COUNT(*) FROM ai_results WHERE ts >= ?) AS n`
  )
    .bind(since, since)
    .first();
  if (day.n >= limit) {
    throw new HttpError(429, '오늘 AI 조교 사용량을 모두 썼어요. 선생님께 알려 주세요.');
  }
  return settings;
}

function roundNum(v, digits) {
  const n = Number(v);
  if (!Number.isFinite(n)) {
    return null;
  }
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

function cleanPoints(points, max = 80) {
  if (!Array.isArray(points)) {
    return [];
  }
  const out = [];
  for (const pt of points) {
    const v = roundNum(pt?.volumeMl ?? pt?.[0], 2);
    const ph = roundNum(pt?.ph ?? pt?.[1], 2);
    if (v !== null && ph !== null) {
      out.push([v, ph]);
    }
  }
  // 너무 길면 앞부분을 줄이고 최근 기록을 남긴다.
  return out.length > max ? out.slice(out.length - max) : out;
}

/**
 * 학생 화면이 보낸 실험 상태에서 허용된 항목만 남긴다 (AGENTS.md 5-2).
 * 미지 시료 정보는 처음부터 받지도 보내지도 않는다.
 */
export function sanitizeContext(ctx) {
  const c = ctx && typeof ctx === 'object' ? ctx : {};
  const pick = (v, max = 400) => (v === null || v === undefined ? null : String(v).slice(0, max));
  const out = {
    round: Number.isInteger(c.round) ? c.round : null,
    titrant_conc_m: roundNum(c.titrantConc, 3),
    indicator: INDICATOR_IDS.includes(c.indicator) || c.indicator === 'none' ? c.indicator : null,
    titrant_reason: pick(c.titrantReason),
    indicator_reason: pick(c.indicatorReason),
    marked_endpoint_ml: roundNum(c.endpointVolume, 2),
    points_volume_ph: cleanPoints(c.points),
    completed_rounds: Array.isArray(c.completedRounds)
      ? c.completedRounds.slice(0, 3).map((r) => ({
          round: Number.isInteger(r?.round) ? r.round : null,
          titrant_conc_m: roundNum(r?.titrantConc, 3),
          indicator: INDICATOR_IDS.includes(r?.indicator) || r?.indicator === 'none' ? r.indicator : null,
          marked_endpoint_ml: roundNum(r?.endpointVolume, 2)
        }))
      : [],
    trusted_round: Number.isInteger(c.trustedRound) ? c.trustedRound : null
  };
  return out;
}

function cleanHistory(messages) {
  if (!Array.isArray(messages)) {
    return [];
  }
  return messages
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-LIMITS.aiHistory)
    .map((m) => ({ role: m.role, content: m.content.slice(0, LIMITS.aiMaxChars) }));
}

async function callOpenAI(env, messages, { json = false, maxTokens = 1200 } = {}) {
  const model = env.AI_MODEL || 'gpt-5.4-mini';
  const base = { model, messages, max_completion_tokens: maxTokens };
  if (json) {
    base.response_format = { type: 'json_object' };
  }
  const attempt = async (body) =>
    fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

  // 추론 모델이면 생각하는 양을 줄여 답이 빨리 나오게 한다. 지원하지 않는 모델이면 빼고 다시 보낸다.
  let res = await attempt({ ...base, reasoning_effort: env.AI_REASONING_EFFORT || 'low' });
  if (res.status === 400) {
    const errText = await res.text();
    if (/reasoning_effort|reasoning/i.test(errText)) {
      res = await attempt(base);
    } else {
      console.error('OpenAI 400', errText.slice(0, 500));
      throw new HttpError(502, 'AI 조교 요청 형식에 문제가 있어요. 선생님께 알려 주세요.');
    }
  }
  if (res.status === 401) {
    throw new HttpError(502, 'AI 조교 키가 올바르지 않거나 만료되었어요. 선생님께 알려 주세요.');
  }
  if (res.status === 429) {
    throw new HttpError(502, 'AI 조교가 지금 바빠요(사용 한도). 잠시 뒤 다시 시도해 주세요.');
  }
  if (!res.ok) {
    console.error('OpenAI error', res.status, (await res.text()).slice(0, 500));
    throw new HttpError(502, 'AI 조교와 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.');
  }
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content || !String(content).trim()) {
    throw new HttpError(502, 'AI 조교가 답을 만들지 못했어요. 다시 물어봐 주세요.');
  }
  return String(content).trim();
}

async function getAiResultRow(env, studentId) {
  return env.DB.prepare('SELECT payload_json, ts FROM ai_results WHERE student_id = ? ORDER BY id DESC LIMIT 1')
    .bind(studentId)
    .first();
}

async function getInterpretation(env, studentId) {
  const row = await env.DB.prepare(
    "SELECT payload_json FROM submissions WHERE student_id = ? AND kind = 'interpretation'"
  )
    .bind(studentId)
    .first();
  return row ? JSON.parse(row.payload_json) : null;
}

/** 13번 제출본에서 학생이 고른 점(부피–pH)을 서버 기록으로 찾는다. */
async function getSubmittedPoints(env, studentId, interp) {
  const round = Number(interp?.selectedRound);
  const seqs = Array.isArray(interp?.selectedPointSeqs) ? interp.selectedPointSeqs.map(Number) : [];
  if (!Number.isInteger(round) || !seqs.length) {
    return { run: null, points: [] };
  }
  const run = await env.DB.prepare(
    "SELECT id, titrant_conc, indicator FROM runs WHERE student_id = ? AND mode = 'practice' AND round = ?"
  )
    .bind(studentId, round)
    .first();
  if (!run) {
    return { run: null, points: [] };
  }
  const { results } = await env.DB.prepare('SELECT seq, volume_ml, ph FROM run_points WHERE run_id = ? ORDER BY volume_ml, seq')
    .bind(run.id)
    .all();
  const set = new Set(seqs);
  const points = results.filter((r) => set.has(r.seq)).map((r) => ({ volumeMl: r.volume_ml, ph: r.ph }));
  return { run, points };
}

function normalizeAiResult(raw) {
  const num = (v, d = 3) => roundNum(v, d);
  const str = (v) => (v === null || v === undefined ? '' : String(v).slice(0, 600));
  return {
    equivalence_volume_ml: num(raw.equivalence_volume_ml, 2),
    equivalence_ph: num(raw.equivalence_ph, 2),
    equivalence_reason: str(raw.equivalence_reason),
    half_equivalence_volume_ml: num(raw.half_equivalence_volume_ml, 2),
    half_equivalence_ph: num(raw.half_equivalence_ph, 2),
    acid_strength: raw.acid_strength === 'strong' ? 'strong' : raw.acid_strength === 'weak' ? 'weak' : null,
    acid_strength_reason: str(raw.acid_strength_reason),
    concentration_m: num(raw.concentration_m, 4),
    concentration_process: str(raw.concentration_process),
    recommended_indicator: INDICATOR_IDS.includes(raw.recommended_indicator) ? raw.recommended_indicator : null,
    recommended_indicator_reason: str(raw.recommended_indicator_reason)
  };
}

async function aiCompare(env, body) {
  const student = await requireStudent(env, body.student_id);
  const interp = await getInterpretation(env, student.id);
  if (!interp) {
    throw new HttpError(403, '4차시 해석(13번)을 먼저 제출해야 AI 결과를 받을 수 있어요.');
  }
  const existing = await getAiResultRow(env, student.id);
  if (existing) {
    // 한 번 받은 AI 결과는 바꾸지 않는다 (비교 활동의 기준이 흔들리지 않게).
    return { result: JSON.parse(existing.payload_json), ts: existing.ts, cached: true };
  }

  const settings = await checkAiAllowed(env, student.id);
  const { run, points } = await getSubmittedPoints(env, student.id, interp);
  if (!run || points.length < 5) {
    throw new HttpError(409, '서버에서 고른 데이터를 찾지 못했어요. 잠시 뒤 다시 시도해 주세요.');
  }

  const userMsg = [
    `미지 산 시료 부피: ${settings.sample_volume_ml} mL`,
    `NaOH 표준 용액 농도: ${run.titrant_conc} M`,
    '학생이 고른 측정값 (NaOH 부피 mL, pH):',
    ...points.map((p) => `${p.volumeMl}, ${p.ph}`)
  ].join('\n');

  const content = await callOpenAI(
    env,
    [
      { role: 'system', content: COMPARE_RESULT_SYSTEM },
      { role: 'user', content: userMsg }
    ],
    { json: true, maxTokens: 2500 }
  );

  let parsed;
  try {
    parsed = JSON.parse(content.replace(/^```(json)?|```$/g, '').trim());
  } catch {
    throw new HttpError(502, 'AI 결과 형식이 올바르지 않아요. 다시 시도해 주세요.');
  }
  const result = { ...normalizeAiResult(parsed), titrant_conc_m: run.titrant_conc, point_count: points.length };

  await env.DB.prepare('INSERT INTO ai_results (student_id, payload_json) VALUES (?, ?)')
    .bind(student.id, JSON.stringify(result))
    .run();
  return { result, cached: false };
}

async function getOwnAiResult(env, url) {
  const student = await requireStudent(env, url.searchParams.get('student_id'));
  const row = await getAiResultRow(env, student.id);
  return { result: row ? JSON.parse(row.payload_json) : null, ts: row ? row.ts : null };
}

async function aiChat(env, body) {
  const student = await requireStudent(env, body.student_id);
  const page = String(body.page ?? '');
  if (AI_LOCKED_PAGES.has(page)) {
    throw new HttpError(403, '지금은 AI 없이 스스로 해 보는 시간이에요');
  }
  let mode;
  if (QUESTION_PAGES.has(page)) {
    mode = 'question';
  } else if (COMPARE_PAGES.has(page)) {
    mode = 'compare';
  } else {
    throw new HttpError(400, '페이지 정보가 올바르지 않아요.');
  }

  const history = cleanHistory(body.messages);
  const last = history[history.length - 1];
  if (!last || last.role !== 'user' || !last.content.trim()) {
    throw new HttpError(400, '질문을 입력해 주세요.');
  }

  let systemExtra;
  if (mode === 'compare') {
    const interp = await getInterpretation(env, student.id);
    if (!interp) {
      throw new HttpError(403, '4차시 해석(13번)을 먼저 제출해야 비교 모드를 쓸 수 있어요.');
    }
    const aiRow = await getAiResultRow(env, student.id);
    const { points } = await getSubmittedPoints(env, student.id, interp);
    const mine = interp.interpretation || {};
    systemExtra = [
      '[학생이 고른 데이터 (NaOH 부피 mL, pH)]',
      points.map((p) => `${p.volumeMl}, ${p.ph}`).join(' / ') || '(없음)',
      '[학생의 4차시 해석]',
      JSON.stringify({
        equivalence_point: interp.graph?.eqPoint || null,
        half_equivalence_point: interp.graph?.halfEqPoint || null,
        acid_strength: mine.acidStrength,
        acid_strength_reason: mine.acidStrengthReason,
        concentration_m: mine.concentrationM,
        concentration_process: mine.concentrationProcess,
        recommended_indicator: mine.recommendedIndicator,
        recommended_indicator_reason: mine.recommendedIndicatorReason
      }),
      '[AI 결과]',
      aiRow ? aiRow.payload_json : '(아직 받지 않음)'
    ].join('\n');
  } else {
    const ctx = sanitizeContext(body.context);
    systemExtra = `[실험 상태]\n현재 페이지: ${page}번\n${JSON.stringify(ctx)}`;
  }

  await checkAiAllowed(env, student.id);

  // 질문을 먼저 기록해 두면 1분 6회 제한이 동시에 보낸 요청에도 적용된다.
  await env.DB.prepare('INSERT INTO chats (student_id, page, mode, role, content) VALUES (?, ?, ?, ?, ?)')
    .bind(student.id, page, mode, 'user', last.content)
    .run();

  const reply = await callOpenAI(env, [
    { role: 'system', content: `${mode === 'compare' ? COMPARE_CHAT_SYSTEM : QUESTION_SYSTEM}\n\n${systemExtra}` },
    ...history
  ]);

  await env.DB.prepare('INSERT INTO chats (student_id, page, mode, role, content) VALUES (?, ?, ?, ?, ?)')
    .bind(student.id, page, mode, 'assistant', reply)
    .run();
  return { reply, mode };
}


// ---------- 7차시 평가 모드 ----------

const EVAL_ACIDS = ['hcl', 'formic', 'acetic'];

function randomEvalConc() {
  // 0.06 ~ 0.15 M, 0.005 간격
  const steps = Math.round((0.15 - 0.06) / 0.005);
  return Math.round((0.06 + Math.floor(Math.random() * (steps + 1)) * 0.005) * 1000) / 1000;
}

async function getAssignment(env, studentId) {
  return env.DB.prepare('SELECT * FROM eval_assignments WHERE student_id = ?').bind(studentId).first();
}

async function evalStart(env, body) {
  const student = await requireStudent(env, body.student_id);
  const settings = await getSettings(env);
  if (!settings.eval_open) {
    throw new HttpError(403, '선생님이 아직 평가를 열지 않았어요.');
  }
  let a = await getAssignment(env, student.id);
  if (!a) {
    const acid = EVAL_ACIDS[Math.floor(Math.random() * EVAL_ACIDS.length)];
    await env.DB.prepare(
      'INSERT OR IGNORE INTO eval_assignments (student_id, acid, conc, sample_volume_ml) VALUES (?, ?, ?, ?)'
    )
      .bind(student.id, acid, randomEvalConc(), settings.sample_volume_ml)
      .run();
    a = await getAssignment(env, student.id);
  }
  // 정답(acid, conc)은 보내지 않는다.
  return { started: true, sample_volume_ml: a.sample_volume_ml, error_mode: Boolean(settings.error_mode) };
}

async function evalCurve(env, url) {
  const student = await requireStudent(env, url.searchParams.get('student_id'));
  const titrant = Number(url.searchParams.get('titrant'));
  if (!TITRANT_CONCS.some((c) => Math.abs(c - titrant) < 1e-9)) {
    throw new HttpError(400, '표준 용액 농도 값이 올바르지 않아요.');
  }
  const a = await getAssignment(env, student.id);
  if (!a) {
    throw new HttpError(409, '평가를 먼저 시작해 주세요.');
  }
  const ended = await env.DB.prepare(
    "SELECT titrant_conc FROM runs WHERE student_id = ? AND mode = 'eval'"
  )
    .bind(student.id)
    .first();
  if (ended && ended.titrant_conc !== null && Math.abs(ended.titrant_conc - titrant) > 1e-9) {
    throw new HttpError(409, '평가에서는 처음 고른 표준 용액만 쓸 수 있어요.');
  }
  return {
    titrant,
    step_ml: LIMITS.volumeStepMl,
    max_ml: LIMITS.maxBuretMl,
    sample_volume_ml: a.sample_volume_ml,
    phs: buildCurveFor(a.acid, a.conc, a.sample_volume_ml, titrant)
  };
}

/** 평가 실험은 딱 1회. 끝낸(ended_at) 기록은 다시 바꿀 수 없다. */
async function saveEvalRun(env, studentId, run) {
  const a = await getAssignment(env, studentId);
  if (!a) {
    return;
  }
  const existing = await env.DB.prepare(
    "SELECT id, ended_at FROM runs WHERE student_id = ? AND mode = 'eval' AND round = 1"
  )
    .bind(studentId)
    .first();
  if (existing && existing.ended_at) {
    return; // 이미 끝난 평가 실험은 무시 (수정 불가)
  }
  const points = Array.isArray(run.points) ? run.points.slice(0, LIMITS.maxPointsPerRun) : [];
  const saved = await env.DB.prepare(
    `INSERT INTO runs (student_id, mode, round, titrant_conc, indicator, titrant_reason,
       indicator_reason, endpoint_volume, restarted_count, started_at, ended_at)
     VALUES (?, 'eval', 1, ?, ?, ?, ?, ?, 0, ?, ?)
     ON CONFLICT (student_id, mode, round) DO UPDATE SET
       titrant_conc = excluded.titrant_conc,
       indicator = excluded.indicator,
       titrant_reason = excluded.titrant_reason,
       indicator_reason = excluded.indicator_reason,
       endpoint_volume = excluded.endpoint_volume,
       started_at = excluded.started_at,
       ended_at = excluded.ended_at
     RETURNING id`
  )
    .bind(
      studentId,
      numOrNull(run.titrantConc),
      text(run.indicator, 40),
      text(run.titrantReason),
      text(run.indicatorReason),
      numOrNull(run.endpointVolume),
      text(run.startedAt, 40),
      text(run.endedAt, 40)
    )
    .first();
  const stmts = [env.DB.prepare('DELETE FROM run_points WHERE run_id = ?').bind(saved.id)];
  for (const pt of points) {
    const seq = Number(pt?.seq);
    const vol = numOrNull(pt?.volumeMl);
    const ph = numOrNull(pt?.ph);
    if (Number.isInteger(seq) && vol !== null && ph !== null) {
      stmts.push(
        env.DB.prepare('INSERT OR REPLACE INTO run_points (run_id, seq, volume_ml, ph) VALUES (?, ?, ?, ?)')
          .bind(saved.id, seq, vol, ph)
      );
    }
  }
  await env.DB.batch(stmts);
}

// ---------- 교사: 학생 기록 ----------

async function runsWithPoints(env, studentId) {
  const { results: runs } = await env.DB.prepare(
    'SELECT * FROM runs WHERE student_id = ? ORDER BY mode, round'
  )
    .bind(studentId)
    .all();
  for (const run of runs) {
    const { results } = await env.DB.prepare(
      'SELECT seq, volume_ml, ph FROM run_points WHERE run_id = ? ORDER BY seq'
    )
      .bind(run.id)
      .all();
    run.points = results.map((r) => ({ seq: r.seq, volumeMl: r.volume_ml, ph: r.ph }));
  }
  return runs;
}

async function teacherStudent(env, url) {
  const student = await requireStudent(env, url.searchParams.get('id'));
  const [runs, events, chats, subs, ai, comps, assignment] = await Promise.all([
    runsWithPoints(env, student.id),
    env.DB.prepare('SELECT page, action, payload_json, ts FROM events WHERE student_id = ? ORDER BY ts DESC, id DESC LIMIT 300')
      .bind(student.id)
      .all(),
    env.DB.prepare('SELECT page, mode, role, content, ts FROM chats WHERE student_id = ? ORDER BY ts, id').bind(student.id).all(),
    env.DB.prepare('SELECT kind, payload_json, confidence_json, ts FROM submissions WHERE student_id = ?').bind(student.id).all(),
    getAiResultRow(env, student.id),
    env.DB.prepare('SELECT item, mine, ai, decision, reason, ts FROM comparisons WHERE student_id = ? ORDER BY id')
      .bind(student.id)
      .all(),
    getAssignment(env, student.id)
  ]);
  const submissions = {};
  for (const r of subs.results) {
    submissions[r.kind] = {
      payload: JSON.parse(r.payload_json),
      confidence: r.confidence_json ? JSON.parse(r.confidence_json) : null,
      ts: r.ts
    };
  }
  return {
    student,
    runs,
    events: events.results.map((e) => ({ ...e, payload: safeParse(e.payload_json) })),
    chats: chats.results,
    submissions,
    ai_result: ai ? JSON.parse(ai.payload_json) : null,
    comparisons: comps.results,
    eval_assignment: assignment ? { ...assignment, scores: safeParse(assignment.scores_json) } : null
  };
}

function safeParse(text) {
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** 평가 관리(T5): 학생별 시료와 정답, 제출한 해석, 점수 */
async function teacherEval(env) {
  const { results } = await env.DB.prepare(
    `SELECT s.id, s.team_no, s.student_no, a.acid, a.conc, a.sample_volume_ml, a.scores_json, a.comment, a.scored_at,
       r.titrant_conc, r.indicator, r.endpoint_volume, r.ended_at,
       sub.payload_json AS eval_payload, sub.ts AS submitted_at
     FROM students s
     JOIN eval_assignments a ON a.student_id = s.id
     LEFT JOIN runs r ON r.student_id = s.id AND r.mode = 'eval'
     LEFT JOIN submissions sub ON sub.student_id = s.id AND sub.kind = 'eval'
     ORDER BY s.team_no, s.student_no`
  ).all();
  return {
    rows: results.map((r) => ({
      ...r,
      acid_name: ACIDS[r.acid]?.name || r.acid,
      acid_strong: Boolean(ACIDS[r.acid]?.strong),
      // 정답 중화점 부피 = 산의 몰수 / NaOH 농도
      answer_equivalence_ml: r.titrant_conc ? Math.round(((r.conc * r.sample_volume_ml) / r.titrant_conc) * 100) / 100 : null,
      scores: safeParse(r.scores_json),
      eval_payload: safeParse(r.eval_payload)
    }))
  };
}

async function teacherScore(env, body) {
  const student = await requireStudent(env, body.student_id);
  const a = await getAssignment(env, student.id);
  if (!a) {
    throw new HttpError(404, '이 학생은 아직 평가를 시작하지 않았어요.');
  }
  const scores = {};
  for (const [key, value] of Object.entries(body.scores || {})) {
    const n = Number(value);
    if (/^[a-z_]{1,30}$/.test(key) && Number.isInteger(n) && n >= 0 && n <= 5) {
      scores[key] = n;
    }
  }
  await env.DB.prepare(
    "UPDATE eval_assignments SET scores_json = ?, comment = ?, scored_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE student_id = ?"
  )
    .bind(JSON.stringify(scores), text(body.comment, 2000), student.id)
    .run();
  return { ok: true, scores };
}

/** 내보내기(T6)용 전체 기록 */
async function teacherExport(env) {
  const q = (sql) => env.DB.prepare(sql).all().then((r) => r.results);
  const [students, runs, points, events, chats, submissions, comparisons, aiResults, assignments] = await Promise.all([
    q('SELECT * FROM students ORDER BY team_no, student_no'),
    q('SELECT * FROM runs ORDER BY student_id, mode, round'),
    q('SELECT * FROM run_points ORDER BY run_id, seq'),
    q('SELECT * FROM events ORDER BY student_id, ts, id'),
    q('SELECT * FROM chats ORDER BY student_id, ts, id'),
    q('SELECT * FROM submissions ORDER BY student_id, kind'),
    q('SELECT * FROM comparisons ORDER BY student_id, id'),
    q('SELECT * FROM ai_results ORDER BY student_id, id'),
    q('SELECT * FROM eval_assignments ORDER BY student_id')
  ]);
  return { students, runs, points, events, chats, submissions, comparisons, ai_results: aiResults, eval_assignments: assignments };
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
       (SELECT GROUP_CONCAT(sub.kind) FROM submissions sub WHERE sub.student_id = s.id) AS submitted,
       (SELECT COALESCE(SUM(r.restarted_count), 0) FROM runs r WHERE r.student_id = s.id AND r.mode = 'practice') AS restarts,
       (SELECT COUNT(*) FROM runs r WHERE r.student_id = s.id AND r.mode = 'eval' AND r.ended_at IS NOT NULL) AS eval_done
     FROM students s
     ORDER BY s.team_no, s.student_no`
  ).all();
  return { students: results };
}

async function seedDemo(env) {
  const settings = await getSettings(env);
  return seedDemoData(env, settings, { buildCurve, registerStudent: (b) => registerStudent(env, b) });
}

async function resetAll(env, body) {
  if (body.confirm !== '모든 기록 지우기') {
    throw new HttpError(400, '확인 문구가 필요해요.');
  }
  await env.DB.batch(
    ['run_points', 'runs', 'events', 'chats', 'submissions', 'ai_results', 'comparisons', 'eval_assignments', 'students'].map(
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

  if (method === 'POST' && pathname === '/api/ai/chat') {
    return aiChat(env, await readJson(request));
  }
  if (method === 'POST' && pathname === '/api/ai/compare') {
    return aiCompare(env, await readJson(request));
  }
  if (method === 'GET' && pathname === '/api/student/ai-result') {
    return getOwnAiResult(env, url);
  }

  if (method === 'POST' && pathname === '/api/eval/start') {
    return evalStart(env, await readJson(request));
  }
  if (method === 'GET' && pathname === '/api/eval/curve') {
    return evalCurve(env, url);
  }

  if (method === 'GET' && pathname === '/api/teacher/student') {
    return teacherStudent(env, url);
  }
  if (method === 'GET' && pathname === '/api/teacher/eval') {
    return teacherEval(env);
  }
  if (method === 'PUT' && pathname === '/api/teacher/eval-score') {
    return teacherScore(env, await readJson(request));
  }
  if (method === 'GET' && pathname === '/api/teacher/export') {
    return teacherExport(env);
  }
  if (method === 'POST' && pathname === '/api/teacher/demo') {
    return seedDemo(env);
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
