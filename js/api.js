/**
 * Worker 호출과 자동 저장(동기화)
 * - workerUrl이 비어 있으면 서버 없이 동작한다 (apiEnabled() === false).
 * - 학생 기록은 브라우저에 먼저 저장하고, 잠시 뒤 서버로 보낸다.
 */
import { CONFIG } from './config.js';

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function apiEnabled() {
  return Boolean(CONFIG.workerUrl);
}

async function request(method, path, body, { keepalive = false } = {}) {
  const base = CONFIG.workerUrl.replace(/\/$/, '');
  let res;
  try {
    res = await fetch(`${base}${path}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      keepalive
    });
  } catch {
    throw new ApiError(0, '서버에 연결할 수 없어요. 인터넷 연결을 확인해 주세요.');
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    throw new ApiError(res.status, data?.error || '서버에서 문제가 생겼어요.');
  }
  return data;
}

export const api = {
  settings: () => request('GET', '/api/settings'),
  register: (teamNo, studentNo) => request('POST', '/api/students', { team_no: teamNo, student_no: studentNo }),
  curve: (titrant) => request('GET', `/api/curve?titrant=${encodeURIComponent(titrant)}`),
  sync: (payload, opts) => request('POST', '/api/student/sync', payload, opts),
  submit: (payload) => request('POST', '/api/student/submit', payload),
  submissions: (studentId) => request('GET', `/api/student/submissions?student_id=${studentId}`),
  aiChat: (payload) => request('POST', '/api/ai/chat', payload),
  aiCompare: (studentId) => request('POST', '/api/ai/compare', { student_id: studentId }),
  aiResult: (studentId) => request('GET', `/api/student/ai-result?student_id=${studentId}`),
  evalStart: (studentId) => request('POST', '/api/eval/start', { student_id: studentId }),
  evalCurve: (studentId, titrant) =>
    request('GET', `/api/eval/curve?student_id=${studentId}&titrant=${encodeURIComponent(titrant)}`),

  teacherSettings: () => request('GET', '/api/teacher/settings'),
  updateTeacherSettings: (patch) => request('PUT', '/api/teacher/settings', patch),
  teacherOverview: () => request('GET', '/api/teacher/overview'),
  teacherStudent: (id) => request('GET', `/api/teacher/student?id=${id}`),
  teacherEval: () => request('GET', '/api/teacher/eval'),
  saveEvalScore: (studentId, scores, comment) =>
    request('PUT', '/api/teacher/eval-score', { student_id: studentId, scores, comment }),
  teacherExport: () => request('GET', '/api/teacher/export'),
  seedDemo: () => request('POST', '/api/teacher/demo', {}),
  resetAll: () => request('POST', '/api/teacher/reset', { confirm: '모든 기록 지우기' })
};

// ---------- 저장 상태 표시 ----------

let syncStatus = 'idle'; // idle | pending | saving | saved | error

export function getSyncStatus() {
  return syncStatus;
}

function setSyncStatus(next) {
  syncStatus = next;
  window.dispatchEvent(new CustomEvent('sync-status', { detail: next }));
}

// ---------- 자동 저장 ----------

let syncTimer = null;
let syncRunning = false;
let syncAgain = false;
let syncSource = null; // () => { studentId, state, syncedEvents, confirmedKinds, markEvents, markKind }

/** state.js가 저장할 데이터를 꺼내는 함수를 등록한다. */
export function registerSyncSource(fn) {
  syncSource = fn;
}

export function scheduleSync(delayMs = 1200) {
  if (!apiEnabled() || !syncSource) {
    return;
  }
  setSyncStatus('pending');
  clearTimeout(syncTimer);
  syncTimer = setTimeout(runSync, delayMs);
}

function buildRuns(state) {
  const runs = buildPracticeRuns(state);
  const ev = state.eval;
  if (ev && ev.started && ev.titrantConc) {
    runs.push({
      mode: 'eval',
      round: 1,
      titrantConc: ev.titrantConc,
      indicator: ev.indicator,
      titrantReason: ev.titrantReason,
      indicatorReason: ev.indicatorReason,
      endpointVolume: ev.endpointVolume,
      startedAt: ev.startedAt,
      endedAt: ev.endedAt,
      points: ev.points
    });
  }
  return runs;
}

function buildPracticeRuns(state) {
  return (state.rounds || [])
    .filter(Boolean)
    .map((r) => ({
      mode: 'practice',
      round: r.round,
      titrantConc: r.titrantConc,
      indicator: r.indicator,
      titrantReason: r.titrantReason,
      indicatorReason: r.indicatorReason,
      endpointVolume: r.endpointVolume,
      restartedCount: r.restartedCount,
      startedAt: r.startedAt,
      endedAt: r.completed ? r.endedAt : null,
      points: r.points
    }));
}

async function runSync({ keepalive = false } = {}) {
  if (syncRunning) {
    syncAgain = true;
    return;
  }
  const src = syncSource && syncSource();
  if (!src || !src.studentId) {
    setSyncStatus('idle');
    return;
  }
  syncRunning = true;
  setSyncStatus('saving');
  try {
    const events = src.state.events.slice(src.syncedEvents);
    await api.sync({ student_id: src.studentId, runs: buildRuns(src.state), events }, { keepalive });
    src.markEvents(src.syncedEvents + events.length);

    // 제출본: 브라우저에서 잠갔지만 서버에 아직 없는 것을 보낸다.
    const pending = [];
    const s4 = src.state.stage4Submission;
    if (s4 && s4.locked && !src.confirmedKinds.includes('interpretation')) {
      pending.push({ kind: 'interpretation', payload: s4.payload, confidence: s4.payload?.confidence || null });
    }
    const fin = src.state.finalSubmission;
    if (fin && fin.locked && !src.confirmedKinds.includes('final')) {
      pending.push({ kind: 'final', payload: fin.payload, confidence: fin.payload?.confidence || null });
    }
    const evs = src.state.evalSubmission;
    if (evs && evs.locked && !src.confirmedKinds.includes('eval')) {
      pending.push({ kind: 'eval', payload: evs.payload, confidence: null });
    }
    for (const sub of pending) {
      try {
        await api.submit({ student_id: src.studentId, ...sub });
      } catch (err) {
        if (err.status !== 409 || !/이미 제출/.test(err.message)) {
          throw err;
        }
      }
      src.markKind(sub.kind);
    }
    setSyncStatus('saved');
  } catch (err) {
    console.warn('[sync]', err.message);
    setSyncStatus('error');
    clearTimeout(syncTimer);
    syncTimer = setTimeout(runSync, 10000); // 10초 뒤 다시 시도
  } finally {
    syncRunning = false;
    if (syncAgain) {
      syncAgain = false;
      scheduleSync(300);
    }
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    if (syncStatus === 'pending' || syncStatus === 'error') {
      clearTimeout(syncTimer);
      runSync({ keepalive: true });
    }
  });
}
