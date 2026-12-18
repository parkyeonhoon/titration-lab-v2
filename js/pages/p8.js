import { CONFIG } from '../config.js';
import { INDICATORS } from '../chem.js';
import {
  loadState,
  saveState,
  getCompletedRounds,
  resetPracticeState
} from '../state.js';
import { createEl, renderChoiceWithReason } from '../ui.js';

export function render({ navigate, updateNextGate }) {
  const state = loadState();
  const completedRounds = getCompletedRounds(state);

  const card = createEl('section', 'page-card');
  card.append(
    createEl('p', 'page-kicker', '3차시 · 8번 페이지'),
    createEl('h1', 'page-title', '실험 기록 정리'),
    createEl('p', 'page-desc', '회차별 뷰렛 처음 눈금과 종말점 눈금을 확인하고, 가장 믿을 만한 회차와 이유를 정리하세요.')
  );

  if (completedRounds.length < CONFIG.maxPracticeRounds) {
    const notice = createEl('div', 'notice-box', `아직 ${completedRounds.length}회차까지 완료했습니다. 3회차 실험까지 마친 뒤 정리해 주세요.`);
    const goBack = createEl('button', 'btn btn-primary', '7번 회차 결과로 돌아가기');
    goBack.type = 'button';
    goBack.style.marginTop = '12px';
    goBack.addEventListener('click', () => navigate('#/p/7'));
    card.append(notice, goBack);
  }

  if (completedRounds.length > 0) {
    const tableWrap = createEl('div', 'table-scroll');
    const table = createEl('table', 'data-table');
    const thead = createEl('thead');
    const hr = createEl('tr');
    for (const h of ['회차', '표준 용액', '지시약', '처음 눈금 (mL)', '종말점 눈금 (mL)', '적정 부피 (mL)', '재시작']) {
      hr.appendChild(createEl('th', '', h));
    }
    thead.appendChild(hr);

    const tbody = createEl('tbody');
    for (const r of completedRounds) {
      const tr = createEl('tr');
      const indName = (INDICATORS[r.indicator] || INDICATORS.none).name;
      const startVol = r.startVolumeMl ?? 0;
      const endVol = r.endpointVolume ?? 0;
      const usedVol = Math.max(0, endVol - startVol);

      tr.append(
        createEl('td', '', `${r.round}회차`),
        createEl('td', '', `NaOH ${r.titrantConc.toFixed(3)} M`),
        createEl('td', '', indName),
        createEl('td', '', startVol.toFixed(2)),
        createEl('td', '', endVol.toFixed(2)),
        createEl('td', '', usedVol.toFixed(2)),
        createEl('td', '', `${r.restartedCount}회`)
      );
      tbody.appendChild(tr);
    }

    table.append(thead, tbody);
    tableWrap.appendChild(table);
    card.appendChild(tableWrap);
  }

  function syncGate() {
    if (completedRounds.length < CONFIG.maxPracticeRounds) {
      updateNextGate({ allowed: false, reason: '3회차 실험까지 먼저 마쳐야 다음으로 갈 수 있어요.' });
      return;
    }
    if (!state.trustedRound) {
      updateNextGate({ allowed: false, reason: '가장 믿을 만한 회차를 골라 주세요.' });
      return;
    }
    if (!state.trustedReason.trim()) {
      updateNextGate({ allowed: false, reason: '가장 믿을 만한 회차를 고른 이유를 써 주세요.' });
      return;
    }
    updateNextGate({ allowed: true, reason: '' });
  }

  if (completedRounds.length > 0) {
    const pickSection = createEl('div', 'section-block');
    pickSection.appendChild(createEl('h2', 'section-title', '가장 믿을 만한 회차 고르기'));

    const picker = renderChoiceWithReason({
      options: completedRounds.map((r) => {
        const indName = (INDICATORS[r.indicator] || INDICATORS.none).name;
        return {
          value: r.round,
          title: `${r.round}회차`,
          sub: `NaOH ${r.titrantConc.toFixed(3)} M · ${indName} · 종말점 ${r.endpointVolume.toFixed(2)} mL`
        };
      }),
      selectedValue: state.trustedRound,
      onSelect: (roundVal) => {
        state.trustedRound = roundVal;
        saveState(state);
        syncGate();
      },
      reasonLabel: '가장 믿을 만한 회차로 고른 이유',
      reasonPlaceholder: '예: 종말점 부근에서 1방울 단위로 천천히 넣어 색 변화 지점을 정확히 찾았기 때문에...',
      reasonValue: state.trustedReason,
      onReasonInput: (text) => {
        state.trustedReason = text;
        saveState(state);
        syncGate();
      }
    });

    pickSection.appendChild(picker);
    card.appendChild(pickSection);
  }

  // 시연·테스트용 3차시 초기화 버튼 (화면 안의 확인 상자 사용)
  const resetWrap = createEl('div', 'section-block');
  const resetBtn = createEl('button', 'btn', '3차시 기록 처음부터 다시 하기');
  resetBtn.type = 'button';

  const confirmBox = createEl('div', 'inline-confirm');
  confirmBox.hidden = true;
  const confirmText = createEl('p', '저장된 1~3회차 실험 기록을 모두 지우고 3번 페이지부터 다시 시작할까요?');
  const confirmActions = createEl('div', 'inline-confirm-actions');
  const yesBtn = createEl('button', 'btn btn-danger', '기록 지우고 다시 하기');
  yesBtn.type = 'button';
  const noBtn = createEl('button', 'btn', '취소');
  noBtn.type = 'button';

  resetBtn.addEventListener('click', () => {
    confirmBox.hidden = false;
  });
  noBtn.addEventListener('click', () => {
    confirmBox.hidden = true;
  });
  yesBtn.addEventListener('click', () => {
    resetPracticeState();
    navigate('#/p/3');
  });

  confirmActions.append(yesBtn, noBtn);
  confirmBox.append(confirmText, confirmActions);
  resetWrap.append(resetBtn, confirmBox);
  card.appendChild(resetWrap);

  syncGate();
  return card;
}
