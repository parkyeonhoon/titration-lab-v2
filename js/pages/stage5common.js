/**
 * 5차시(14~17번) 공용 도우미
 */
import { INDICATORS } from '../chem.js';
import { createEl } from '../ui.js';

export const INDICATOR_NAMES = Object.fromEntries(
  Object.values(INDICATORS).map((ind) => [ind.id, ind.name])
);

export function needAiResultCard(kicker, navigate, updateNextGate) {
  const card = createEl('section', 'page-card');
  card.append(
    createEl('p', 'page-kicker', kicker),
    createEl('h1', 'page-title', '먼저 AI 결과를 받아 주세요'),
    createEl('p', 'page-desc', '14번 페이지에서 AI 결과를 받은 뒤에 비교할 수 있어요.')
  );
  const btn = createEl('button', 'btn btn-primary', '14번 페이지로 이동');
  btn.type = 'button';
  btn.style.marginTop = '18px';
  btn.addEventListener('click', () => navigate('#/p/14'));
  card.appendChild(btn);
  updateNextGate({ allowed: false, reason: 'AI 결과를 먼저 받아 주세요.' });
  return card;
}

export function finalLockedBanner(submittedAt) {
  const t = submittedAt ? ` (${new Date(submittedAt).toLocaleString('ko-KR')})` : '';
  return createEl('div', 'readonly-banner', `최종 해석을 제출해서 읽기 전용이에요${t}. 제출한 내용은 바꿀 수 없어요.`);
}

export function segmented(options, selected, disabled, onPick) {
  const wrap = createEl('div', 'segmented');
  const btns = [];
  for (const opt of options) {
    const b = createEl('button', opt.value === selected ? 'seg-btn selected' : 'seg-btn', opt.title);
    b.type = 'button';
    b.disabled = disabled;
    b.addEventListener('click', () => {
      if (disabled) return;
      btns.forEach((x) => x.classList.remove('selected'));
      b.classList.add('selected');
      onPick(opt.value);
    });
    btns.push(b);
    wrap.appendChild(b);
  }
  return wrap;
}
