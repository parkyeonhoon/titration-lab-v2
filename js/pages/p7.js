import { CONFIG } from '../config.js';
import { INDICATORS } from '../chem.js';
import { loadState, saveState, getCompletedRounds, recordEvent } from '../state.js';
import { renderTitrationGraph } from '../graph.js';
import { createEl } from '../ui.js';

export function render({ navigate, updateNextGate }) {
  const state = loadState();
  const completedRounds = getCompletedRounds(state);

  const card = createEl('section', 'page-card');
  card.append(
    createEl('p', 'page-kicker', '3차시 · 7번 페이지'),
    createEl('h1', 'page-title', '회차 결과')
  );

  if (completedRounds.length === 0) {
    card.appendChild(createEl('p', 'page-desc', '아직 마친 실험 회차가 없습니다. 6번 실험대에서 실험을 먼저 진행해 주세요.'));
    const goLab = createEl('button', 'btn btn-primary', '6번 실험대로 이동');
    goLab.type = 'button';
    goLab.style.marginTop = '16px';
    goLab.addEventListener('click', () => navigate('#/p/6'));
    card.appendChild(goLab);
    updateNextGate({ allowed: false, reason: '실험을 먼저 마쳐야 8번으로 갈 수 있어요.' });
    return card;
  }

  const latestRound = completedRounds[completedRounds.length - 1];
  const indicatorName = (INDICATORS[latestRound.indicator] || INDICATORS.none).name;

  card.appendChild(
    createEl('p', 'page-desc', `${latestRound.round}회차 결과를 확인하고, 지난 회차의 적정 곡선과 비교해 보세요.`)
  );

  const summary = createEl('div', 'summary-grid');
  const summaryItems = [
    ['완료한 회차', `${latestRound.round}회차 (총 ${completedRounds.length} / ${CONFIG.maxPracticeRounds}회)`],
    ['표준 용액 농도', `NaOH ${latestRound.titrantConc.toFixed(3)} M`],
    ['선택한 지시약', indicatorName],
    ['종말점 부피', `${latestRound.endpointVolume.toFixed(2)} mL`]
  ];

  for (const [label, value] of summaryItems) {
    const item = createEl('div', 'summary-item');
    item.append(
      createEl('span', 'summary-label', label),
      createEl('span', 'summary-value', value)
    );
    summary.appendChild(item);
  }
  card.appendChild(summary);

  const graphSection = createEl('div', 'section-block');
  const series = completedRounds.map((r, i) => {
    const isCurrent = i === completedRounds.length - 1;
    return {
      label: isCurrent ? `${r.round}회차 (이번 회차)` : `${r.round}회차 (지난 회차)`,
      points: r.points,
      color: isCurrent ? '#2563eb' : '#94a3b8',
      muted: !isCurrent,
      endpointVolume: r.endpointVolume
    };
  });
  graphSection.appendChild(renderTitrationGraph({ series }));
  card.appendChild(graphSection);

  const branchBox = createEl('div', 'branch-box');

  if (completedRounds.length < CONFIG.maxPracticeRounds) {
    const nextRoundNum = completedRounds.length + 1;
    branchBox.append(
      createEl('h2', 'section-title', `${nextRoundNum}회차 실험으로 이어가기`),
      createEl('p', 'page-desc', '1·2회차 뒤에는 같은 조건으로 다시 실험하거나, 표준 용액·지시약 조건을 바꿔서 실험할 수 있습니다.')
    );

    const actions = createEl('div', 'branch-actions');

    const sameBtn = createEl('button', 'btn btn-primary', '같은 조건으로 다시');
    sameBtn.type = 'button';
    sameBtn.addEventListener('click', () => {
      state.activeRoundIndex = completedRounds.length;
      state.draft = {
        titrantConc: latestRound.titrantConc,
        titrantReason: latestRound.titrantReason,
        indicator: latestRound.indicator,
        indicatorReason: latestRound.indicatorReason
      };
      recordEvent(state, 7, 'next_round_same', { nextRound: nextRoundNum });
      saveState(state);
      navigate('#/p/6');
    });

    const changeBtn = createEl('button', 'btn', '조건 바꾸기');
    changeBtn.type = 'button';
    changeBtn.addEventListener('click', () => {
      state.activeRoundIndex = completedRounds.length;
      state.draft = {
        titrantConc: latestRound.titrantConc,
        titrantReason: latestRound.titrantReason,
        indicator: latestRound.indicator,
        indicatorReason: latestRound.indicatorReason
      };
      recordEvent(state, 7, 'next_round_change', { nextRound: nextRoundNum });
      saveState(state);
      navigate('#/p/4');
    });

    actions.append(sameBtn, changeBtn);
    branchBox.appendChild(actions);
    card.appendChild(branchBox);

    updateNextGate({
      allowed: false,
      reason: '3회차 실험까지 마쳐야 기록 정리(8번)로 갈 수 있어요. 위에서 다음 회차를 선택해 주세요.'
    });
  } else {
    branchBox.append(
      createEl('h2', 'section-title', '3회차 실험 완료'),
      createEl('p', 'page-desc', '3회차까지 모두 마쳤습니다. 이제 아래 [다음] 버튼을 눌러 실험 기록 정리(8번)로 이동하세요.')
    );
    card.appendChild(branchBox);

    updateNextGate({ allowed: true, reason: '' });
  }

  return card;
}
