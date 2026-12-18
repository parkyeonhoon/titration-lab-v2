import { INDICATORS } from '../chem.js';
import { loadState, saveState } from '../state.js';
import { createEl, renderChoiceWithReason } from '../ui.js';

export function render({ updateNextGate }) {
  const state = loadState();
  const roundNum = Math.min(state.activeRoundIndex + 1, 3);

  const card = createEl('section', 'page-card');
  card.append(
    createEl('p', 'page-kicker', `3차시 · 5번 페이지 (${roundNum}회차 준비)`),
    createEl('h1', 'page-title', '지시약 고르기'),
    createEl('p', 'page-desc', '삼각 플라스크에 넣을 지시약(또는 필요 없음)을 고르고, 고른 이유를 적어 주세요.')
  );

  if (state.draft.titrantConc) {
    const chipBar = createEl('div', 'lab-status-bar');
    chipBar.appendChild(createEl('span', 'lab-chip', `선택한 표준 용액: NaOH ${state.draft.titrantConc.toFixed(3)} M`));
    card.appendChild(chipBar);
  }

  function syncGate() {
    if (!state.draft.indicator) {
      updateNextGate({ allowed: false, reason: '지시약 종류(또는 필요 없음)를 골라 주세요.' });
      return;
    }
    if (!state.draft.indicatorReason.trim()) {
      updateNextGate({ allowed: false, reason: '고른 이유를 써야 다음으로 갈 수 있어요.' });
      return;
    }
    updateNextGate({ allowed: true, reason: '' });
  }

  const options = Object.values(INDICATORS).map((ind) => ({
    value: ind.id,
    title: ind.name,
    sub: ind.range
      ? `${ind.rangeLabel} (${ind.acidLabel} → ${ind.baseLabel})`
      : '지시약 없이 pH 미터로만 관찰'
  }));

  const picker = renderChoiceWithReason({
    options,
    selectedValue: state.draft.indicator,
    onSelect: (value) => {
      state.draft.indicator = value;
      saveState(state);
      syncGate();
    },
    reasonLabel: '이 지시약(또는 필요 없음)을 고른 이유',
    reasonPlaceholder: '예: 중화점 부근 pH에서 색이 뚜렷하게 변할지 알아보기 위해...',
    reasonValue: state.draft.indicatorReason,
    onReasonInput: (text) => {
      state.draft.indicatorReason = text;
      saveState(state);
      syncGate();
    }
  });

  card.appendChild(picker);
  syncGate();
  return card;
}
