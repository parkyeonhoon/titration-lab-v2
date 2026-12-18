import { TITRANT_CONCS } from '../chem.js';
import { loadState, saveState } from '../state.js';
import { createEl, renderChoiceWithReason } from '../ui.js';

export function render({ updateNextGate }) {
  const state = loadState();
  const roundNum = Math.min(state.activeRoundIndex + 1, 3);

  const card = createEl('section', 'page-card');
  card.append(
    createEl('p', 'page-kicker', `3차시 · 4번 페이지 (${roundNum}회차 준비)`),
    createEl('h1', 'page-title', '표준 용액 고르기'),
    createEl('p', 'page-desc', '뷰렛에 채울 NaOH 표준 용액의 농도를 고르고, 왜 그 농도를 골랐는지 이유를 적어 주세요.')
  );

  function syncGate() {
    if (!state.draft.titrantConc) {
      updateNextGate({ allowed: false, reason: '표준 용액 농도를 먼저 골라 주세요.' });
      return;
    }
    if (!state.draft.titrantReason.trim()) {
      updateNextGate({ allowed: false, reason: '고른 이유를 써야 다음으로 갈 수 있어요.' });
      return;
    }
    updateNextGate({ allowed: true, reason: '' });
  }

  const picker = renderChoiceWithReason({
    options: TITRANT_CONCS.map((conc) => ({
      value: conc,
      title: `NaOH ${conc.toFixed(3)} M`,
      sub: conc === 0.05
        ? '묽은 표준 용액 (변화가 천천히 나타남)'
        : conc === 0.1
          ? '중간 농도 표준 용액'
          : '진한 표준 용액 (적은 부피로 중화 가능)'
    })),
    selectedValue: state.draft.titrantConc,
    onSelect: (value) => {
      state.draft.titrantConc = value;
      saveState(state);
      syncGate();
    },
    reasonLabel: '이 표준 용액 농도를 고른 이유',
    reasonPlaceholder: '예: 적정 부피가 뷰렛 눈금 안에 알맞게 들어오고 변화가 잘 보일 것 같아서...',
    reasonValue: state.draft.titrantReason,
    onReasonInput: (text) => {
      state.draft.titrantReason = text;
      saveState(state);
      syncGate();
    }
  });

  card.appendChild(picker);
  syncGate();
  return card;
}
