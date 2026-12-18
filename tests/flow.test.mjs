import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialState,
  isStage4Locked,
  canAccessStudentRoute,
  getSelectedPoints,
  validatePage10Selection,
  validateGraphAxes,
  validateInterpretation,
  mutateStage4,
  submitStage4
} from '../js/flow.js';

function makeCompletedStage3State({ indicator = 'phenolphthalein' } = {}) {
  const state = createInitialState();
  state.rounds = [
    {
      round: 1,
      titrantConc: 0.1,
      titrantReason: '중간 농도',
      indicator,
      indicatorReason: indicator === 'none' ? 'pH 미터로 관찰' : '변색 범위 확인',
      startVolumeMl: 0,
      points: [
        { seq: 0, volumeMl: 0, ph: 2.88 },
        { seq: 1, volumeMl: 5, ph: 4.27 },
        { seq: 2, volumeMl: 10, ph: 4.75 },
        { seq: 3, volumeMl: 15, ph: 5.22 },
        { seq: 4, volumeMl: 20, ph: 8.72 },
        { seq: 5, volumeMl: 25, ph: 12.05 }
      ],
      endpointVolume: 20.0,
      restartedCount: 0,
      restartLogs: [],
      completed: true
    }
  ];
  state.trustedRound = 1;
  state.trustedReason = '1회차가 가장 정확함';
  return state;
}

function fillValidStage4(state, { withIndicatorSelfEval = true } = {}) {
  mutateStage4(state, (s4) => {
    s4.selectedRound = 1;
    s4.selectedRoundReason = '종말점 부근 측정이 촘촘함';
    s4.selectedPointSeqs = [4, 0, 2, 1, 5]; // 역순으로 넣어도 부피 순서로 정렬되는지 확인
    s4.graph = {
      xLabel: '넣은 NaOH 부피 (mL)',
      xMin: '0',
      xMax: '30',
      xStep: '5',
      yLabel: 'pH',
      yMin: '0',
      yMax: '14',
      yStep: '2',
      connectCurve: true,
      eqPoint: { volumeMl: 20.0, ph: 8.72 },
      halfEqPoint: { volumeMl: 10.0, ph: 4.75 }
    };
    s4.interpretation = {
      acidStrength: 'weak',
      acidStrengthReason: '완충 구간이 나타나고 중화점 pH가 7보다 크다.',
      concentrationM: '0.10',
      concentrationProcess: '0.10 M * 20 mL / 20 mL = 0.10 M',
      recommendedIndicator: 'phenolphthalein',
      recommendedIndicatorReason: '중화점 pH(8.72)가 변색 범위에 들어간다.',
      chosenIndicatorAppropriate: withIndicatorSelfEval ? 'yes' : null,
      chosenIndicatorAppropriateReason: withIndicatorSelfEval ? '종말점에서 색이 잘 변했다.' : ''
    };
    s4.confidence = {
      strength: 5,
      concentration: 4,
      indicator: 5
    };
  });
}

test('10번에서 점이 5개 미만이면 다음으로 못 감', () => {
  const state = makeCompletedStage3State();
  mutateStage4(state, (s4) => {
    s4.selectedRound = 1;
    s4.selectedRoundReason = '1회차 선택';
    s4.selectedPointSeqs = [0, 2, 4, 5]; // 4개만 선택
  });

  const check4 = validatePage10Selection(state);
  assert.equal(check4.valid, false);
  assert.equal(check4.count, 4);
  assert.equal(check4.reason, '그래프를 그리려면 점을 5개 이상 골라 주세요');

  mutateStage4(state, (s4) => {
    s4.selectedPointSeqs = [4, 0, 2, 1, 5]; // 5개 선택
  });

  const check5 = validatePage10Selection(state);
  assert.equal(check5.valid, true);
  assert.equal(check5.count, 5);

  const sorted = getSelectedPoints(state);
  assert.deepEqual(
    sorted.map((p) => p.volumeMl),
    [0, 5, 10, 20, 25]
  );
});

test('제출 전에는 5차시(14~17번) 페이지에 진입할 수 없다', () => {
  const state = makeCompletedStage3State();
  assert.equal(isStage4Locked(state), false);

  for (const hash of ['#/p/14', '#/p/15', '#/p/16', '#/p/17']) {
    const access = canAccessStudentRoute(state, hash);
    assert.equal(access.allowed, false, `${hash}는 제출 전 진입 불가여야 함`);
    assert.equal(access.redirectTo, '#/p/13');
  }

  for (const hash of ['#/p/9', '#/p/10', '#/p/11', '#/p/12', '#/p/13']) {
    assert.equal(canAccessStudentRoute(state, hash).allowed, true);
  }
});

test('13번 제출 후에는 14~17번 진입이 열리고, 4차시 기록과 제출본은 수정 불가하다', () => {
  const state = makeCompletedStage3State();
  fillValidStage4(state, { withIndicatorSelfEval: true });

  const submitRes = submitStage4(state, '2026-12-18T05:00:00.000Z');
  assert.equal(submitRes.ok, true);
  assert.equal(isStage4Locked(state), true);

  for (const hash of ['#/p/14', '#/p/15', '#/p/16', '#/p/17']) {
    assert.equal(canAccessStudentRoute(state, hash).allowed, true);
  }

  const editAttempt = mutateStage4(state, (s4) => {
    s4.interpretation.acidStrength = 'strong';
    s4.interpretation.concentrationM = '0.99';
    s4.selectedRound = 2;
    s4.selectedPointSeqs = [0];
  });
  assert.equal(editAttempt.ok, false);
  assert.equal(state.stage4.interpretation.acidStrength, 'weak');
  assert.equal(state.stage4.interpretation.concentrationM, '0.10');
  assert.deepEqual(state.stage4.selectedPointSeqs, [4, 0, 2, 1, 5]);
  assert.equal(state.stage4Submission.payload.interpretation.acidStrength, 'weak');
  assert.equal(state.stage4Submission.payload.selectedRound, 1);

  const secondSubmit = submitStage4(state, '2026-12-18T06:00:00.000Z');
  assert.equal(secondSubmit.ok, false);
  assert.equal(state.stage4Submission.submittedAt, '2026-12-18T05:00:00.000Z');
});

test('11번 축 설정 검증: 최솟값/최댓값/간격 규칙을 확인한다', () => {
  const bad = validateGraphAxes({
    xLabel: '부피',
    xMin: '30',
    xMax: '10',
    xStep: '5',
    yLabel: 'pH',
    yMin: '0',
    yMax: '14',
    yStep: '2'
  });
  assert.equal(bad.valid, false);

  const good = validateGraphAxes({
    xLabel: '부피 (mL)',
    xMin: '0',
    xMax: '30',
    xStep: '5',
    yLabel: 'pH',
    yMin: '0',
    yMax: '14',
    yStep: '2'
  });
  assert.equal(good.valid, true);
});

test('12번 조건부 질문: 3차시에 "필요 없음"을 고른 경우 지시약 적절성 질문 없이 통과한다', () => {
  const stateNoInd = makeCompletedStage3State({ indicator: 'none' });
  fillValidStage4(stateNoInd, { withIndicatorSelfEval: false });
  assert.equal(validateInterpretation(stateNoInd).valid, true);

  const stateWithInd = makeCompletedStage3State({ indicator: 'btb' });
  fillValidStage4(stateWithInd, { withIndicatorSelfEval: false });
  assert.equal(validateInterpretation(stateWithInd).valid, false);
});

// ---------- 5차시 비교 ----------
import {
  createInitialStage5,
  buildComparisonRows,
  validateDifferences,
  validateDecisions,
  submitFinal,
  isFinalLocked
} from '../js/flow.js';

function makeStage5State() {
  const state = createInitialState();
  state.stage4Submission = {
    locked: true,
    submittedAt: '2026-12-18T00:00:00Z',
    payload: {
      graph: { eqPoint: { volumeMl: 20.0, ph: 8.7 } },
      interpretation: { acidStrength: 'weak', concentrationM: '0.1', recommendedIndicator: 'phenolphthalein' }
    }
  };
  state.stage5 = createInitialStage5();
  state.stage5.aiResult = {
    equivalence_volume_ml: 20.5, acid_strength: 'weak', concentration_m: 0.1025, recommended_indicator: 'btb'
  };
  return state;
}

test('비교 표의 내 결과는 13번 제출본에서 가져온다', () => {
  const state = makeStage5State();
  state.stage4.interpretation.acidStrength = 'strong'; // 제출 뒤 초안이 바뀌어도 영향 없음
  const rows = buildComparisonRows(state, { phenolphthalein: '페놀프탈레인', btb: 'BTB' });
  assert.equal(rows.find((r) => r.id === 'strength').mineText, '약산');
  assert.equal(rows.find((r) => r.id === 'indicator').aiText, 'BTB');
  assert.equal(rows.find((r) => r.id === 'equivalence').mineText, '20.00 mL');
});

test('17번은 모든 비교·결정·최종 해석을 마쳐야 제출되고, 13번 원본은 그대로 남는다', () => {
  const state = makeStage5State();
  const original = JSON.stringify(state.stage4Submission);
  assert.equal(submitFinal(state).ok, false);

  for (const id of ['equivalence', 'strength', 'concentration', 'indicator']) {
    state.stage5.differences[id] = 'same';
  }
  assert.equal(validateDifferences(state).valid, true);
  for (const id of ['equivalence', 'strength', 'concentration', 'indicator']) {
    state.stage5.decisions[id] = { decision: 'reject', reason: '' };
  }
  assert.equal(validateDecisions(state).valid, false, '근거가 없으면 안 됨');
  for (const id of ['equivalence', 'strength', 'concentration', 'indicator']) {
    state.stage5.decisions[id].reason = '데이터 근거';
  }
  Object.assign(state.stage5.final, {
    acidStrength: 'weak', acidStrengthReason: '처음 pH', concentrationM: '0.1',
    concentrationReason: '계산', indicator: 'phenolphthalein', indicatorReason: '변색', reflection: '배움'
  });
  const res = submitFinal(state);
  assert.equal(res.ok, true);
  assert.equal(isFinalLocked(state), true);
  assert.equal(res.submission.payload.comparisons.length, 4);
  assert.equal(JSON.stringify(state.stage4Submission), original);
  assert.equal(submitFinal(state).ok, false, '두 번 제출할 수 없음');
});

// ---------- 차시 잠금과 평가 1회 제한 ----------
import {
  createInitialEval,
  canAddEvalTitrant,
  endEvalRun,
  canChangeEvalReagents,
  submitEval
} from '../js/flow.js';

test('차시 잠금: 교사가 연 차시까지만 들어갈 수 있다', () => {
  const state = createInitialState();
  const settings = { open_stage: 3, reflection_open: false, eval_open: false };
  assert.equal(canAccessStudentRoute(state, '#/p/6', settings).allowed, true);
  const blocked = canAccessStudentRoute(state, '#/p/9', settings);
  assert.equal(blocked.allowed, false);
  assert.match(blocked.reason, /선생님이 아직 열지 않은 단계예요/);
  assert.equal(canAccessStudentRoute(state, '#/p/18', { ...settings, open_stage: 7 }).allowed, false, '성찰은 따로 열어야 함');
  assert.equal(canAccessStudentRoute(state, '#/e/0', { ...settings, open_stage: 7 }).allowed, false, '평가는 따로 열어야 함');
  assert.equal(canAccessStudentRoute(state, '#/e/0', { ...settings, eval_open: true }).allowed, true);
  assert.equal(canAccessStudentRoute(state, '#/p/9', null).allowed, true, '서버 없이 연습할 때는 모두 열림');
});

test('평가 실험은 딱 1회: 끝낸 뒤에는 더 넣을 수도, 다시 끝낼 수도 없다', () => {
  const state = createInitialState();
  state.eval = createInitialEval();
  state.eval.started = true;
  state.eval.titrantConc = 0.1;
  state.eval.points = [{ seq: 0, volumeMl: 0, ph: 2.9 }];
  assert.equal(canAddEvalTitrant(state), true);
  assert.equal(endEvalRun(state).ok, false, '종말점 없이 끝낼 수 없음');
  state.eval.points.push({ seq: 1, volumeMl: 1, ph: 3.2 });
  assert.equal(canChangeEvalReagents(state), false, '실험을 시작하면 시약 변경 불가');
  state.eval.endpointVolume = 20.0;
  assert.equal(endEvalRun(state).ok, true);
  assert.equal(canAddEvalTitrant(state), false);
  assert.equal(endEvalRun(state).ok, false);
});

test('평가 제출은 한 번만 되고 이후에는 잠긴다', () => {
  const state = createInitialState();
  state.eval = createInitialEval();
  Object.assign(state.eval, {
    started: true, titrantConc: 0.1, titrantReason: 'a', indicator: 'btb', indicatorReason: 'b',
    points: [0, 1, 2, 3, 4, 5].map((v, i) => ({ seq: i, volumeMl: v, ph: 3 + v })),
    endpointVolume: 5, endedAt: '2026-12-18T00:00:00Z', selectedSeqs: [0, 1, 2, 3, 4],
    eqPoint: { volumeMl: 5, ph: 8 }, halfEqPoint: { volumeMl: 2.5, ph: 4.7 }
  });
  assert.equal(submitEval(state).ok, false, '해석이 비어 있으면 제출 불가');
  Object.assign(state.eval.interpretation, {
    acidStrength: 'weak', acidStrengthReason: 'r', concentrationM: '0.1', concentrationProcess: 'p',
    recommendedIndicator: 'phenolphthalein', recommendedIndicatorReason: 'q'
  });
  assert.equal(submitEval(state).ok, true);
  assert.equal(submitEval(state).ok, false);
});
