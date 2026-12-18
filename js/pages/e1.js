import { INDICATORS, TITRANT_CONCS } from '../chem.js';
import { canChangeEvalReagents, validateEvalSetup, isEvalRunEnded } from '../flow.js';
import { loadState, saveState } from '../state.js';
import { createEl, renderChoiceWithReason } from '../ui.js';
import { needStartCard } from './evalcommon.js';

export function render({ navigate, updateNextGate }) {
  const state = loadState();
  if (!state.eval.started) {
    return needStartCard('7차시 평가 · E1', navigate, updateNextGate);
  }
  const ev = state.eval;
  const frozen = !canChangeEvalReagents(state);

  const card = createEl('section', 'page-card');
  card.append(
    createEl('p', 'page-kicker eval', '7차시 평가 · E1'),
    createEl('h1', 'page-title', '시약 고르기'),
    createEl('p', 'page-desc', `미지 시료 ${ev.sampleVolumeMl ?? 20} mL가 준비되어 있어요. 표준 용액 농도와 지시약을 고르고 이유를 적으세요.`)
  );
  if (frozen) {
    card.appendChild(createEl('div', 'readonly-banner', '실험을 시작해서 시약을 바꿀 수 없어요.'));
  }

  const s1 = createEl('div', 'section-block');
  s1.appendChild(createEl('h2', 'section-title', '1. 표준 용액(NaOH) 농도'));
  s1.appendChild(renderChoiceWithReason({
    options: TITRANT_CONCS.map((c) => ({ value: c, title: `${c.toFixed(3)} M` })),
    selectedValue: ev.titrantConc,
    onSelect: (v) => { state.eval.titrantConc = v; saveState(state); syncGate(); },
    reasonLabel: '고른 이유',
    reasonPlaceholder: '',
    reasonValue: ev.titrantReason,
    onReasonInput: (t) => { state.eval.titrantReason = t; saveState(state); syncGate(); },
    disabled: frozen
  }));
  card.appendChild(s1);

  const s2 = createEl('div', 'section-block');
  s2.appendChild(createEl('h2', 'section-title', '2. 지시약'));
  s2.appendChild(renderChoiceWithReason({
    options: Object.values(INDICATORS).map((ind) => ({ value: ind.id, title: ind.name })),
    selectedValue: ev.indicator,
    onSelect: (v) => { state.eval.indicator = v; saveState(state); syncGate(); },
    reasonLabel: '고른 이유',
    reasonPlaceholder: '',
    reasonValue: ev.indicatorReason,
    onReasonInput: (t) => { state.eval.indicatorReason = t; saveState(state); syncGate(); },
    disabled: frozen
  }));
  card.appendChild(s2);

  function syncGate() {
    const check = validateEvalSetup(state);
    updateNextGate({ allowed: check.valid, reason: check.reason });
  }
  syncGate();
  return card;
}
