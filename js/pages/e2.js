import { CONFIG } from '../config.js';
import { INDICATORS, applyPhMeasurementError, applyVolumeMeasurementError, getIndicatorColor } from '../chem.js';
import { canAddEvalTitrant, endEvalRun, isEvalRunEnded, validateEvalSetup } from '../flow.js';
import { loadState, saveState, recordEvent, prepareEvalCurve, evalPhAt } from '../state.js';
import { renderTitrationGraph } from '../graph.js';
import { createEl } from '../ui.js';
import { needStartCard } from './evalcommon.js';

export async function prepare() {
  const state = loadState();
  if (state.eval.started && state.eval.titrantConc) {
    await prepareEvalCurve(state.eval.titrantConc);
  }
}

export function render({ navigate, updateNextGate }) {
  const state = loadState();
  if (!state.eval.started) {
    return needStartCard('7차시 평가 · E2', navigate, updateNextGate);
  }
  const ev = state.eval;
  const card = createEl('section', 'page-card');
  card.append(
    createEl('p', 'page-kicker eval', '7차시 평가 · E2'),
    createEl('h1', 'page-title', '평가 실험대 (딱 1회)'),
    createEl('p', 'page-desc', '실험은 한 번만 할 수 있어요. 천천히 넣으면서 관찰하고, 종말점을 표시한 뒤 [실험 끝내기]를 누르세요.')
  );

  const setup = validateEvalSetup(state);
  if (!setup.valid) {
    card.appendChild(createEl('div', 'notice-box', `E1에서 시약을 먼저 골라 주세요. ${setup.reason}`));
    updateNextGate({ allowed: false, reason: 'E1을 먼저 마쳐 주세요.' });
    return card;
  }

  if (!ev.points.length) {
    ev.startedAt = new Date().toISOString();
    ev.points = [{ seq: 0, volumeMl: 0, ph: applyPhMeasurementError(evalPhAt(ev.titrantConc, 0), ev.errorMode) }];
    saveState(state);
  }

  const ind = INDICATORS[ev.indicator] || INDICATORS.none;
  const chips = createEl('div', 'lab-status-bar');
  chips.append(
    createEl('span', 'lab-chip', `표준 용액: NaOH ${ev.titrantConc.toFixed(3)} M`),
    createEl('span', 'lab-chip', `지시약: ${ind.name}`),
    createEl('span', 'lab-chip', `시료: ${ev.sampleVolumeMl ?? 20} mL`)
  );
  card.appendChild(chips);

  const ended = isEvalRunEnded(state);
  if (ended) {
    card.appendChild(createEl('div', 'readonly-banner', '평가 실험을 끝냈어요. 다시 실험할 수 없어요.'));
  }

  const grid = createEl('div', 'lab-grid');
  const left = createEl('div', 'lab-panel');
  const right = createEl('div', 'lab-panel');

  const meterRow = createEl('div', 'meter-row');
  const volBox = createEl('div', 'meter-box');
  const volVal = createEl('span', 'meter-value');
  volBox.append(createEl('span', 'meter-label', '넣은 NaOH 부피'), volVal);
  const phBox = createEl('div', 'meter-box');
  const phVal = createEl('span', 'meter-value');
  phBox.append(createEl('span', 'meter-label', 'pH 미터 (상시 표시)'), phVal);
  meterRow.append(volBox, phBox);

  const flask = createEl('div', 'flask-stage');
  const flaskVisual = createEl('div', 'flask-visual');
  const liquid = createEl('div', 'flask-liquid');
  flaskVisual.appendChild(liquid);
  const colorTitle = createEl('div', 'summary-value');
  const colorInfo = createEl('div');
  colorInfo.append(colorTitle, createEl('div', 'choice-card-sub', ind.range ? `지시약 변색 범위: ${ind.rangeLabel}` : '지시약 없음'));
  flask.append(flaskVisual, colorInfo);

  const buret = createEl('div', 'buret-controls');
  const btns = [];
  for (const inc of [{ label: '1방울\n0.05 mL', ml: 0.05 }, { label: '0.5 mL', ml: 0.5 }, { label: '1.0 mL', ml: 1.0 }]) {
    const b = createEl('button', 'btn btn-primary buret-btn', inc.label);
    b.type = 'button';
    b.style.whiteSpace = 'pre-line';
    b.addEventListener('click', () => add(inc.ml));
    btns.push(b);
    buret.appendChild(b);
  }

  const actions = createEl('div', 'lab-actions');
  const endpointBtn = createEl('button', 'btn', '종말점 표시');
  endpointBtn.type = 'button';
  const finishBtn = createEl('button', 'btn btn-danger', '실험 끝내기');
  finishBtn.type = 'button';
  actions.append(endpointBtn, finishBtn);
  const badge = createEl('div', 'endpoint-badge');

  const confirmBox = createEl('div', 'inline-confirm');
  confirmBox.hidden = true;
  const yes = createEl('button', 'btn btn-danger', '끝내기');
  yes.type = 'button';
  const no = createEl('button', 'btn', '취소');
  no.type = 'button';
  const ca = createEl('div', 'inline-confirm-actions');
  ca.append(yes, no);
  confirmBox.append(createEl('p', '', '실험을 끝낼까요? 끝내면 더 넣거나 다시 할 수 없어요.'), ca);

  left.append(meterRow, flask, buret, actions, badge, confirmBox);

  const graphSlot = createEl('div');
  const log = createEl('div', 'points-log');
  right.append(graphSlot, log);
  grid.append(left, right);
  card.appendChild(grid);

  function latest() {
    return ev.points[ev.points.length - 1];
  }

  function add(ml) {
    if (!canAddEvalTitrant(state) || latest().volumeMl >= CONFIG.maxBuretMl) return;
    const v = Math.min(CONFIG.maxBuretMl, Math.round((latest().volumeMl + ml) * 100) / 100);
    const ph = applyPhMeasurementError(evalPhAt(ev.titrantConc, v), ev.errorMode);
    ev.points.push({ seq: ev.points.length, volumeMl: v, ph });
    recordEvent(state, 'E2', 'add_titrant', { deltaMl: ml, volumeMl: v, ph: Number(ph.toFixed(2)) });
    saveState(state);
    refresh();
  }

  endpointBtn.addEventListener('click', () => {
    if (ended) return;
    ev.endpointVolume = Math.round(applyVolumeMeasurementError(latest().volumeMl, ev.errorMode) * 100) / 100;
    recordEvent(state, 'E2', 'mark_endpoint', { endpointVolume: ev.endpointVolume });
    saveState(state);
    refresh();
  });
  finishBtn.addEventListener('click', () => { confirmBox.hidden = false; });
  no.addEventListener('click', () => { confirmBox.hidden = true; });
  yes.addEventListener('click', () => {
    const res = endEvalRun(state);
    confirmBox.hidden = true;
    if (!res.ok) {
      badge.hidden = false;
      badge.textContent = res.error;
      return;
    }
    recordEvent(state, 'E2', 'end_eval_run', { endpointVolume: ev.endpointVolume });
    saveState(state);
    navigate('#/e/2');
  });

  function refresh() {
    const p = latest();
    volVal.textContent = `${p.volumeMl.toFixed(2)} mL`;
    phVal.textContent = p.ph.toFixed(2);
    const c = getIndicatorColor(ev.indicator, p.ph);
    liquid.style.backgroundColor = c.cssColor;
    colorTitle.textContent = `용액 색: ${c.label}`;
    const blocked = ended || p.volumeMl >= CONFIG.maxBuretMl;
    btns.forEach((b) => { b.disabled = blocked; });
    endpointBtn.disabled = ended;
    finishBtn.disabled = ended || ev.endpointVolume === null;
    endpointBtn.textContent = ev.endpointVolume === null ? '종말점 표시' : '종말점 다시 표시';
    badge.hidden = ev.endpointVolume === null;
    if (ev.endpointVolume !== null) badge.textContent = `표시한 종말점: ${ev.endpointVolume.toFixed(2)} mL`;

    graphSlot.replaceChildren(renderTitrationGraph({
      series: [{ label: '평가 실험 곡선', points: ev.points, color: '#7c3aed', endpointVolume: ev.endpointVolume }]
    }));
    const table = createEl('table', 'data-table');
    const thead = createEl('thead');
    const hr = createEl('tr');
    ['순서', '넣은 부피 (mL)', 'pH'].forEach((h) => hr.appendChild(createEl('th', '', h)));
    thead.appendChild(hr);
    const tbody = createEl('tbody');
    [...ev.points].reverse().forEach((pt) => {
      const tr = createEl('tr');
      tr.append(createEl('td', '', String(pt.seq)), createEl('td', '', pt.volumeMl.toFixed(2)), createEl('td', '', pt.ph.toFixed(2)));
      tbody.appendChild(tr);
    });
    table.append(thead, tbody);
    log.replaceChildren(table);

    updateNextGate(ended
      ? { allowed: true, reason: '' }
      : { allowed: false, reason: '종말점을 표시하고 [실험 끝내기]를 눌러야 다음으로 갈 수 있어요.' });
  }
  refresh();
  return card;
}
