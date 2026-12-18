import { CONFIG } from './config.js';
import { calculatePH, applyPhMeasurementError } from './chem.js';

const STORAGE_KEY = 'titration_lab_v2_practice_state';

function createInitialState() {
  return {
    draft: {
      titrantConc: null,
      titrantReason: '',
      indicator: null,
      indicatorReason: ''
    },
    rounds: [],
    activeRoundIndex: 0,
    trustedRound: null,
    trustedReason: '',
    events: []
  };
}

export function loadState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createInitialState();
    }
    const parsed = JSON.parse(raw);
    return {
      ...createInitialState(),
      ...parsed,
      draft: {
        ...createInitialState().draft,
        ...(parsed.draft || {})
      },
      rounds: Array.isArray(parsed.rounds) ? parsed.rounds : [],
      events: Array.isArray(parsed.events) ? parsed.events : []
    };
  } catch {
    return createInitialState();
  }
}

export function saveState(state) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function resetPracticeState() {
  const fresh = createInitialState();
  saveState(fresh);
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
  const sample = CONFIG.demoUnknownSample;
  const exactPh = calculatePH({
    acidId: sample.acid,
    acidConcM: sample.concM,
    acidVolumeMl: sample.volumeMl,
    titrantConcM: titrantConc,
    titrantVolumeMl: 0
  });
  return {
    seq: 0,
    volumeMl: 0,
    ph: applyPhMeasurementError(exactPh, sample.errorMode)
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
