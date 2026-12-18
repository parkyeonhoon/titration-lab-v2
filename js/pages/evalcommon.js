import { createEl } from '../ui.js';

export function evalLockedBanner(state) {
  const t = state.evalSubmission?.submittedAt;
  return createEl('div', 'readonly-banner', `평가를 제출해서 읽기 전용이에요${t ? ` (${new Date(t).toLocaleString('ko-KR')})` : ''}. 제출한 내용은 바꿀 수 없어요.`);
}

export function needStartCard(kicker, navigate, updateNextGate) {
  const card = createEl('section', 'page-card');
  card.append(
    createEl('p', 'page-kicker', kicker),
    createEl('h1', 'page-title', '먼저 평가를 시작해 주세요'),
    createEl('p', 'page-desc', 'E0 페이지에서 [평가 시작]을 누르면 진행할 수 있어요.')
  );
  const btn = createEl('button', 'btn btn-primary', 'E0 페이지로 이동');
  btn.type = 'button';
  btn.style.marginTop = '18px';
  btn.addEventListener('click', () => navigate('#/e/0'));
  card.appendChild(btn);
  updateNextGate({ allowed: false, reason: '평가를 먼저 시작해 주세요.' });
  return card;
}
