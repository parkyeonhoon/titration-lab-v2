import { buildComparisonRows, validateDecisions, isFinalLocked } from '../flow.js';
import { loadState, saveState } from '../state.js';
import { createEl } from '../ui.js';
import { INDICATOR_NAMES, needAiResultCard, finalLockedBanner, segmented } from './stage5common.js';

export function render({ navigate, updateNextGate }) {
  const state = loadState();
  if (!state.stage5.aiResult) {
    return needAiResultCard('5차시 · 16번 페이지', navigate, updateNextGate);
  }
  const locked = isFinalLocked(state);

  const card = createEl('section', 'page-card');
  card.append(
    createEl('p', 'page-kicker', '5차시 · 16번 페이지'),
    createEl('h1', 'page-title', '받아들일까, 말까?'),
    createEl('p', 'page-desc', '항목마다 AI 결과를 받아들일지, 내 결과를 유지할지 정하고 그 근거를 적어 주세요. 근거에는 데이터(부피, pH)나 화학 개념을 꼭 넣어 보세요. 결과가 같아도 왜 믿을 수 있는지 적어요.')
  );
  if (locked) {
    card.appendChild(finalLockedBanner(state.finalSubmission.submittedAt));
  }

  const rows = buildComparisonRows(state, INDICATOR_NAMES);
  const list = createEl('div', 'compare-list');
  for (const row of rows) {
    const current = state.stage5.decisions[row.id] || { decision: null, reason: '' };
    const item = createEl('div', 'compare-item');
    item.appendChild(createEl('h2', 'section-title', row.label));
    item.appendChild(createEl('p', 'compare-summary', `내 결과: ${row.mineText}   ·   AI 결과: ${row.aiText}   ·   내가 본 차이: ${state.stage5.differences[row.id] === 'same' ? '같다' : state.stage5.differences[row.id] === 'different' ? '다르다' : '미선택'}`));
    item.appendChild(segmented(
      [{ value: 'accept', title: 'AI 결과 받아들이기' }, { value: 'reject', title: '내 결과 유지하기' }],
      current.decision,
      locked,
      (val) => {
        state.stage5.decisions[row.id] = { ...(state.stage5.decisions[row.id] || { reason: '' }), decision: val };
        saveState(state);
        syncGate();
      }
    ));
    const label = createEl('label', 'field-label', '이렇게 결정한 근거');
    const ta = createEl('textarea', 'text-area');
    ta.value = current.reason || '';
    ta.disabled = locked;
    ta.addEventListener('input', () => {
      state.stage5.decisions[row.id] = { ...(state.stage5.decisions[row.id] || { decision: null }), reason: ta.value };
      saveState(state);
      syncGate();
    });
    const field = createEl('div', 'section-block');
    field.append(label, ta);
    item.appendChild(field);
    list.appendChild(item);
  }
  card.appendChild(list);

  function syncGate() {
    const check = validateDecisions(state);
    updateNextGate({ allowed: check.valid, reason: check.reason });
  }
  syncGate();
  return card;
}
