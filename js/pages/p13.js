import { INDICATORS } from '../chem.js';
import {
  isStage4Locked,
  mutateStage4,
  submitStage4,
  getSelectedPoints,
  validateGraphAxes,
  validateStage4ReadyForSubmit,
  getSelectedRoundObj
} from '../flow.js';
import { loadState, saveState, recordEvent } from '../state.js';
import { renderCustomAxisGraph } from '../graph.js';
import { createEl, renderLockedBanner } from '../ui.js';

function renderConfidenceRow(label, currentVal, disabled, onPick) {
  const row = createEl('div', 'confidence-row');
  row.appendChild(createEl('div', 'field-label', label));

  const scale = createEl('div', 'confidence-scale');
  const btns = [];
  for (let score = 1; score <= 5; score += 1) {
    const btn = createEl('button', currentVal === score ? 'btn btn-primary conf-btn' : 'btn conf-btn', String(score));
    btn.type = 'button';
    btn.disabled = disabled;
    btn.addEventListener('click', () => {
      if (disabled) return;
      for (const b of btns) {
        b.className = 'btn conf-btn';
      }
      btn.className = 'btn btn-primary conf-btn';
      onPick(score);
    });
    btns.push(btn);
    scale.appendChild(btn);
  }
  const legend = createEl('div', 'choice-card-sub', '1: 매우 불확실 · 5: 매우 확신');
  row.append(scale, legend);
  return row;
}

export function render({ navigate, updateNextGate }) {
  const state = loadState();
  const locked = isStage4Locked(state);
  const viewData = locked ? state.stage4Submission.payload : state.stage4;

  const card = createEl('section', 'page-card');
  card.append(
    createEl('p', 'page-kicker', '4차시 · 13번 페이지'),
    createEl('h1', 'page-title', '제출'),
    createEl('p', 'page-desc', '각 판단에 대한 확신도(1~5)를 고르고, 지금까지 그린 그래프와 해석을 마지막으로 확인한 뒤 제출하세요.')
  );

  if (locked) {
    card.appendChild(renderLockedBanner(state.stage4Submission.submittedAt));
  }

  // 1. 확신도 1~5
  const confSection = createEl('div', 'section-block');
  confSection.appendChild(createEl('h2', 'section-title', '1. 판단별 확신도 (1~5)'));

  const confGrid = createEl('div', 'lab-panel');
  confGrid.append(
    renderConfidenceRow('산의 세기 판단 확신도', viewData.confidence.strength, locked, (score) => {
      mutateStage4(state, (s4) => { s4.confidence.strength = score; });
      saveState(state);
      refreshSubmitState();
    }),
    renderConfidenceRow('농도 계산 확신도', viewData.confidence.concentration, locked, (score) => {
      mutateStage4(state, (s4) => { s4.confidence.concentration = score; });
      saveState(state);
      refreshSubmitState();
    }),
    renderConfidenceRow('적절한 지시약 판단 확신도', viewData.confidence.indicator, locked, (score) => {
      mutateStage4(state, (s4) => { s4.confidence.indicator = score; });
      saveState(state);
      refreshSubmitState();
    })
  );
  confSection.appendChild(confGrid);
  card.appendChild(confSection);

  // 2. 그래프 & 해석 한눈에 요약
  const summarySection = createEl('div', 'section-block');
  summarySection.appendChild(createEl('h2', 'section-title', '2. 내 그래프와 해석 요약'));

  const axesRes = validateGraphAxes(viewData.graph);
  const validPoints = getSelectedPoints(state, viewData);

  if (axesRes.valid && validPoints.length >= 5) {
    summarySection.appendChild(renderCustomAxisGraph({
      axes: axesRes.axes,
      points: validPoints,
      connectCurve: viewData.graph.connectCurve,
      eqPoint: viewData.graph.eqPoint,
      halfEqPoint: viewData.graph.halfEqPoint
    }));
  } else {
    summarySection.appendChild(createEl('div', 'notice-box', '10~11번의 점 선택 또는 그래프 설정이 아직 완성되지 않았습니다.'));
  }

  const interp = viewData.interpretation;
  const selectedRound = getSelectedRoundObj(state);
  const strengthText = interp.acidStrength === 'strong' ? '강산' : interp.acidStrength === 'weak' ? '약산' : '미입력';
  const recIndText = interp.recommendedIndicator ? (INDICATORS[interp.recommendedIndicator]?.name || '미입력') : '미입력';

  const summaryGrid = createEl('div', 'summary-grid');
  const pairs = [
    ['선택한 회차', viewData.selectedRound ? `${viewData.selectedRound}회차` : '미선택'],
    ['표시한 중화점', viewData.graph.eqPoint ? `${viewData.graph.eqPoint.volumeMl.toFixed(2)} mL (pH ${viewData.graph.eqPoint.ph.toFixed(2)})` : '미표시'],
    ['표시한 반당량점', viewData.graph.halfEqPoint ? `${viewData.graph.halfEqPoint.volumeMl.toFixed(2)} mL (pH ${viewData.graph.halfEqPoint.ph.toFixed(2)})` : '미표시'],
    ['산의 세기', strengthText],
    ['계산한 농도', interp.concentrationM ? `${interp.concentrationM} M` : '미입력'],
    ['적절한 지시약', recIndText]
  ];

  for (const [k, v] of pairs) {
    const item = createEl('div', 'summary-item');
    item.append(createEl('span', 'summary-label', k), createEl('span', 'summary-value', v));
    summaryGrid.appendChild(item);
  }
  summarySection.appendChild(summaryGrid);

  const detailBox = createEl('div', 'lab-panel');
  detailBox.style.marginTop = '14px';
  detailBox.append(
    createEl('p', 'summary-label', '산의 세기 근거'),
    createEl('p', '', interp.acidStrengthReason || '미입력'),
    createEl('p', 'summary-label', '농도 계산 과정'),
    createEl('p', '', interp.concentrationProcess || '미입력'),
    createEl('p', 'summary-label', '적절한 지시약 근거'),
    createEl('p', '', interp.recommendedIndicatorReason || '미입력')
  );
  if (selectedRound && selectedRound.indicator && selectedRound.indicator !== 'none') {
    const selfEvalLabel = interp.chosenIndicatorAppropriate === 'yes'
      ? '적절했다'
      : interp.chosenIndicatorAppropriate === 'no'
        ? '적절하지 않았다'
        : '미선택';
    detailBox.append(
      createEl('p', 'summary-label', `내가 고른 지시약(${INDICATORS[selectedRound.indicator].name}) 평가`),
      createEl('p', '', `${selfEvalLabel} — ${interp.chosenIndicatorAppropriateReason || '이유 미입력'}`)
    );
  }
  summarySection.appendChild(detailBox);
  card.appendChild(summarySection);

  // 3. 제출 버튼 + 화면 안의 확인 상자
  const submitSection = createEl('div', 'section-block');
  const statusNotice = createEl('div', 'notice-box');
  statusNotice.hidden = true;

  const submitBtn = createEl('button', 'btn btn-primary', locked ? '제출 완료됨' : '4차시 해석 제출');
  submitBtn.type = 'button';

  const confirmBox = createEl('div', 'inline-confirm');
  confirmBox.hidden = true;
  const confirmMsg = createEl('p', '제출하면 고칠 수 없어요. 제출할까요?');
  const confirmBtns = createEl('div', 'inline-confirm-actions');
  const confirmYes = createEl('button', 'btn btn-primary', '확인하고 제출');
  confirmYes.type = 'button';
  const confirmNo = createEl('button', 'btn', '취소');
  confirmNo.type = 'button';
  confirmBtns.append(confirmYes, confirmNo);
  confirmBox.append(confirmMsg, confirmBtns);

  submitSection.append(statusNotice, submitBtn, confirmBox);
  card.appendChild(submitSection);

  submitBtn.addEventListener('click', () => {
    if (isStage4Locked(state)) return;
    const ready = validateStage4ReadyForSubmit(state);
    if (!ready.valid) {
      statusNotice.hidden = false;
      statusNotice.textContent = ready.reason;
      return;
    }
    statusNotice.hidden = true;
    confirmBox.hidden = false;
  });

  confirmNo.addEventListener('click', () => {
    confirmBox.hidden = true;
  });

  confirmYes.addEventListener('click', () => {
    const res = submitStage4(state);
    if (!res.ok) {
      confirmBox.hidden = true;
      statusNotice.hidden = false;
      statusNotice.textContent = res.error;
      return;
    }
    recordEvent(state, 13, 'submit_stage4', { submittedAt: res.submission.submittedAt });
    saveState(state);
    navigate('#/p/13');
  });

  function refreshSubmitState() {
    if (isStage4Locked(state)) {
      submitBtn.disabled = true;
      submitBtn.textContent = '제출 완료됨';
      statusNotice.hidden = true;
      updateNextGate({ allowed: true, reason: '' });
      return;
    }
    const ready = validateStage4ReadyForSubmit(state);
    submitBtn.disabled = !ready.valid;
    if (!ready.valid) {
      statusNotice.hidden = false;
      statusNotice.textContent = ready.reason;
    } else {
      statusNotice.hidden = true;
    }
    updateNextGate({
      allowed: false,
      reason: '4차시 해석을 제출해야 5차시(14번)로 갈 수 있어요.'
    });
  }

  refreshSubmitState();
  return card;
}
