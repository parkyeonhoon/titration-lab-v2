import { loadState, saveState, recordEvent } from '../state.js';
import { createEl } from '../ui.js';

const QUESTIONS = [
  ['ai_help', 'AI 조교(질문 모드)의 질문이 생각하는 데 도움이 된 순간이 있었나요? 아쉬웠던 점은요?'],
  ['ai_judge', '5차시에 AI 결과를 받아들이거나 거부할 때, 무엇을 가장 중요한 근거로 삼았나요?'],
  ['real_vs_virtual', '실제 적정 실험 영상과 가상 실험을 비교해 보세요. 가상 실험실에서 경험하지 못한 것은 무엇인가요?']
];

export function render({ updateNextGate }) {
  const state = loadState();
  const answers = state.reflection.answers;

  const card = createEl('section', 'page-card');
  card.append(
    createEl('p', 'page-kicker', '6차시 · 18번 페이지'),
    createEl('h1', 'page-title', '성찰'),
    createEl('p', 'page-desc', '지금까지의 탐구를 돌아보며 자유롭게 적어 보세요. 이 페이지는 점수에 들어가지 않아요.')
  );

  const status = createEl('p', 'choice-card-sub', state.reflection.savedAt ? `마지막 저장: ${new Date(state.reflection.savedAt).toLocaleString('ko-KR')}` : '');
  let saveTimer = null;

  for (const [key, label] of QUESTIONS) {
    const block = createEl('div', 'section-block');
    const l = createEl('label', 'field-label', label);
    const ta = createEl('textarea', 'text-area');
    ta.value = answers[key] || '';
    ta.addEventListener('input', () => {
      answers[key] = ta.value;
      state.reflection.savedAt = new Date().toISOString();
      saveState(state);
      clearTimeout(saveTimer);
      // 다 쓰고 잠시 멈추면 선생님이 볼 수 있게 기록에 남긴다.
      saveTimer = setTimeout(() => {
        const fresh = loadState();
        recordEvent(fresh, 18, 'reflection_saved', { answers: fresh.reflection.answers });
        saveState(fresh);
        status.textContent = `마지막 저장: ${new Date().toLocaleString('ko-KR')}`;
      }, 2500);
      updateNextGate({ allowed: true, reason: '' });
    });
    block.append(l, ta);
    card.appendChild(block);
  }
  card.appendChild(status);
  updateNextGate({ allowed: true, reason: '' });
  return card;
}
