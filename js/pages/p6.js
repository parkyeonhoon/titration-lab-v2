import { CONFIG } from '../config.js';
import {
  INDICATORS,
  calculatePH,
  applyPhMeasurementError,
  applyVolumeMeasurementError,
  getIndicatorColor
} from '../chem.js';
import {
  loadState,
  saveState,
  ensureActiveRound,
  recordEvent
} from '../state.js';
import { renderTitrationGraph } from '../graph.js';
import { createEl } from '../ui.js';

export function render({ navigate, updateNextGate }) {
  const state = loadState();
  const round = ensureActiveRound(state);

  const card = createEl('section', 'page-card');

  if (!round) {
    card.append(
      createEl('p', 'page-kicker', '3차시 · 6번 페이지'),
      createEl('h1', 'page-title', '실험대'),
      createEl('p', 'page-desc', '먼저 4번과 5번 페이지에서 표준 용액 농도와 지시약을 골라 주세요.')
    );
    const goBtn = createEl('button', 'btn btn-primary', '4번 페이지로 이동');
    goBtn.type = 'button';
    goBtn.style.marginTop = '16px';
    goBtn.addEventListener('click', () => navigate('#/p/4'));
    card.appendChild(goBtn);
    updateNextGate({ allowed: false, reason: '표준 용액과 지시약을 먼저 선택해야 실험할 수 있어요.' });
    return card;
  }

  const indicatorSpec = INDICATORS[round.indicator] || INDICATORS.none;

  card.append(
    createEl('p', 'page-kicker', `3차시 · 6번 페이지 (${round.round}회차)`),
    createEl('h1', 'page-title', '중화 적정 실험대'),
    createEl('p', 'page-desc', '뷰렛 버튼으로 NaOH를 조금씩 넣으면서 pH 미터, 지시약 색, 그래프 변화를 관찰하고 종말점을 표시하세요.')
  );

  const statusBar = createEl('div', 'lab-status-bar');
  const concChip = createEl('span', 'lab-chip', `표준 용액: NaOH ${round.titrantConc.toFixed(3)} M`);
  const indChip = createEl('span', 'lab-chip', `지시약: ${indicatorSpec.name}`);
  const restartChip = createEl('span', 'lab-chip', `재시작: ${round.restartedCount}회`);
  statusBar.append(concChip, indChip, restartChip);
  card.appendChild(statusBar);

  const grid = createEl('div', 'lab-grid');
  const leftPanel = createEl('div', 'lab-panel');
  const rightPanel = createEl('div', 'lab-panel');

  // pH 미터 & 넣은 부피 (상시 표시)
  const meterRow = createEl('div', 'meter-row');
  const volBox = createEl('div', 'meter-box');
  const volVal = createEl('span', 'meter-value', '0.00 mL');
  volBox.append(createEl('span', 'meter-label', '넣은 NaOH 부피'), volVal);

  const phBox = createEl('div', 'meter-box');
  const phVal = createEl('span', 'meter-value', '0.00');
  phBox.append(createEl('span', 'meter-label', 'pH 미터 (상시 표시)'), phVal);
  meterRow.append(volBox, phBox);

  // 플라스크 색 변화
  const flaskStage = createEl('div', 'flask-stage');
  const flaskVisual = createEl('div', 'flask-visual');
  const flaskLiquid = createEl('div', 'flask-liquid');
  flaskVisual.appendChild(flaskLiquid);

  const colorInfo = createEl('div');
  const colorTitle = createEl('div', 'summary-value', '용액 색: 무색');
  const colorSub = createEl('div', 'choice-card-sub', `지시약 변색 범위: ${indicatorSpec.rangeLabel}`);
  colorInfo.append(colorTitle, colorSub);
  flaskStage.append(flaskVisual, colorInfo);

  // 뷰렛 버튼
  const buretWrap = createEl('div', 'buret-controls');
  const increments = [
    { label: '1방울\n0.05 mL', ml: 0.05 },
    { label: '0.5 mL', ml: 0.5 },
    { label: '1.0 mL', ml: 1.0 }
  ];
  const buretBtns = [];

  for (const inc of increments) {
    const btn = createEl('button', 'btn btn-primary buret-btn', inc.label);
    btn.type = 'button';
    btn.style.whiteSpace = 'pre-line';
    btn.addEventListener('click', () => addTitrant(inc.ml));
    buretBtns.push(btn);
    buretWrap.appendChild(btn);
  }

  const maxNotice = createEl('div', 'notice-box', `뷰렛 최대 눈금(${CONFIG.maxBuretMl.toFixed(1)} mL)에 도달했어요.`);
  maxNotice.hidden = true;

  // 종말점 표시 & 이번 회차 처음부터
  const actionsRow = createEl('div', 'lab-actions');
  const endpointBtn = createEl('button', 'btn', '종말점 표시');
  endpointBtn.type = 'button';
  const restartBtn = createEl('button', 'btn', '이번 회차 처음부터');
  restartBtn.type = 'button';
  actionsRow.append(endpointBtn, restartBtn);

  const endpointBadge = createEl('div', 'endpoint-badge');
  endpointBadge.hidden = true;

  // 화면 안의 재시작 확인 상자 (window.confirm 금지)
  const confirmBox = createEl('div', 'inline-confirm');
  confirmBox.hidden = true;
  const confirmText = createEl('p', '이번 회차를 처음부터 다시 할까요? 다시 시작한 횟수는 기록에 남습니다.');
  const confirmActions = createEl('div', 'inline-confirm-actions');
  const confirmYes = createEl('button', 'btn btn-danger', '다시 시작');
  confirmYes.type = 'button';
  const confirmNo = createEl('button', 'btn', '취소');
  confirmNo.type = 'button';
  confirmActions.append(confirmYes, confirmNo);
  confirmBox.append(confirmText, confirmActions);

  leftPanel.append(meterRow, flaskStage, buretWrap, maxNotice, actionsRow, endpointBadge, confirmBox);

  // 오른쪽: 실시간 그래프 & 기록 표
  const graphContainer = createEl('div');
  const pointsLog = createEl('div', 'points-log');
  rightPanel.append(graphContainer, pointsLog);

  grid.append(leftPanel, rightPanel);
  card.appendChild(grid);

  function getLatestPoint() {
    return round.points[round.points.length - 1];
  }

  function addTitrant(deltaMl) {
    const latest = getLatestPoint();
    if (latest.volumeMl >= CONFIG.maxBuretMl) {
      return;
    }

    const nextVol = Math.min(
      CONFIG.maxBuretMl,
      Math.round((latest.volumeMl + deltaMl) * 100) / 100
    );
    const sample = CONFIG.demoUnknownSample;
    const exactPh = calculatePH({
      acidId: sample.acid,
      acidConcM: sample.concM,
      acidVolumeMl: sample.volumeMl,
      titrantConcM: round.titrantConc,
      titrantVolumeMl: nextVol
    });
    const measuredPh = applyPhMeasurementError(exactPh, sample.errorMode);

    round.points.push({
      seq: round.points.length,
      volumeMl: nextVol,
      ph: measuredPh
    });
    recordEvent(state, 6, 'add_titrant', {
      round: round.round,
      deltaMl,
      volumeMl: nextVol,
      ph: Number(measuredPh.toFixed(2))
    });
    saveState(state);
    refreshUI();
  }

  endpointBtn.addEventListener('click', () => {
    const latest = getLatestPoint();
    const readVol = applyVolumeMeasurementError(
      latest.volumeMl,
      CONFIG.demoUnknownSample.errorMode
    );
    round.endpointVolume = Math.round(readVol * 100) / 100;
    recordEvent(state, 6, 'mark_endpoint', {
      round: round.round,
      endpointVolume: round.endpointVolume
    });
    saveState(state);
    refreshUI();
  });

  restartBtn.addEventListener('click', () => {
    confirmBox.hidden = false;
  });

  confirmNo.addEventListener('click', () => {
    confirmBox.hidden = true;
  });

  confirmYes.addEventListener('click', () => {
    const latest = getLatestPoint();
    round.restartLogs.push({
      ts: new Date().toISOString(),
      lastVolumeMl: latest.volumeMl,
      pointCount: round.points.length
    });
    round.restartedCount += 1;
    round.points = [round.points[0]];
    round.endpointVolume = null;
    round.completed = false;
    recordEvent(state, 6, 'restart_round', {
      round: round.round,
      restartedCount: round.restartedCount
    });
    saveState(state);
    confirmBox.hidden = true;
    refreshUI();
  });

  function renderPointsTable() {
    const table = createEl('table', 'data-table');
    const thead = createEl('thead');
    const headRow = createEl('tr');
    for (const h of ['순서', '넣은 부피 (mL)', 'pH']) {
      headRow.appendChild(createEl('th', '', h));
    }
    thead.appendChild(headRow);

    const tbody = createEl('tbody');
    const recent = [...round.points].reverse();
    for (const pt of recent) {
      const tr = createEl('tr');
      tr.append(
        createEl('td', '', String(pt.seq)),
        createEl('td', '', pt.volumeMl.toFixed(2)),
        createEl('td', '', pt.ph.toFixed(2))
      );
      tbody.appendChild(tr);
    }

    table.append(thead, tbody);
    pointsLog.replaceChildren(table);
  }

  function refreshUI() {
    const latest = getLatestPoint();
    volVal.textContent = `${latest.volumeMl.toFixed(2)} mL`;
    phVal.textContent = latest.ph.toFixed(2);

    const indColor = getIndicatorColor(round.indicator, latest.ph);
    flaskLiquid.style.backgroundColor = indColor.cssColor;
    colorTitle.textContent = `용액 색: ${indColor.label}`;

    const atMax = latest.volumeMl >= CONFIG.maxBuretMl;
    for (const btn of buretBtns) {
      btn.disabled = atMax;
    }
    maxNotice.hidden = !atMax;

    restartChip.textContent = `재시작: ${round.restartedCount}회`;

    if (round.endpointVolume !== null) {
      endpointBadge.hidden = false;
      endpointBadge.textContent = `표시한 종말점: ${round.endpointVolume.toFixed(2)} mL`;
      endpointBtn.textContent = '종말점 다시 표시';
    } else {
      endpointBadge.hidden = true;
      endpointBtn.textContent = '종말점 표시';
    }

    const graph = renderTitrationGraph({
      series: [
        {
          label: `${round.round}회차 실시간 곡선`,
          points: round.points,
          color: '#2563eb',
          endpointVolume: round.endpointVolume
        }
      ]
    });
    graphContainer.replaceChildren(graph);
    renderPointsTable();

    if (round.endpointVolume === null) {
      updateNextGate({
        allowed: false,
        reason: '실험 후 [종말점 표시] 버튼을 눌러야 다음으로 갈 수 있어요.'
      });
    } else {
      updateNextGate({
        allowed: true,
        reason: '',
        onNext: () => {
          round.completed = true;
          round.endedAt = new Date().toISOString();
          recordEvent(state, 6, 'complete_round', {
            round: round.round,
            endpointVolume: round.endpointVolume
          });
          saveState(state);
          return '#/p/7';
        }
      });
    }
  }

  refreshUI();
  return card;
}
