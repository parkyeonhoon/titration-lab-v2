import { INDICATORS } from '../chem.js';
import {
  isStage4Locked,
  mutateStage4,
  getSelectedRoundObj,
  getSelectedPoints,
  validatePage10Selection
} from '../flow.js';
import { loadState, saveState } from '../state.js';
import { createEl, renderLockedBanner } from '../ui.js';

export function render({ navigate, updateNextGate }) {
  const state = loadState();
  const locked = isStage4Locked(state);
  const selectedRound = getSelectedRoundObj(state);

  const card = createEl('section', 'page-card');
  card.append(
    createEl('p', 'page-kicker', '4차시 · 10번 페이지'),
    createEl('h1', 'page-title', '표 만들기'),
    createEl('p', 'page-desc', '고른 회차의 실험 기록에서 그래프에 쓸 점을 스스로 판단해 5개 이상 체크해서 고르세요.')
  );

  if (locked) {
    card.appendChild(renderLockedBanner(state.stage4Submission.submittedAt));
  }

  if (!selectedRound) {
    card.appendChild(createEl('div', 'notice-box', '먼저 9번 페이지에서 해석에 사용할 회차를 골라 주세요.'));
    const goBack = createEl('button', 'btn btn-primary', '9번 데이터 고르기로 이동');
    goBack.type = 'button';
    goBack.style.marginTop = '12px';
    goBack.addEventListener('click', () => navigate('#/p/9'));
    card.appendChild(goBack);
    updateNextGate({ allowed: false, reason: '9번에서 회차를 먼저 골라야 점을 고를 수 있어요.' });
    return card;
  }

  const indName = (INDICATORS[selectedRound.indicator] || INDICATORS.none).name;
  const grid = createEl('div', 'lab-grid');

  // 왼쪽: 실험 기록 체크 목록 (전체 선택 버튼 없음)
  const leftPanel = createEl('div', 'lab-panel');
  leftPanel.append(
    createEl('h2', 'section-title', `${selectedRound.round}회차 실험 기록`),
    createEl('p', 'choice-card-sub', `NaOH ${selectedRound.titrantConc.toFixed(3)} M · ${indName} · 총 ${selectedRound.points.length}개 점`)
  );

  const refWrap = createEl('div', 'points-log');
  refWrap.style.maxHeight = '440px';
  const refTable = createEl('table', 'data-table');
  const refHead = createEl('thead');
  const refHr = createEl('tr');
  for (const h of ['선택', '순서', '넣은 부피 (mL)', 'pH']) {
    refHr.appendChild(createEl('th', '', h));
  }
  refHead.appendChild(refHr);
  const refBody = createEl('tbody');
  refTable.append(refHead, refBody);
  refWrap.appendChild(refTable);
  leftPanel.appendChild(refWrap);

  // 오른쪽: 고른 점 표 (부피 순서 정렬, 빼기 가능)
  const rightPanel = createEl('div', 'lab-panel');
  const countHeading = createEl('h2', 'section-title', '그래프에 쓸 점 (0개 선택)');
  const rightSub = createEl('p', 'choice-card-sub', '고른 점이 부피 순서대로 정리됩니다. 5개 이상 골라 주세요.');

  const pickedWrap = createEl('div', 'points-log');
  pickedWrap.style.maxHeight = '440px';
  const pickedTable = createEl('table', 'data-table');
  const pickedHead = createEl('thead');
  const pickedHr = createEl('tr');
  for (const h of ['넣은 부피 (mL)', 'pH', '빼기']) {
    pickedHr.appendChild(createEl('th', '', h));
  }
  pickedHead.appendChild(pickedHr);
  const pickedBody = createEl('tbody');
  pickedTable.append(pickedHead, pickedBody);
  pickedWrap.appendChild(pickedTable);

  const emptyPickedMsg = createEl('div', 'skeleton-box', '왼쪽 실험 기록에서 그래프에 나타낼 점을 체크해 주세요.');
  rightPanel.append(countHeading, rightSub, pickedWrap, emptyPickedMsg);

  grid.append(leftPanel, rightPanel);
  card.appendChild(grid);

  function toggleSeq(seq, checked) {
    if (locked) return;
    mutateStage4(state, (s4) => {
      const current = new Set(Array.isArray(s4.selectedPointSeqs) ? s4.selectedPointSeqs : []);
      if (checked) {
        current.add(seq);
      } else {
        current.delete(seq);
      }
      s4.selectedPointSeqs = Array.from(current);
    });
    saveState(state);
    renderBothTables();
  }

  function renderBothTables() {
    const selectedSet = new Set(state.stage4.selectedPointSeqs || []);
    const pickedPoints = getSelectedPoints(state);

    refBody.replaceChildren();
    for (const pt of selectedRound.points) {
      const tr = createEl('tr', selectedSet.has(pt.seq) ? 'picked-row' : '');
      const checkTd = createEl('td');
      const label = createEl('label', 'check-cell-label');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'point-checkbox';
      checkbox.checked = selectedSet.has(pt.seq);
      checkbox.disabled = locked;
      checkbox.setAttribute('aria-label', `${pt.volumeMl.toFixed(2)} mL, pH ${pt.ph.toFixed(2)} 선택`);
      checkbox.addEventListener('change', () => {
        toggleSeq(pt.seq, checkbox.checked);
      });
      label.appendChild(checkbox);
      checkTd.appendChild(label);

      tr.append(
        checkTd,
        createEl('td', '', String(pt.seq)),
        createEl('td', '', pt.volumeMl.toFixed(2)),
        createEl('td', '', pt.ph.toFixed(2))
      );
      refBody.appendChild(tr);
    }

    countHeading.textContent = `그래프에 쓸 점 (${pickedPoints.length}개 선택)`;
    pickedBody.replaceChildren();

    if (pickedPoints.length === 0) {
      pickedWrap.hidden = true;
      emptyPickedMsg.hidden = false;
    } else {
      pickedWrap.hidden = false;
      emptyPickedMsg.hidden = true;
      for (const pt of pickedPoints) {
        const tr = createEl('tr');
        const removeTd = createEl('td');
        const removeBtn = createEl('button', 'btn btn-small', '빼기');
        removeBtn.type = 'button';
        removeBtn.disabled = locked;
        removeBtn.addEventListener('click', () => {
          toggleSeq(pt.seq, false);
        });
        removeTd.appendChild(removeBtn);

        tr.append(
          createEl('td', '', pt.volumeMl.toFixed(2)),
          createEl('td', '', pt.ph.toFixed(2)),
          removeTd
        );
        pickedBody.appendChild(tr);
      }
    }

    if (locked) {
      updateNextGate({ allowed: true, reason: '' });
      return;
    }

    const check = validatePage10Selection(state);
    updateNextGate({
      allowed: check.valid,
      reason: check.valid ? '' : check.reason
    });
  }

  renderBothTables();
  return card;
}
