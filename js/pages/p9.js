import { INDICATORS } from '../chem.js';
import { isStage4Locked, mutateStage4 } from '../flow.js';
import { loadState, saveState, getCompletedRounds } from '../state.js';
import { createEl, renderChoiceWithReason, renderLockedBanner } from '../ui.js';

export function render({ navigate, updateNextGate }) {
  const state = loadState();
  const locked = isStage4Locked(state);
  const completedRounds = getCompletedRounds(state);

  // 8번에서 고른 "가장 믿을 만한 회차"를 미리 표시해 주되 바꿀 수 있게 한다.
  if (!locked && state.stage4.selectedRound === null && state.trustedRound !== null) {
    const hasTrusted = completedRounds.some((r) => r.round === state.trustedRound);
    if (hasTrusted) {
      mutateStage4(state, (s4) => {
        s4.selectedRound = state.trustedRound;
      });
      saveState(state);
    }
  }

  const card = createEl('section', 'page-card');
  card.append(
    createEl('p', 'page-kicker', '4차시 · 9번 페이지'),
    createEl('h1', 'page-title', '데이터 고르기'),
    createEl('p', 'page-desc', '3차시 실험 회차 중 해석에 사용할 회차 하나를 고르고, 그 회차를 고른 이유를 적어 주세요.')
  );

  if (locked) {
    card.appendChild(renderLockedBanner(state.stage4Submission.submittedAt));
  }

  if (completedRounds.length === 0) {
    card.appendChild(createEl('div', 'notice-box', '3차시에서 마친 실험 회차가 없습니다. 먼저 6~8번에서 실험을 진행해 주세요.'));
    const goLab = createEl('button', 'btn btn-primary', '3차시 실험대로 이동');
    goLab.type = 'button';
    goLab.style.marginTop = '12px';
    goLab.addEventListener('click', () => navigate('#/p/6'));
    card.appendChild(goLab);
    updateNextGate({ allowed: false, reason: '실험 회차가 있어야 데이터를 고를 수 있어요.' });
    return card;
  }

  if (state.trustedRound) {
    card.appendChild(
      createEl('div', 'lab-status-bar', null)
    );
    card.lastChild.appendChild(
      createEl('span', 'lab-chip', `8번에서 고른 가장 믿을 만한 회차: ${state.trustedRound}회차 (여기서 바꿀 수 있음)`)
    );
  }

  function syncGate() {
    if (locked) {
      updateNextGate({ allowed: true, reason: '' });
      return;
    }
    if (!state.stage4.selectedRound) {
      updateNextGate({ allowed: false, reason: '해석에 사용할 회차를 골라 주세요.' });
      return;
    }
    if (!state.stage4.selectedRoundReason.trim()) {
      updateNextGate({ allowed: false, reason: '이 회차를 고른 이유를 적어 주세요.' });
      return;
    }
    updateNextGate({ allowed: true, reason: '' });
  }

  const picker = renderChoiceWithReason({
    options: completedRounds.map((r) => {
      const indName = (INDICATORS[r.indicator] || INDICATORS.none).name;
      const trustedTag = state.trustedRound === r.round ? ' · [8번 선택]' : '';
      return {
        value: r.round,
        title: `${r.round}회차${trustedTag}`,
        sub: `NaOH ${r.titrantConc.toFixed(3)} M · ${indName} · 종말점 ${r.endpointVolume.toFixed(2)} mL`
      };
    }),
    selectedValue: state.stage4.selectedRound,
    onSelect: (roundVal) => {
      mutateStage4(state, (s4) => {
        if (s4.selectedRound !== roundVal) {
          s4.selectedPointSeqs = [];
        }
        s4.selectedRound = roundVal;
      });
      saveState(state);
      syncGate();
    },
    reasonLabel: '해석에 이 회차를 고른 이유',
    reasonPlaceholder: '예: 종말점 부근에서 1방울 단위로 측정해 데이터가 가장 촘촘하고 정확하기 때문에...',
    reasonValue: state.stage4.selectedRoundReason,
    onReasonInput: (text) => {
      mutateStage4(state, (s4) => {
        s4.selectedRoundReason = text;
      });
      saveState(state);
      syncGate();
    },
    disabled: locked
  });

  card.appendChild(picker);
  syncGate();
  return card;
}
