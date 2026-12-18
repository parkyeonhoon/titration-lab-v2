import { isEvalRunEnded, isEvalSubmitted, validateEvalAnalysis } from '../flow.js';
import { loadState, saveState } from '../state.js';
import { renderCustomAxisGraph } from '../graph.js';
import { createEl } from '../ui.js';
import { needStartCard, evalLockedBanner } from './evalcommon.js';

export function render({ navigate, updateNextGate }) {
  const state = loadState();
  if (!state.eval.started) {
    return needStartCard('7차시 평가 · E3', navigate, updateNextGate);
  }
  const ev = state.eval;
  const locked = isEvalSubmitted(state);

  const card = createEl('section', 'page-card');
  card.append(
    createEl('p', 'page-kicker eval', '7차시 평가 · E3'),
    createEl('h1', 'page-title', '표와 그래프'),
    createEl('p', 'page-desc', '실험 기록에서 그래프에 쓸 점을 5개 이상 골라 체크하고, 그래프 위에 중화점과 반당량점을 표시하세요.')
  );
  if (!isEvalRunEnded(state)) {
    card.appendChild(createEl('div', 'notice-box', 'E2에서 실험을 먼저 끝내 주세요.'));
    updateNextGate({ allowed: false, reason: 'E2 실험을 먼저 끝내 주세요.' });
    return card;
  }
  if (locked) {
    card.appendChild(evalLockedBanner(state));
  }

  const grid = createEl('div', 'lab-grid');
  const left = createEl('div', 'lab-panel');
  const right = createEl('div', 'lab-panel');
  left.appendChild(createEl('h2', 'section-title', `실험 기록 (총 ${ev.points.length}개)`));
  const wrap = createEl('div', 'points-log');
  wrap.style.maxHeight = '440px';
  const table = createEl('table', 'data-table');
  const thead = createEl('thead');
  const hr = createEl('tr');
  ['선택', '순서', '넣은 부피 (mL)', 'pH'].forEach((h) => hr.appendChild(createEl('th', '', h)));
  thead.appendChild(hr);
  const tbody = createEl('tbody');
  const selected = new Set(ev.selectedSeqs);
  for (const pt of ev.points) {
    const tr = createEl('tr');
    const td = createEl('td');
    const label = createEl('label', 'check-cell-label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.className = 'point-checkbox';
    box.checked = selected.has(pt.seq);
    box.disabled = locked;
    box.setAttribute('aria-label', `${pt.seq}번 점 선택`);
    box.addEventListener('change', () => {
      if (box.checked) selected.add(pt.seq); else selected.delete(pt.seq);
      state.eval.selectedSeqs = [...selected].sort((a, b) => a - b);
      saveState(state);
      drawGraph();
    });
    label.appendChild(box);
    td.appendChild(label);
    tr.append(td, createEl('td', '', String(pt.seq)), createEl('td', '', pt.volumeMl.toFixed(2)), createEl('td', '', pt.ph.toFixed(2)));
    tbody.appendChild(tr);
  }
  table.append(thead, tbody);
  wrap.appendChild(table);
  left.appendChild(wrap);

  let pickMode = null;
  const tools = createEl('div', 'lab-actions');
  const eqBtn = createEl('button', 'btn', '중화점 표시');
  eqBtn.type = 'button';
  const halfBtn = createEl('button', 'btn', '반당량점 표시');
  halfBtn.type = 'button';
  tools.append(eqBtn, halfBtn);
  const guide = createEl('div', 'pick-guide');
  const graphSlot = createEl('div');
  const readout = createEl('p', 'choice-card-sub');
  right.append(createEl('h2', 'section-title', '그래프'), locked ? createEl('span') : tools, guide, graphSlot, readout);
  grid.append(left, right);
  card.appendChild(grid);

  eqBtn.addEventListener('click', () => { pickMode = pickMode === 'eq' ? null : 'eq'; drawGraph(); });
  halfBtn.addEventListener('click', () => { pickMode = pickMode === 'halfEq' ? null : 'halfEq'; drawGraph(); });

  function drawGraph() {
    const pts = ev.points.filter((p) => selected.has(p.seq)).sort((a, b) => a.volumeMl - b.volumeMl);
    const xMax = Math.max(10, Math.ceil((Math.max(0, ...ev.points.map((p) => p.volumeMl)) + 2) / 5) * 5);
    eqBtn.className = pickMode === 'eq' ? 'btn btn-primary' : 'btn';
    halfBtn.className = pickMode === 'halfEq' ? 'btn btn-primary' : 'btn';
    guide.hidden = !pickMode;
    guide.textContent = pickMode === 'eq' ? '그래프에서 중화점이라고 생각하는 위치를 누르세요.' : '그래프에서 반당량점이라고 생각하는 위치를 누르세요.';
    graphSlot.replaceChildren(renderCustomAxisGraph({
      axes: { xLabel: 'NaOH 부피 (mL)', xMin: 0, xMax, xStep: 5, yLabel: 'pH', yMin: 0, yMax: 14, yStep: 2 },
      points: pts,
      connectCurve: pts.length >= 2,
      eqPoint: ev.eqPoint,
      halfEqPoint: ev.halfEqPoint,
      pickMode: locked ? null : pickMode,
      onPlotClick: (pt) => {
        if (locked || !pickMode) return;
        if (pickMode === 'eq') state.eval.eqPoint = pt; else state.eval.halfEqPoint = pt;
        pickMode = null;
        saveState(state);
        drawGraph();
      }
    }));
    const f = (p) => (p ? `${p.volumeMl.toFixed(2)} mL, pH ${p.ph.toFixed(2)}` : '아직 표시 안 함');
    readout.textContent = `중화점: ${f(ev.eqPoint)} · 반당량점: ${f(ev.halfEqPoint)}`;
    const check = validateEvalAnalysis(state);
    updateNextGate({ allowed: check.valid, reason: check.reason });
  }
  drawGraph();
  return card;
}
