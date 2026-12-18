import { CONFIG } from './config.js';
import { calculatePH, applyPhMeasurementError } from './chem.js';
import {
  createInitialState,
  createInitialStage4,
  createInitialStage5,
  createInitialEval
} from './flow.js';
import { api, apiEnabled, registerSyncSource, scheduleSync } from './api.js';

const KEY_PREFIX = 'titration_lab_v2';
const IDENTITY_KEY = `${KEY_PREFIX}_identity`;
const SETTINGS_KEY = `${KEY_PREFIX}_settings`;

// ---------- 이름표 ----------

/** @returns {{ teamNo: number, studentNo: number, studentId: number|null } | null} */
export function getIdentity() {
  try {
    const raw = window.localStorage.getItem(IDENTITY_KEY);
    const id = raw ? JSON.parse(raw) : null;
    if (id && Number.isInteger(id.teamNo) && Number.isInteger(id.studentNo)) {
      return id;
    }
  } catch {
    // 무시
  }
  return null;
}

export function setIdentity(identity) {
  window.localStorage.setItem(IDENTITY_KEY, JSON.stringify(identity));
}

function identityTag() {
  const id = getIdentity();
  return id ? `${id.teamNo}-${id.studentNo}` : 'guest';
}

function stateKey() {
  return `${KEY_PREFIX}_state_${identityTag()}`;
}

function syncedEventsKey() {
  return `${KEY_PREFIX}_synced_events_${identityTag()}`;
}

export function chatStorageKey() {
  return `${KEY_PREFIX}_chat_${identityTag()}`;
}

function confirmedKindsKey() {
  return `${KEY_PREFIX}_confirmed_${identityTag()}`;
}

// ---------- 서버 설정 (학생용: 정답 없음) ----------

export function getCachedSettings() {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

const curveCache = new Map(); // titrant -> { phs, stepMl }  (평가용은 'eval:' 접두어)

/** 서버에서 최신 설정을 받아 온다. 설정이 바뀌었으면 pH 표를 버린다. */
export async function refreshSettings() {
  if (!apiEnabled()) {
    return null;
  }
  const { settings } = await api.settings();
  const prev = getCachedSettings();
  if (!prev || prev.updated_at !== settings.updated_at) {
    curveCache.clear();
  }
  window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  return settings;
}

/** 3번·6번 페이지에서 보여 줄 시료 정보 (정체와 농도는 없음) */
export function getSampleInfo() {
  if (apiEnabled()) {
    const s = getCachedSettings();
    return {
      label: CONFIG.sampleLabel,
      volumeMl: s ? Number(s.sample_volume_ml) : null,
      errorMode: s ? Boolean(s.error_mode) : false
    };
  }
  return {
    label: CONFIG.sampleLabel,
    volumeMl: CONFIG.offlineSample.volumeMl,
    errorMode: CONFIG.offlineSample.errorMode
  };
}

/** 실험대에 들어가기 전에 고른 농도의 pH 표를 준비한다. */
export async function prepareCurve(titrantConc) {
  if (!apiEnabled() || !titrantConc) {
    return;
  }
  await refreshSettings();
  const key = String(titrantConc);
  if (curveCache.has(key)) {
    return;
  }
  const data = await api.curve(titrantConc);
  curveCache.set(key, { phs: data.phs, stepMl: data.step_ml });
}

/** 넣은 부피에서의 실제 pH (측정 오차 적용 전). 서버 연결 시에는 서버의 pH 표를 쓴다. */
export function exactPhAt(titrantConc, volumeMl) {
  if (apiEnabled()) {
    const curve = curveCache.get(String(titrantConc));
    if (!curve) {
      throw new Error('pH 표가 준비되지 않았어요.');
    }
    const idx = Math.max(0, Math.min(curve.phs.length - 1, Math.round(volumeMl / curve.stepMl)));
    return curve.phs[idx];
  }
  const sample = CONFIG.offlineSample;
  return calculatePH({
    acidId: sample.acid,
    acidConcM: sample.concM,
    acidVolumeMl: sample.volumeMl,
    titrantConcM: titrantConc,
    titrantVolumeMl: volumeMl
  });
}

/** 평가(E2)용 pH 표: 학생마다 무작위로 배정된 시료라 따로 받는다. */
export async function prepareEvalCurve(titrantConc) {
  const key = `eval:${titrantConc}`;
  if (!apiEnabled() || !titrantConc || curveCache.has(key)) {
    return;
  }
  const identity = getIdentity();
  const data = await api.evalCurve(identity.studentId, titrantConc);
  curveCache.set(key, { phs: data.phs, stepMl: data.step_ml });
}

export function evalPhAt(titrantConc, volumeMl) {
  const curve = curveCache.get(`eval:${titrantConc}`);
  if (!curve) {
    throw new Error('평가용 pH 표가 준비되지 않았어요.');
  }
  const idx = Math.max(0, Math.min(curve.phs.length - 1, Math.round(volumeMl / curve.stepMl)));
  return curve.phs[idx];
}

// ---------- 학생 기록 ----------

export function loadState() {
  try {
    const raw = window.localStorage.getItem(stateKey());
    if (!raw) {
      return createInitialState();
    }
    const parsed = JSON.parse(raw);
    const base = createInitialState();
    const baseS4 = createInitialStage4();
    const parsedS4 = parsed.stage4 || {};

    return {
      ...base,
      ...parsed,
      draft: {
        ...base.draft,
        ...(parsed.draft || {})
      },
      rounds: Array.isArray(parsed.rounds) ? parsed.rounds : [],
      stage4: {
        ...baseS4,
        ...parsedS4,
        selectedPointSeqs: Array.isArray(parsedS4.selectedPointSeqs)
          ? parsedS4.selectedPointSeqs
          : [],
        graph: {
          ...baseS4.graph,
          ...(parsedS4.graph || {})
        },
        interpretation: {
          ...baseS4.interpretation,
          ...(parsedS4.interpretation || {})
        },
        confidence: {
          ...baseS4.confidence,
          ...(parsedS4.confidence || {})
        }
      },
      stage4Submission: parsed.stage4Submission || null,
      stage5: {
        ...createInitialStage5(),
        ...(parsed.stage5 || {}),
        differences: { ...((parsed.stage5 || {}).differences || {}) },
        decisions: { ...((parsed.stage5 || {}).decisions || {}) },
        final: { ...createInitialStage5().final, ...((parsed.stage5 || {}).final || {}) }
      },
      finalSubmission: parsed.finalSubmission || null,
      reflection: { answers: {}, savedAt: null, ...(parsed.reflection || {}) },
      eval: {
        ...createInitialEval(),
        ...(parsed.eval || {}),
        interpretation: { ...createInitialEval().interpretation, ...((parsed.eval || {}).interpretation || {}) }
      },
      evalSubmission: parsed.evalSubmission || null,
      events: Array.isArray(parsed.events) ? parsed.events : []
    };
  } catch {
    return createInitialState();
  }
}

export function saveState(state) {
  window.localStorage.setItem(stateKey(), JSON.stringify(state));
  scheduleSync();
}

function readNumber(key) {
  const n = Number(window.localStorage.getItem(key));
  return Number.isInteger(n) && n >= 0 ? n : 0;
}

if (typeof window !== 'undefined') {
  registerSyncSource(() => {
    const identity = getIdentity();
    if (!identity || !identity.studentId) {
      return null;
    }
    let confirmedKinds = [];
    try {
      confirmedKinds = JSON.parse(window.localStorage.getItem(confirmedKindsKey()) || '[]');
    } catch {
      confirmedKinds = [];
    }
    return {
      studentId: identity.studentId,
      state: loadState(),
      syncedEvents: readNumber(syncedEventsKey()),
      confirmedKinds,
      markEvents: (n) => window.localStorage.setItem(syncedEventsKey(), String(n)),
      markKind: (kind) => {
        if (!confirmedKinds.includes(kind)) {
          confirmedKinds.push(kind);
        }
        window.localStorage.setItem(confirmedKindsKey(), JSON.stringify(confirmedKinds));
      }
    };
  });
}

export function resetPracticeState() {
  const fresh = createInitialState();
  window.localStorage.setItem(stateKey(), JSON.stringify(fresh));
  return fresh;
}

export function recordEvent(state, page, action, payload = {}) {
  state.events.push({
    ts: new Date().toISOString(),
    page,
    action,
    payload
  });
}

function measureInitialPoint(titrantConc) {
  return {
    seq: 0,
    volumeMl: 0,
    ph: applyPhMeasurementError(exactPhAt(titrantConc, 0), getSampleInfo().errorMode)
  };
}

/**
 * 현재 activeRoundIndex에 해당하는 실험 회차를 준비하거나 가져온다.
 * 조건이 바뀐 미완료 회차라면 새 조건에 맞게 반영한다.
 */
export function ensureActiveRound(state) {
  const { titrantConc, titrantReason, indicator, indicatorReason } = state.draft;
  if (!titrantConc || !indicator) {
    return null;
  }

  const idx = state.activeRoundIndex;
  let round = state.rounds[idx];

  if (!round) {
    round = {
      round: idx + 1,
      titrantConc,
      titrantReason,
      indicator,
      indicatorReason,
      startVolumeMl: 0,
      points: [measureInitialPoint(titrantConc)],
      endpointVolume: null,
      restartedCount: 0,
      restartLogs: [],
      completed: false,
      startedAt: new Date().toISOString(),
      endedAt: null
    };
    state.rounds[idx] = round;
    saveState(state);
    return round;
  }

  if (!round.completed) {
    if (round.titrantConc !== titrantConc) {
      round.titrantConc = titrantConc;
      round.points = [measureInitialPoint(titrantConc)];
      round.endpointVolume = null;
    }
    round.titrantReason = titrantReason;
    round.indicator = indicator;
    round.indicatorReason = indicatorReason;
    saveState(state);
  }

  return round;
}

export function getCompletedRounds(state) {
  return state.rounds.filter((r) => r && r.completed);
}
