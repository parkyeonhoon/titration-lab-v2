import { buildComparisonRows, validateDifferences, isFinalLocked } from '../flow.js';
import { loadState, saveState } from '../state.js';
import { createEl } from '../ui.js';
import { INDICATOR_NAMES, needAiResultCard, finalLockedBanner, segmented } from './stage5common.js';

export function render({ navigate, updateNextGate }) {
  const state = loadState();
  if (!state.stage5.aiResult) {
    return needAiResultCard('5차시 · 15번 페이지', navigate, updateNextGate);
  }
  const locked = isFinalLocked(state);

  const card = createEl('section', 'page-card');
  card.append(
    createEl('p', 'page-kicker', '5차시 · 15번 페이지'),
    createEl('h1', 'page-title', '차이 찾기'),
    createEl('p', 'page-desc', '항목마다 4차시에 제출한 내 결과와 AI 결과를 나란히 보고, 같은지 다른지 직접 판단해 보세요. 숫자가 조금 다르다면 그 차이가 의미 있는 차이인지도 생각해 보세요.')
  );
  if (locked) {
    card.appendChild(finalLockedBanner(state.finalSubmission.submittedAt));
  }

  const rows = buildComparisonRows(state, INDICATOR_NAMES);
  const list = createEl('div', 'compare-list');
  for (const row of rows) {
    const item = createEl('div', 'compare-item');
    item.appendChild(createEl('h2', 'section-title', row.label));
    const sides = createEl('div', 'compare-sides');
    const mine = createEl('div', 'compare-side mine');
    mine.append(createEl('span', 'summary-label', '내 결과 (13번 제출)'), createEl('span', 'summary-value', row.mineText));
    const ai = createEl('div', 'compare-side ai');
    ai.append(createEl('span', 'summary-label', 'AI 결과'), createEl('span', 'summary-value', row.aiText));
    sides.append(mine, ai);
    item.appendChild(sides);
    item.appendChild(segmented(
      [{ value: 'same', title: '같다' }, { value: 'different', title: '다르다' }],
      state.stage5.differences[row.id],
      locked,
      (val) => {
        state.stage5.differences[row.id] = val;
        saveState(state);
        syncGate();
      }
    ));
    list.appendChild(item);
  }
  card.appendChild(list);

  function syncGate() {
    const check = validateDifferences(state);
    updateNextGate({ allowed: check.valid, reason: check.reason });
  }
  syncGate();
  return card;
}
