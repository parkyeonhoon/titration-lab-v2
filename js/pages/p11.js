import {
  isStage4Locked,
  mutateStage4,
  getSelectedPoints,
  validatePage10Selection,
  validateGraphAxes
} from '../flow.js';
import { loadState, saveState } from '../state.js';
import { renderCustomAxisGraph } from '../graph.js';
import { createEl, renderLockedBanner } from '../ui.js';

export function render({ navigate, updateNextGate }) {
  const state = loadState();
  const locked = isStage4Locked(state);
  const validPoints = getSelectedPoints(state);
  const pointCheck = validatePage10Selection(state);

  const card = createEl('section', 'page-card');
  card.append(
    createEl('p', 'page-kicker', '4차시 · 11번 페이지'),
    createEl('h1', 'page-title', '그래프 그리기'),
    createEl('p', 'page-desc', '가로축과 세로축의 이름·최솟값·최댓값·눈금 간격을 정한 뒤, 곡선을 잇고 중화점과 반당량점을 표시하세요.')
  );

  if (locked) {
    card.appendChild(renderLockedBanner(state.stage4Submission.submittedAt));
  }

  if (!pointCheck.valid) {
    card.appendChild(createEl('div', 'notice-box', '먼저 10번 페이지에서 점을 5개 이상 골라 주세요.'));
    const goBack = createEl('button', 'btn btn-primary', '10번 표 만들기로 이동');
    goBack.type = 'button';
    goBack.style.marginTop = '12px';
    goBack.addEventListener('click', () => navigate('#/p/10'));
    card.appendChild(goBack);
    updateNextGate({ allowed: false, reason: '10번에서 점을 5개 이상 먼저 골라 주세요.' });
    return card;
  }

  let pickMode = null; // null | 'eq' | 'halfEq'

  const axisSection = createEl('div', 'lab-panel');
  axisSection.style.marginTop = '20px';
  axisSection.appendChild(createEl('h2', 'section-title', '1. 축 이름과 눈금 설정'));

  const axisGrid = createEl('div', 'axis-grid');
  const g = state.stage4.graph;

  function makeAxisField(label, key) {
    const field = createEl('div', 'axis-field');
    const lbl = createEl('label', 'summary-label', label);
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'cell-input';
    input.value = g[key] ?? '';
    input.disabled = locked;
    input.addEventListener('input', () => {
      if (locked) return;
      mutateStage4(state, (s4) => {
        s4.graph[key] = input.value;
      });
      saveState(state);
      refreshGraphArea();
    });
    field.append(lbl, input);
    return field;
  }

  axisGrid.append(
    makeAxisField('가로축 이름', 'xLabel'),
    makeAxisField('가로축 최솟값', 'xMin'),
    makeAxisField('가로축 최댓값', 'xMax'),
    makeAxisField('가로축 눈금 간격', 'xStep'),
    makeAxisField('세로축 이름', 'yLabel'),
    makeAxisField('세로축 최솟값', 'yMin'),
    makeAxisField('세로축 최댓값', 'yMax'),
    makeAxisField('세로축 눈금 간격', 'yStep')
  );

  const axisError = createEl('div', 'notice-box');
  axisError.hidden = true;
  axisSection.append(axisGrid, axisError);
  card.appendChild(axisSection);

  // 도구 버튼 + 그래프 영역
  const graphSection = createEl('div', 'section-block');
  graphSection.appendChild(createEl('h2', 'section-title', '2. 점 확인, 곡선 잇기, 주요 지점 표시'));

  const toolBar = createEl('div', 'lab-actions');
  const curveBtn = createEl('button', 'btn', '곡선 잇기');
  curveBtn.type = 'button';
  const eqBtn = createEl('button', 'btn', '중화점 표시');
  eqBtn.type = 'button';
  const halfEqBtn = createEl('button', 'btn', '반당량점 표시');
  halfEqBtn.type = 'button';
  toolBar.append(curveBtn, eqBtn, halfEqBtn);

  const pickGuide = createEl('div', 'pick-guide');
  pickGuide.hidden = true;

  const graphSlot = createEl('div', 'section-block');
  const readouts = createEl('div', 'summary-grid');

  graphSection.append(toolBar, pickGuide, graphSlot, readouts);
  card.appendChild(graphSection);

  curveBtn.addEventListener('click', () => {
    if (locked) return;
    mutateStage4(state, (s4) => {
      s4.graph.connectCurve = !s4.graph.connectCurve;
    });
    saveState(state);
    refreshGraphArea();
  });

  eqBtn.addEventListener('click', () => {
    if (locked) return;
    pickMode = pickMode === 'eq' ? null : 'eq';
    refreshGraphArea();
  });

  halfEqBtn.addEventListener('click', () => {
    if (locked) return;
    pickMode = pickMode === 'halfEq' ? null : 'halfEq';
    refreshGraphArea();
  });

  function syncGate(axesValid) {
    if (locked) {
      updateNextGate({ allowed: true, reason: '' });
      return;
    }
    if (!axesValid) {
      updateNextGate({ allowed: false, reason: '가로축과 세로축의 이름, 최솟값, 최댓값, 눈금 간격을 올바르게 정해 주세요.' });
      return;
    }
    if (!state.stage4.graph.connectCurve) {
      updateNextGate({ allowed: false, reason: '[곡선 잇기] 버튼을 눌러 점을 순서대로 이어 주세요.' });
      return;
    }
    if (!state.stage4.graph.eqPoint) {
      updateNextGate({ allowed: false, reason: '[중화점 표시]를 누른 뒤 그래프 위에서 중화점 위치를 클릭해 주세요.' });
      return;
    }
    if (!state.stage4.graph.halfEqPoint) {
      updateNextGate({ allowed: false, reason: '[반당량점 표시]를 누른 뒤 그래프 위에서 반당량점 위치를 클릭해 주세요.' });
      return;
    }
    updateNextGate({ allowed: true, reason: '' });
  }

  function refreshGraphArea() {
    const graphState = state.stage4.graph;
    const axesCheck = validateGraphAxes(graphState);

    curveBtn.disabled = locked || !axesCheck.valid;
    eqBtn.disabled = locked || !axesCheck.valid;
    halfEqBtn.disabled = locked || !axesCheck.valid;

    curveBtn.className = graphState.connectCurve ? 'btn btn-primary' : 'btn';
    curveBtn.textContent = graphState.connectCurve ? '곡선 잇기 완료 (다시 누르면 해제)' : '곡선 잇기';

    eqBtn.className = pickMode === 'eq' ? 'btn btn-primary' : 'btn';
    halfEqBtn.className = pickMode === 'halfEq' ? 'btn btn-primary' : 'btn';

    if (pickMode === 'eq') {
      pickGuide.hidden = false;
      pickGuide.textContent = '그래프 위에서 중화점이라고 생각하는 위치를 클릭하세요.';
    } else if (pickMode === 'halfEq') {
      pickGuide.hidden = false;
      pickGuide.textContent = '그래프 위에서 반당량점이라고 생각하는 위치를 클릭하세요.';
    } else {
      pickGuide.hidden = true;
    }

    if (!axesCheck.valid) {
      axisError.hidden = false;
      axisError.textContent = axesCheck.error;
      graphSlot.replaceChildren(
        createEl('div', 'skeleton-box', '위에서 축 이름과 눈금 범위를 모두 입력하면 그래프가 나타납니다.')
      );
      readouts.replaceChildren();
      syncGate(false);
      return;
    }

    axisError.hidden = true;
    const graphEl = renderCustomAxisGraph({
      axes: axesCheck.axes,
      points: validPoints,
      connectCurve: graphState.connectCurve,
      eqPoint: graphState.eqPoint,
      halfEqPoint: graphState.halfEqPoint,
      pickMode: locked ? null : pickMode,
      onPlotClick: (pt) => {
        if (locked || !pickMode) return;
        const targetMode = pickMode;
        mutateStage4(state, (s4) => {
          if (targetMode === 'eq') {
            s4.graph.eqPoint = pt;
          } else if (targetMode === 'halfEq') {
            s4.graph.halfEqPoint = pt;
          }
        });
        pickMode = null;
        saveState(state);
        refreshGraphArea();
      }
    });
    graphSlot.replaceChildren(graphEl);

    const eqItem = createEl('div', 'summary-item');
    eqItem.append(
      createEl('span', 'summary-label', '표시한 중화점'),
      createEl(
        'span',
        'summary-value',
        graphState.eqPoint
          ? `부피 ${graphState.eqPoint.volumeMl.toFixed(2)} mL, pH ${graphState.eqPoint.ph.toFixed(2)}`
          : '아직 표시하지 않음'
      )
    );

    const halfItem = createEl('div', 'summary-item');
    halfItem.append(
      createEl('span', 'summary-label', '표시한 반당량점'),
      createEl(
        'span',
        'summary-value',
        graphState.halfEqPoint
          ? `부피 ${graphState.halfEqPoint.volumeMl.toFixed(2)} mL, pH ${graphState.halfEqPoint.ph.toFixed(2)}`
          : '아직 표시하지 않음'
      )
    );

    readouts.replaceChildren(eqItem, halfItem);
    syncGate(true);
  }

  refreshGraphArea();
  return card;
}
