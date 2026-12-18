/**
 * 페이지 이동 규칙, 4차시 입력 검증, 제출 잠금 순수 로직
 */

export function createInitialStage4() {
  return {
    selectedRound: null,
    selectedRoundReason: '',
    selectedPointSeqs: [],
    graph: {
      xLabel: '',
      xMin: '',
      xMax: '',
      xStep: '',
      yLabel: '',
      yMin: '',
      yMax: '',
      yStep: '',
      connectCurve: false,
      eqPoint: null,
      halfEqPoint: null
    },
    interpretation: {
      acidStrength: null,
      acidStrengthReason: '',
      concentrationM: '',
      concentrationProcess: '',
      recommendedIndicator: null,
      recommendedIndicatorReason: '',
      chosenIndicatorAppropriate: null,
      chosenIndicatorAppropriateReason: ''
    },
    confidence: {
      strength: null,
      concentration: null,
      indicator: null
    },
    submitted: false,
    submittedAt: null
  };
}

export function createInitialState() {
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
    stage4: createInitialStage4(),
    stage4Submission: null,
    stage5: createInitialStage5(),
    finalSubmission: null,
    reflection: { answers: {}, savedAt: null },
    eval: createInitialEval(),
    evalSubmission: null,
    events: []
  };
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export function isStage4Locked(state) {
  return Boolean(state && state.stage4Submission && state.stage4Submission.locked);
}

// 페이지별 차시 (차시 잠금에 사용)
export const PAGE_STAGE = {
  '#/p/0': 0, '#/p/1': 1, '#/p/2': 2,
  '#/p/3': 3, '#/p/4': 3, '#/p/5': 3, '#/p/6': 3, '#/p/7': 3, '#/p/8': 3,
  '#/p/9': 4, '#/p/10': 4, '#/p/11': 4, '#/p/12': 4, '#/p/13': 4,
  '#/p/14': 5, '#/p/15': 5, '#/p/16': 5, '#/p/17': 5,
  '#/p/18': 6,
  '#/e/0': 7, '#/e/1': 7, '#/e/2': 7, '#/e/3': 7, '#/e/4': 7
};

export const TEACHER_LOCK_REASON = '선생님이 아직 열지 않은 단계예요';

/**
 * 현재 상태에서 특정 해시 경로 접근이 가능한지 검사한다.
 * @param {object} state
 * @param {string} hash
 * @param {object|null} settings 학생용 서버 설정 (없으면 서버 없이 연습 중이라 모두 열림)
 * @returns {{ allowed: boolean, reason?: string, redirectTo?: string, teacherLock?: boolean }}
 */
export function canAccessStudentRoute(state, hash, settings = null) {
  const stage = PAGE_STAGE[hash];
  if (settings && stage !== undefined && stage > 0) {
    if (stage === 7) {
      if (!settings.eval_open) {
        return { allowed: false, teacherLock: true, reason: `${TEACHER_LOCK_REASON}. 평가는 선생님이 평가 모드를 열면 시작할 수 있어요.` };
      }
    } else if (stage === 6) {
      if (!settings.reflection_open) {
        return { allowed: false, teacherLock: true, reason: `${TEACHER_LOCK_REASON}. 성찰은 선생님이 열어 줄 때 할 수 있어요.` };
      }
    } else if (stage > Number(settings.open_stage || 0)) {
      return { allowed: false, teacherLock: true, reason: `${TEACHER_LOCK_REASON}. (${stage}차시)` };
    }
  }

  const stage5Hashes = new Set(['#/p/14', '#/p/15', '#/p/16', '#/p/17']);
  if (stage5Hashes.has(hash) && !isStage4Locked(state)) {
    return {
      allowed: false,
      reason: '4차시(13번)를 먼저 제출해야 5차시로 갈 수 있어요.',
      redirectTo: '#/p/13'
    };
  }
  return { allowed: true };
}

/**
 * 숫자 문자열인지 검사한다. (공백만 있거나 NaN, Infinity면 유효하지 않음)
 */
export function parseStrictNumber(raw) {
  const text = String(raw ?? '').trim();
  if (!text) {
    return { empty: true, valid: false, value: null };
  }
  const num = Number(text);
  if (!Number.isFinite(num)) {
    return { empty: false, valid: false, value: null, error: '숫자를 입력해 주세요.' };
  }
  return { empty: false, valid: true, value: num };
}

/**
 * 10번에서 선택한 점들을 부피 오름차순으로 돌려준다.
 */
export function getSelectedPoints(state, stage4Override = null) {
  const s4 = stage4Override || state?.stage4;
  if (!s4 || !s4.selectedRound || !Array.isArray(state?.rounds)) {
    return [];
  }
  const round = state.rounds.find((r) => r && r.round === s4.selectedRound);
  if (!round || !Array.isArray(round.points)) {
    return [];
  }
  const seqSet = new Set(Array.isArray(s4.selectedPointSeqs) ? s4.selectedPointSeqs : []);
  return round.points
    .filter((pt) => seqSet.has(pt.seq))
    .slice()
    .sort((a, b) => (a.volumeMl - b.volumeMl) || (a.seq - b.seq));
}

/**
 * 10번 점 선택 개수 검증 (5개 이상 필요)
 */
export function validatePage10Selection(state) {
  const points = getSelectedPoints(state);
  if (points.length < 5) {
    return {
      valid: false,
      count: points.length,
      reason: '그래프를 그리려면 점을 5개 이상 골라 주세요'
    };
  }
  return { valid: true, count: points.length, reason: '' };
}

/**
 * 11번 그래프 축 설정 유효성 검사
 */
export function validateGraphAxes(graph) {
  const xLabel = String(graph?.xLabel ?? '').trim();
  const yLabel = String(graph?.yLabel ?? '').trim();
  if (!xLabel || !yLabel) {
    return { valid: false, error: '가로축과 세로축 이름을 모두 입력해 주세요.' };
  }

  const xMin = parseStrictNumber(graph.xMin);
  const xMax = parseStrictNumber(graph.xMax);
  const xStep = parseStrictNumber(graph.xStep);
  const yMin = parseStrictNumber(graph.yMin);
  const yMax = parseStrictNumber(graph.yMax);
  const yStep = parseStrictNumber(graph.yStep);

  if (!xMin.valid || !xMax.valid || !xStep.valid || !yMin.valid || !yMax.valid || !yStep.valid) {
    return { valid: false, error: '최솟값, 최댓값, 눈금 간격을 모두 숫자로 입력해 주세요.' };
  }
  if (xMin.value >= xMax.value || yMin.value >= yMax.value) {
    return { valid: false, error: '최댓값은 최솟값보다 커야 해요.' };
  }
  if (xStep.value <= 0 || yStep.value <= 0) {
    return { valid: false, error: '눈금 간격은 0보다 큰 숫자여야 해요.' };
  }
  if ((xMax.value - xMin.value) / xStep.value > 50 || (yMax.value - yMin.value) / yStep.value > 50) {
    return { valid: false, error: '눈금 개수가 너무 많아요(축당 50칸 이하로 설정해 주세요).' };
  }

  return {
    valid: true,
    error: '',
    axes: {
      xLabel,
      xMin: xMin.value,
      xMax: xMax.value,
      xStep: xStep.value,
      yLabel,
      yMin: yMin.value,
      yMax: yMax.value,
      yStep: yStep.value
    }
  };
}

export function getSelectedRoundObj(state) {
  const roundNum = state?.stage4?.selectedRound;
  if (!roundNum || !Array.isArray(state?.rounds)) {
    return null;
  }
  return state.rounds.find((r) => r && r.round === roundNum) || null;
}

/**
 * 12번 해석 쓰기 필수 항목 검사
 */
export function validateInterpretation(state) {
  const interp = state?.stage4?.interpretation || {};
  if (!interp.acidStrength) {
    return { valid: false, reason: '산의 세기(강산/약산)를 골라 주세요.' };
  }
  if (!String(interp.acidStrengthReason || '').trim()) {
    return { valid: false, reason: '산의 세기를 판단한 근거를 적어 주세요.' };
  }

  const concRes = parseStrictNumber(interp.concentrationM);
  if (!concRes.valid || concRes.value <= 0) {
    return { valid: false, reason: '계산한 농도 값(M)을 0보다 큰 숫자로 적어 주세요.' };
  }
  if (!String(interp.concentrationProcess || '').trim()) {
    return { valid: false, reason: '농도 계산 과정을 적어 주세요.' };
  }

  if (!interp.recommendedIndicator) {
    return { valid: false, reason: '적절한 지시약을 골라 주세요.' };
  }
  if (!String(interp.recommendedIndicatorReason || '').trim()) {
    return { valid: false, reason: '적절한 지시약을 고른 근거를 적어 주세요.' };
  }

  const selectedRound = getSelectedRoundObj(state);
  const usedIndicator = selectedRound && selectedRound.indicator && selectedRound.indicator !== 'none';
  if (usedIndicator) {
    if (!interp.chosenIndicatorAppropriate) {
      return { valid: false, reason: '3차시에 고른 지시약이 적절했는지 선택해 주세요.' };
    }
    if (!String(interp.chosenIndicatorAppropriateReason || '').trim()) {
      return { valid: false, reason: '3차시에 고른 지시약이 적절했는지에 대한 이유를 적어 주세요.' };
    }
  }

  return { valid: true, reason: '' };
}

/**
 * 13번 제출 가능 여부 전체 검사
 */
export function validateStage4ReadyForSubmit(state) {
  const s4 = state?.stage4;
  if (!s4) {
    return { valid: false, reason: '4차시 기록이 없습니다.' };
  }
  if (!s4.selectedRound || !String(s4.selectedRoundReason || '').trim()) {
    return { valid: false, reason: '9번에서 해석에 사용할 회차와 이유를 먼저 작성해 주세요.' };
  }

  const pointCheck = validatePage10Selection(state);
  if (!pointCheck.valid) {
    return { valid: false, reason: pointCheck.reason };
  }

  const axesRes = validateGraphAxes(s4.graph);
  if (!axesRes.valid || !s4.graph.connectCurve || !s4.graph.eqPoint || !s4.graph.halfEqPoint) {
    return { valid: false, reason: '11번에서 그래프 축 설정, 곡선 잇기, 중화점·반당량점 표시를 마쳐 주세요.' };
  }

  const interpRes = validateInterpretation(state);
  if (!interpRes.valid) {
    return { valid: false, reason: `12번 해석 쓰기를 마쳐 주세요: ${interpRes.reason}` };
  }

  const conf = s4.confidence || {};
  const validScore = (v) => Number.isInteger(v) && v >= 1 && v <= 5;
  if (!validScore(conf.strength) || !validScore(conf.concentration) || !validScore(conf.indicator)) {
    return { valid: false, reason: '산의 세기, 농도, 지시약 판단별 확신도(1~5)를 모두 골라 주세요.' };
  }

  return { valid: true, reason: '' };
}

/**
 * 제출 잠금 확인 후 4차시 초안을 수정한다. 제출 후에는 변경을 차단한다.
 */
export function mutateStage4(state, updater) {
  if (isStage4Locked(state)) {
    return { ok: false, error: '이미 제출한 4차시 기록은 수정할 수 없습니다.' };
  }
  updater(state.stage4);
  return { ok: true };
}

/**
 * 13번 4차시 해석을 최종 제출하고 수정 불가 스냅샷으로 잠근다.
 */
export function submitStage4(state, submittedAt = new Date().toISOString()) {
  if (isStage4Locked(state)) {
    return { ok: false, error: '이미 제출한 4차시 기록은 다시 제출하거나 수정할 수 없습니다.' };
  }

  const check = validateStage4ReadyForSubmit(state);
  if (!check.valid) {
    return { ok: false, error: check.reason };
  }

  state.stage4.submitted = true;
  state.stage4.submittedAt = submittedAt;
  state.stage4Submission = {
    kind: 'interpretation',
    locked: true,
    submittedAt,
    payload: deepClone(state.stage4)
  };

  return { ok: true, submission: state.stage4Submission };
}

// ---------- 5차시 (비교 모드) ----------

export const COMPARE_ITEMS = [
  { id: 'equivalence', label: '중화점 부피' },
  { id: 'strength', label: '산의 세기' },
  { id: 'concentration', label: '미지 산의 농도' },
  { id: 'indicator', label: '적절한 지시약' }
];

export function createInitialStage5() {
  return {
    aiResult: null,
    aiResultTs: null,
    differences: {},
    decisions: {},
    final: {
      acidStrength: null,
      acidStrengthReason: '',
      concentrationM: '',
      concentrationReason: '',
      indicator: null,
      indicatorReason: '',
      reflection: ''
    }
  };
}

export function isFinalLocked(state) {
  return Boolean(state && state.finalSubmission && state.finalSubmission.locked);
}

/**
 * 항목별 "내 결과"와 "AI 결과"를 화면에 보여 줄 값으로 만든다.
 * 내 결과는 13번 제출본(바뀌지 않는 원본)에서만 가져온다.
 * @returns {Array<{ id: string, label: string, mine: any, ai: any, mineText: string, aiText: string }>}
 */
export function buildComparisonRows(state, indicatorNames = {}) {
  const sub = state?.stage4Submission?.payload || {};
  const interp = sub.interpretation || {};
  const ai = state?.stage5?.aiResult || {};
  const strengthText = (v) => (v === 'strong' ? '강산' : v === 'weak' ? '약산' : '—');
  const numText = (v, unit, digits) => {
    const n = Number(v);
    return v === null || v === undefined || v === '' || !Number.isFinite(n) ? '—' : `${n.toFixed(digits)} ${unit}`;
  };
  const indText = (v) => indicatorNames[v] || '—';
  const mineEq = sub.graph?.eqPoint?.volumeMl ?? null;

  return [
    { id: 'equivalence', label: '중화점 부피', mine: mineEq, ai: ai.equivalence_volume_ml ?? null,
      mineText: numText(mineEq, 'mL', 2), aiText: numText(ai.equivalence_volume_ml, 'mL', 2) },
    { id: 'strength', label: '산의 세기', mine: interp.acidStrength ?? null, ai: ai.acid_strength ?? null,
      mineText: strengthText(interp.acidStrength), aiText: strengthText(ai.acid_strength) },
    { id: 'concentration', label: '미지 산의 농도', mine: interp.concentrationM ?? null, ai: ai.concentration_m ?? null,
      mineText: numText(interp.concentrationM, 'M', 3), aiText: numText(ai.concentration_m, 'M', 3) },
    { id: 'indicator', label: '적절한 지시약', mine: interp.recommendedIndicator ?? null, ai: ai.recommended_indicator ?? null,
      mineText: indText(interp.recommendedIndicator), aiText: indText(ai.recommended_indicator) }
  ];
}

export function validateDifferences(state) {
  const diffs = state?.stage5?.differences || {};
  const missing = COMPARE_ITEMS.filter((it) => diffs[it.id] !== 'same' && diffs[it.id] !== 'different');
  return missing.length
    ? { valid: false, reason: `모든 항목에서 같은지 다른지 골라 주세요. (남은 항목: ${missing.map((m) => m.label).join(', ')})` }
    : { valid: true, reason: '' };
}

export function validateDecisions(state) {
  const decisions = state?.stage5?.decisions || {};
  for (const it of COMPARE_ITEMS) {
    const d = decisions[it.id];
    if (!d || (d.decision !== 'accept' && d.decision !== 'reject')) {
      return { valid: false, reason: `'${it.label}'에서 받아들일지 말지 골라 주세요.` };
    }
    if (!String(d.reason || '').trim()) {
      return { valid: false, reason: `'${it.label}' 결정의 근거를 적어 주세요.` };
    }
  }
  return { valid: true, reason: '' };
}

export function validateFinal(state) {
  const f = state?.stage5?.final || {};
  if (!f.acidStrength || !String(f.acidStrengthReason || '').trim()) {
    return { valid: false, reason: '최종 산의 세기와 근거를 적어 주세요.' };
  }
  const conc = parseStrictNumber(f.concentrationM);
  if (!conc.valid || conc.value <= 0) {
    return { valid: false, reason: '최종 농도 값(M)을 0보다 큰 숫자로 적어 주세요.' };
  }
  if (!String(f.concentrationReason || '').trim()) {
    return { valid: false, reason: '최종 농도의 근거를 적어 주세요.' };
  }
  if (!f.indicator || !String(f.indicatorReason || '').trim()) {
    return { valid: false, reason: '최종 지시약과 근거를 적어 주세요.' };
  }
  if (!String(f.reflection || '').trim()) {
    return { valid: false, reason: '한 줄 성찰을 적어 주세요.' };
  }
  return { valid: true, reason: '' };
}

/** 17번 최종 제출. 13번 제출본은 건드리지 않고 따로 잠근다. */
export function submitFinal(state, indicatorNames = {}, submittedAt = new Date().toISOString()) {
  if (!isStage4Locked(state)) {
    return { ok: false, error: '4차시 해석(13번)을 먼저 제출해야 해요.' };
  }
  if (isFinalLocked(state)) {
    return { ok: false, error: '이미 제출한 최종 해석은 다시 제출하거나 수정할 수 없습니다.' };
  }
  for (const check of [validateDifferences(state), validateDecisions(state), validateFinal(state)]) {
    if (!check.valid) {
      return { ok: false, error: check.reason };
    }
  }
  const rows = buildComparisonRows(state, indicatorNames);
  const comparisons = rows.map((row) => ({
    item: row.id,
    mine: row.mineText,
    ai: row.aiText,
    same: state.stage5.differences[row.id] === 'same',
    decision: state.stage5.decisions[row.id].decision,
    reason: state.stage5.decisions[row.id].reason
  }));
  state.finalSubmission = {
    kind: 'final',
    locked: true,
    submittedAt,
    payload: deepClone({ final: state.stage5.final, comparisons, aiResult: state.stage5.aiResult, submittedAt })
  };
  return { ok: true, submission: state.finalSubmission };
}


// ---------- 7차시 평가 모드 (실험은 딱 1회) ----------

export function createInitialEval() {
  return {
    started: false,
    sampleVolumeMl: null,
    titrantConc: null,
    titrantReason: '',
    indicator: null,
    indicatorReason: '',
    points: [],
    endpointVolume: null,
    startedAt: null,
    endedAt: null,
    selectedSeqs: [],
    eqPoint: null,
    halfEqPoint: null,
    interpretation: {
      acidStrength: null,
      acidStrengthReason: '',
      concentrationM: '',
      concentrationProcess: '',
      recommendedIndicator: null,
      recommendedIndicatorReason: ''
    }
  };
}

export function isEvalRunEnded(state) {
  return Boolean(state?.eval?.endedAt);
}

export function isEvalSubmitted(state) {
  return Boolean(state?.evalSubmission?.locked);
}

/** E1: 실험을 시작한 뒤에는 시약을 바꿀 수 없다. */
export function canChangeEvalReagents(state) {
  return Boolean(state?.eval?.started) && (state.eval.points || []).length === 0 && !isEvalRunEnded(state);
}

export function validateEvalSetup(state) {
  const ev = state?.eval || {};
  if (!ev.titrantConc || !String(ev.titrantReason || '').trim()) {
    return { valid: false, reason: '표준 용액 농도와 고른 이유를 적어 주세요.' };
  }
  if (!ev.indicator || !String(ev.indicatorReason || '').trim()) {
    return { valid: false, reason: '지시약과 고른 이유를 적어 주세요.' };
  }
  return { valid: true, reason: '' };
}

/** E2: 끝낸 실험에는 더 넣을 수 없다 (다시 하기 없음). */
export function canAddEvalTitrant(state) {
  return Boolean(state?.eval?.started) && !isEvalRunEnded(state);
}

export function endEvalRun(state, endedAt = new Date().toISOString()) {
  if (isEvalRunEnded(state)) {
    return { ok: false, error: '평가 실험은 한 번만 할 수 있어요. 이미 끝냈어요.' };
  }
  if (state.eval.endpointVolume === null || state.eval.endpointVolume === undefined) {
    return { ok: false, error: '[종말점 표시]를 먼저 눌러 주세요.' };
  }
  state.eval.endedAt = endedAt;
  return { ok: true };
}

export function validateEvalAnalysis(state) {
  const ev = state?.eval || {};
  if ((ev.selectedSeqs || []).length < 5) {
    return { valid: false, reason: '그래프에 쓸 점을 5개 이상 골라 주세요.' };
  }
  if (!ev.eqPoint || !ev.halfEqPoint) {
    return { valid: false, reason: '그래프에 중화점과 반당량점을 표시해 주세요.' };
  }
  return { valid: true, reason: '' };
}

export function validateEvalInterpretation(state) {
  const it = state?.eval?.interpretation || {};
  if (!it.acidStrength || !String(it.acidStrengthReason || '').trim()) {
    return { valid: false, reason: '산의 세기와 근거를 적어 주세요.' };
  }
  const c = parseStrictNumber(it.concentrationM);
  if (!c.valid || c.value <= 0 || !String(it.concentrationProcess || '').trim()) {
    return { valid: false, reason: '농도 값(M)과 계산 과정을 적어 주세요.' };
  }
  if (!it.recommendedIndicator || !String(it.recommendedIndicatorReason || '').trim()) {
    return { valid: false, reason: '적절한 지시약과 근거를 적어 주세요.' };
  }
  return { valid: true, reason: '' };
}

export function submitEval(state, submittedAt = new Date().toISOString()) {
  if (isEvalSubmitted(state)) {
    return { ok: false, error: '이미 제출한 평가는 다시 제출하거나 수정할 수 없어요.' };
  }
  if (!isEvalRunEnded(state)) {
    return { ok: false, error: '평가 실험(E2)을 먼저 끝내 주세요.' };
  }
  for (const check of [validateEvalSetup(state), validateEvalAnalysis(state), validateEvalInterpretation(state)]) {
    if (!check.valid) {
      return { ok: false, error: check.reason };
    }
  }
  const ev = state.eval;
  state.evalSubmission = {
    kind: 'eval',
    locked: true,
    submittedAt,
    payload: deepClone({
      titrantConc: ev.titrantConc,
      indicator: ev.indicator,
      endpointVolume: ev.endpointVolume,
      selectedSeqs: ev.selectedSeqs,
      eqPoint: ev.eqPoint,
      halfEqPoint: ev.halfEqPoint,
      interpretation: ev.interpretation,
      submittedAt
    })
  };
  return { ok: true, submission: state.evalSubmission };
}
