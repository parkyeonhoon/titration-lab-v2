import { INDICATORS } from '../chem.js';
import { isEvalSubmitted, validateEvalInterpretation, submitEval } from '../flow.js';
import { loadState, saveState, recordEvent } from '../state.js';
import { createEl, renderChoiceWithReason } from '../ui.js';
import { needStartCard, evalLockedBanner } from './evalcommon.js';

export function render({ navigate, updateNextGate }) {
  const state = loadState();
  if (!state.eval.started) {
    return needStartCard('7차시 평가 · E4', navigate, updateNextGate);
  }
  const locked = isEvalSubmitted(state);
  const it = locked ? state.evalSubmission.payload.interpretation : state.eval.interpretation;

  const card = createEl('section', 'page-card');
  card.append(
    createEl('p', 'page-kicker eval', '7차시 평가 · E4'),
    createEl('h1', 'page-title', '해석 제출'),
    createEl('p', 'page-desc', '내 실험 데이터와 그래프를 근거로 해석을 적고 제출하세요. 제출하면 고칠 수 없어요.')
  );
  if (locked) {
    card.appendChild(evalLockedBanner(state));
  }
  const save = () => { if (!locked) { saveState(state); refresh(); } };

  const s1 = createEl('div', 'section-block');
  s1.appendChild(createEl('h2', 'section-title', '1. 산의 세기'));
  s1.appendChild(renderChoiceWithReason({
    options: [{ value: 'strong', title: '강산' }, { value: 'weak', title: '약산' }],
    selectedValue: it.acidStrength,
    onSelect: (v) => { state.eval.interpretation.acidStrength = v; save(); },
    reasonLabel: '근거',
    reasonPlaceholder: '',
    reasonValue: it.acidStrengthReason,
    onReasonInput: (t) => { state.eval.interpretation.acidStrengthReason = t; save(); },
    disabled: locked
  }));
  card.appendChild(s1);

  const s2 = createEl('div', 'section-block');
  s2.appendChild(createEl('h2', 'section-title', '2. 미지 산의 농도'));
  const conc = createEl('input', 'text-input');
  conc.type = 'text';
  conc.inputMode = 'decimal';
  conc.value = it.concentrationM || '';
  conc.disabled = locked;
  conc.addEventListener('input', () => { state.eval.interpretation.concentrationM = conc.value; save(); });
  const proc = createEl('textarea', 'text-area');
  proc.value = it.concentrationProcess || '';
  proc.disabled = locked;
  proc.addEventListener('input', () => { state.eval.interpretation.concentrationProcess = proc.value; save(); });
  s2.append(createEl('label', 'field-label', '농도 (M)'), conc, createEl('label', 'field-label', '계산 과정'), proc);
  card.appendChild(s2);

  const s3 = createEl('div', 'section-block');
  s3.appendChild(createEl('h2', 'section-title', '3. 이 적정에 적절한 지시약'));
  s3.appendChild(renderChoiceWithReason({
    options: ['methyl_orange', 'btb', 'phenolphthalein'].map((id) => ({ value: id, title: INDICATORS[id].name })),
    selectedValue: it.recommendedIndicator,
    onSelect: (v) => { state.eval.interpretation.recommendedIndicator = v; save(); },
    reasonLabel: '근거',
    reasonPlaceholder: '',
    reasonValue: it.recommendedIndicatorReason,
    onReasonInput: (t) => { state.eval.interpretation.recommendedIndicatorReason = t; save(); },
    disabled: locked
  }));
  card.appendChild(s3);

  const status = createEl('div', 'notice-box');
  const submitBtn = createEl('button', 'btn btn-primary btn-wide', locked ? '제출 완료됨' : '평가 제출하기');
  submitBtn.type = 'button';
  const confirmBox = createEl('div', 'inline-confirm');
  confirmBox.hidden = true;
  const yes = createEl('button', 'btn btn-danger', '제출하기');
  yes.type = 'button';
  const no = createEl('button', 'btn', '취소');
  no.type = 'button';
  const ca = createEl('div', 'inline-confirm-actions');
  ca.append(yes, no);
  confirmBox.append(createEl('p', '', '평가를 제출할까요? 제출하면 다시 고칠 수 없어요.'), ca);
  card.append(submitBtn, confirmBox, status);

  submitBtn.addEventListener('click', () => { confirmBox.hidden = false; });
  no.addEventListener('click', () => { confirmBox.hidden = true; });
  yes.addEventListener('click', () => {
    const res = submitEval(state);
    confirmBox.hidden = true;
    if (!res.ok) {
      status.hidden = false;
      status.textContent = res.error;
      return;
    }
    recordEvent(state, 'E4', 'submit_eval', { submittedAt: res.submission.submittedAt });
    saveState(state);
    navigate('#/e/4');
  });

  function refresh() {
    if (locked) {
      submitBtn.disabled = true;
      status.hidden = true;
      updateNextGate({ allowed: false, reason: '' });
      return;
    }
    const check = validateEvalInterpretation(state);
    submitBtn.disabled = !check.valid;
    status.hidden = check.valid;
    status.textContent = check.reason;
    updateNextGate({ allowed: false, reason: '' });
  }
  refresh();
  return card;
}
