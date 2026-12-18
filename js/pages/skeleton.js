/**
 * 1차 뼈대 화면을 렌더링하는 공통 도우미
 * @param {{ kicker: string, title: string, description: string, isTeacher?: boolean }} info
 * @returns {HTMLElement}
 */
export function renderSkeletonPage({ kicker, title, description, isTeacher = false }) {
  const card = document.createElement('section');
  card.className = 'page-card';

  const kickerEl = document.createElement('p');
  kickerEl.className = isTeacher ? 'page-kicker teacher' : 'page-kicker';
  kickerEl.textContent = kicker;

  const titleEl = document.createElement('h1');
  titleEl.className = 'page-title';
  titleEl.textContent = title;

  const descEl = document.createElement('p');
  descEl.className = 'page-desc';
  descEl.textContent = description;

  card.append(kickerEl, titleEl, descEl);
  return card;
}
