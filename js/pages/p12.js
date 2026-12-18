import { INDICATORS } from '../chem.js';
import {
  isStage4Locked,
  mutateStage4,
  getSelectedRoundObj,
  validateInterpretation,
  parseStrictNumber
} from '../flow.js';
import { loadState, saveState } from '../state.js';
import { createEl, renderChoiceWithReason, renderLockedBanner } from '../ui.js';

export function render({ navigate, updateNextGate }) {
  const state = loadState();
  const locked = isStage4Locked(state);
  const selectedRound = getSelectedRoundObj(state);

  const card = createEl('section', 'page-card');
  card.append(
    createEl('p', 'page-kicker', '4차시 · 12번 페이지'),
    createEl('h1', 'page-title', '해석 쓰기'),
    createEl('p', 'page-desc', '그래프와 측정값을 바탕으로 미지 산의 세기, 농도, 적절한 지시약을 판단하고 근거를 작성하세요.')
  );

  if (locked) {
    card.appendChild(renderLockedBanner(state.stage4Submission.submittedAt));
  }

  if (!selectedRound) {
    card.appendChild(createEl('div', 'notice-box', '먼저 9번에서 해석에 사용할 실험 회차를 골라 주세요.'));
    const goBack = createEl('button', 'btn btn-primary', '9번으로 이동');
    goBack.type = 'button';
    goBack.style.marginTop = '12px';
    goBack.addEventListener('click', () => navigate('#/p/9'));
    card.appendChild(goBack);
    updateNextGate({ allowed: false, reason: '9번에서 회차를 먼저 골라 주세요.' });
    return card;
  }

  const interp = state.stage4.interpretation;

  function syncGate() {
    if (locked) {
      updateNextGate({ allowed: true, reason: '' });
      return;
    }
    const check = validateInterpretation(state);
    updateNextGate({
      allowed: check.valid,
      reason: check.valid ? '' : check.reason
    });
  }

  // 1. 산의 세기
  const strengthSection = createEl('div', 'section-block');
  strengthSection.appendChild(createEl('h2', 'section-title', '1. 산의 세기 판단'));
  strengthSection.appendChild(renderChoiceWithReason({
    options: [
      { value: 'strong', title: '강산' },
      { value: 'weak', title: '약산' }
    ],
    selectedValue: interp.acidStrength,
    onSelect: (val) => {
      mutateStage4(state, (s4) => {
        s4.interpretation.acidStrength = val;
      });
      saveState(state);
      syncGate();
    },
    reasonLabel: '산의 세기를 이렇게 판단한 근거',
    reasonPlaceholder: '예: 완충 구간 유무, 반당량점 pH, 중화점에서의 pH 등을 근거로 설명해 보세요.',
    reasonValue: interp.acidStrengthReason,
    onReasonInput: (text) => {
      mutateStage4(state, (s4) => {
        s4.interpretation.acidStrengthReason = text;
      });
      saveState(state);
      syncGate();
    },
    disabled: locked
  }));
  card.appendChild(strengthSection);

  // 2. 농도 계산
  const concSection = createEl('div', 'section-block');
  concSection.appendChild(createEl('h2', 'section-title', '2. 미지 산의 농도 계산'));

  const concLabel = createEl('label', 'field-label', '계산한 농도 값 (M)');
  const concInput = document.createElement('input');
  concInput.type = 'text';
  concInput.inputMode = 'decimal';
  concInput.className = 'cell-input';
  concInput.style.maxWidth = '240px';
  concInput.placeholder = '예: 0.10';
  concInput.value = interp.concentrationM || '';
  concInput.disabled = locked;

  const concErr = createEl('div', 'cell-error', '');
  concErr.hidden = true;

  function validateConcField() {
    const parsed = parseStrictNumber(concInput.value);
    if (!parsed.empty && (!parsed.valid || parsed.value <= 0)) {
      concInput.className = 'cell-input invalid';
      concErr.textContent = '0보다 큰 숫자를 입력해 주세요.';
      concErr.hidden = false;
    } else {
      concInput.className = 'cell-input';
      concErr.hidden = true;
    }
  }

  concInput.addEventListener('input', () => {
    if (locked) return;
    mutateStage4(state, (s4) => {
      s4.interpretation.concentrationM = concInput.value;
    });
    saveState(state);
    validateConcField();
    syncGate();
  });
  validateConcField();

  const processBlock = createEl('div', 'section-block');
  const processLabel = createEl('label', 'field-label', '농도 계산 과정');
  const processArea = createEl('textarea', 'text-area');
  processArea.value = interp.concentrationProcess || '';
  processArea.disabled = locked;
  processArea.addEventListener('input', () => {
    if (locked) return;
    mutateStage4(state, (s4) => {
      s4.interpretation.concentrationProcess = processArea.value;
    });
    saveState(state);
    syncGate();
  });

  processBlock.append(processLabel, processArea);
  concSection.append(concLabel, concInput, concErr, processBlock);
  card.appendChild(concSection);

  // 3. 적절한 지시약
  const indSection = createEl('div', 'section-block');
  indSection.appendChild(createEl('h2', 'section-title', '3. 이 적정에 적절한 지시약'));
  const indicatorOptions = ['methyl_orange', 'btb', 'phenolphthalein'].map((id) => ({
    value: id,
    title: INDICATORS[id].name
  }));

  indSection.appendChild(renderChoiceWithReason({
    options: indicatorOptions,
    selectedValue: interp.recommendedIndicator,
    onSelect: (val) => {
      mutateStage4(state, (s4) => {
        s4.interpretation.recommendedIndicator = val;
      });
      saveState(state);
      syncGate();
    },
    reasonLabel: '이 지시약이 적절하다고 판단한 근거',
    reasonPlaceholder: '예: 중화점의 pH와 급격한 pH 변화 구간이 지시약의 변색 범위 안에 들어오는지 설명해 보세요.',
    reasonValue: interp.recommendedIndicatorReason,
    onReasonInput: (text) => {
      mutateStage4(state, (s4) => {
        s4.interpretation.recommendedIndicatorReason = text;
      });
      saveState(state);
      syncGate();
    },
    disabled: locked
  }));
  card.appendChild(indSection);

  // 4. 3차시에 지시약을 골랐던 학생에게만 추가 질문 ("필요 없음" 제외)
  if (selectedRound.indicator && selectedRound.indicator !== 'none') {
    const chosenName = (INDICATORS[selectedRound.indicator] || INDICATORS.none).name;
    const selfEvalSection = createEl('div', 'section-block');
    selfEvalSection.appendChild(
      createEl('h2', 'section-title', `4. 3차시에서 내가 고른 지시약(${chosenName})이 적절했나요?`)
    );

    selfEvalSection.appendChild(renderChoiceWithReason({
      options: [
        { value: 'yes', title: '적절했다' },
        { value: 'no', title: '적절하지 않았다' }
      ],
      selectedValue: interp.chosenIndicatorAppropriate,
      onSelect: (val) => {
        mutateStage4(state, (s4) => {
          s4.interpretation.chosenIndicatorAppropriate = val;
        });
        saveState(state);
        syncGate();
      },
      reasonLabel: '그렇게 생각한 이유',
      reasonPlaceholder: '3차시 실험에서 색 변화 시점과 중화점이 잘 맞았는지 적어 주세요.',
      reasonValue: interp.chosenIndicatorAppropriateReason,
      onReasonInput: (text) => {
        mutateStage4(state, (s4) => {
          s4.interpretation.chosenIndicatorAppropriateReason = text;
        });
        saveState(state);
        syncGate();
      },
      disabled: locked
    }));

    card.appendChild(selfEvalSection);
  }

  syncGate();
  return card;
}
