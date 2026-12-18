import { INDICATORS } from '../chem.js';
import {
  buildComparisonRows,
  validateDecisions,
  validateDifferences,
  validateFinal,
  submitFinal,
  isFinalLocked
} from '../flow.js';
import { loadState, saveState, recordEvent } from '../state.js';
import { createEl, renderChoiceWithReason } from '../ui.js';
import { INDICATOR_NAMES, needAiResultCard, finalLockedBanner } from './stage5common.js';

/** 16번 결정에 따라 최종 답의 처음 값을 채워 둔다 (근거는 비워 둔다). */
function prefillFinal(state) {
  const f = state.stage5.final;
  const rows = buildComparisonRows(state, INDICATOR_NAMES);
  const pick = (id) => {
    const row = rows.find((r) => r.id === id);
    const decision = state.stage5.decisions[id]?.decision;
    return decision === 'accept' ? row.ai : row.mine;
  };
  if (!f.acidStrength) f.acidStrength = pick('strength');
  if (f.concentrationM === '' || f.concentrationM === null) {
    const c = pick('concentration');
    f.concentrationM = c === null || c === undefined ? '' : String(c);
  }
  if (!f.indicator) f.indicator = pick('indicator');
}

export function render({ navigate, updateNextGate }) {
  const state = loadState();
  if (!state.stage5.aiResult) {
    return needAiResultCard('5차시 · 17번 페이지', navigate, updateNextGate);
  }
  const locked = isFinalLocked(state);
  const before = [validateDifferences(state), validateDecisions(state)].find((c) => !c.valid);

  const card = createEl('section', 'page-card');
  card.append(
    createEl('p', 'page-kicker', '5차시 · 17번 페이지'),
    createEl('h1', 'page-title', '최종 해석과 한 줄 성찰'),
    createEl('p', 'page-desc', '비교 활동을 바탕으로 최종 해석을 적어 제출하세요. 4차시에 제출한 원래 해석은 그대로 남고, 이 최종 해석은 따로 저장돼요.')
  );

  if (before && !locked) {
    card.appendChild(createEl('div', 'notice-box', `15·16번을 먼저 마쳐 주세요. ${before.reason}`));
    updateNextGate({ allowed: false, reason: '15·16번을 먼저 마쳐 주세요.' });
    return card;
  }

  if (locked) {
    card.appendChild(finalLockedBanner(state.finalSubmission.submittedAt));
  } else {
    prefillFinal(state);
  }
  const f = locked ? state.finalSubmission.payload.final : state.stage5.final;

  const save = () => {
    if (locked) return;
    saveState(state);
    refresh();
  };

  // 1. 산의 세기
  const s1 = createEl('div', 'section-block');
  s1.appendChild(createEl('h2', 'section-title', '1. 최종 산의 세기'));
  s1.appendChild(renderChoiceWithReason({
    options: [{ value: 'strong', title: '강산' }, { value: 'weak', title: '약산' }],
    selectedValue: f.acidStrength,
    onSelect: (v) => { state.stage5.final.acidStrength = v; save(); },
    reasonLabel: '근거',
    reasonPlaceholder: '',
    reasonValue: f.acidStrengthReason,
    onReasonInput: (t) => { state.stage5.final.acidStrengthReason = t; save(); },
    disabled: locked
  }));
  card.appendChild(s1);

  // 2. 농도
  const s2 = createEl('div', 'section-block');
  s2.appendChild(createEl('h2', 'section-title', '2. 최종 미지 산의 농도'));
  const concLabel = createEl('label', 'field-label', '농도 (M)');
  const concInput = createEl('input', 'text-input');
  concInput.type = 'text';
  concInput.inputMode = 'decimal';
  concInput.value = f.concentrationM ?? '';
  concInput.disabled = locked;
  concInput.addEventListener('input', () => { state.stage5.final.concentrationM = concInput.value; save(); });
  const concReasonLabel = createEl('label', 'field-label', '근거 (계산 과정 포함)');
  const concReason = createEl('textarea', 'text-area');
  concReason.value = f.concentrationReason || '';
  concReason.disabled = locked;
  concReason.addEventListener('input', () => { state.stage5.final.concentrationReason = concReason.value; save(); });
  s2.append(concLabel, concInput, concReasonLabel, concReason);
  card.appendChild(s2);

  // 3. 지시약
  const s3 = createEl('div', 'section-block');
  s3.appendChild(createEl('h2', 'section-title', '3. 최종 적절한 지시약'));
  s3.appendChild(renderChoiceWithReason({
    options: ['methyl_orange', 'btb', 'phenolphthalein'].map((id) => ({ value: id, title: INDICATORS[id].name })),
    selectedValue: f.indicator,
    onSelect: (v) => { state.stage5.final.indicator = v; save(); },
    reasonLabel: '근거',
    reasonPlaceholder: '',
    reasonValue: f.indicatorReason,
    onReasonInput: (t) => { state.stage5.final.indicatorReason = t; save(); },
    disabled: locked
  }));
  card.appendChild(s3);

  // 4. 한 줄 성찰
  const s4 = createEl('div', 'section-block');
  s4.appendChild(createEl('h2', 'section-title', '4. 한 줄 성찰'));
  s4.appendChild(createEl('p', 'choice-card-sub', 'AI 결과와 비교하면서 새로 알게 된 점이나, AI의 답을 판단할 때 무엇을 근거로 삼았는지 한 줄로 적어 보세요.'));
  const refl = createEl('input', 'text-input');
  refl.type = 'text';
  refl.maxLength = 200;
  refl.value = f.reflection || '';
  refl.disabled = locked;
  refl.addEventListener('input', () => { state.stage5.final.reflection = refl.value; save(); });
  s4.appendChild(refl);
  card.appendChild(s4);

  // 제출
  const status = createEl('div', 'notice-box');
  const submitBtn = createEl('button', 'btn btn-primary btn-wide', locked ? '제출 완료됨' : '최종 해석 제출하기');
  submitBtn.type = 'button';
  const confirmBox = createEl('div', 'inline-confirm');
  confirmBox.hidden = true;
  const confirmActions = createEl('div', 'inline-confirm-actions');
  const yes = createEl('button', 'btn btn-danger', '제출하기');
  yes.type = 'button';
  const no = createEl('button', 'btn', '취소');
  no.type = 'button';
  confirmActions.append(yes, no);
  confirmBox.append(createEl('p', '', '최종 해석을 제출할까요? 제출하면 다시 고칠 수 없어요.'), confirmActions);
  card.append(submitBtn, confirmBox, status);

  submitBtn.addEventListener('click', () => { confirmBox.hidden = false; });
  no.addEventListener('click', () => { confirmBox.hidden = true; });
  yes.addEventListener('click', () => {
    const res = submitFinal(state, INDICATOR_NAMES);
    confirmBox.hidden = true;
    if (!res.ok) {
      status.hidden = false;
      status.textContent = res.error;
      return;
    }
    recordEvent(state, 17, 'submit_final', { submittedAt: res.submission.submittedAt });
    saveState(state);
    navigate('#/p/17');
  });

  function refresh() {
    if (locked) {
      submitBtn.disabled = true;
      status.hidden = true;
      updateNextGate({ allowed: true, reason: '' });
      return;
    }
    const check = validateFinal(state);
    submitBtn.disabled = !check.valid;
    status.hidden = check.valid;
    status.textContent = check.reason;
    updateNextGate({ allowed: false, reason: '최종 해석을 제출해야 다음으로 갈 수 있어요.' });
  }
  if (!locked) saveState(state);
  refresh();
  return card;
}
