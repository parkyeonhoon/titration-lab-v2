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
