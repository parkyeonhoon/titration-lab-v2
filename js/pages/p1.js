import { CONFIG } from '../config.js';
import { loadState, saveState, recordEvent } from '../state.js';
import { createEl } from '../ui.js';

const CONCEPTS = [
  {
    title: '중화 반응',
    body: '산의 H⁺와 염기의 OH⁻가 1 : 1로 만나 물(H₂O)이 되는 반응이에요. 이번 실험에서는 미지의 산에 NaOH 수용액을 조금씩 넣어요.'
  },
  {
    title: '중화 적정과 표준 용액',
    body: '농도를 정확히 아는 용액(표준 용액, 여기서는 NaOH)을 뷰렛으로 넣어, 농도를 모르는 용액의 농도를 알아내는 방법이에요. 1가 산과 1가 염기라면 산의 몰수 = 넣은 NaOH의 몰수가 되는 순간을 찾으면 돼요.'
  },
  {
    title: '중화점과 종말점',
    body: '산과 염기가 화학 반응식의 비율대로 정확히 반응한 지점이 중화점이에요. 실험에서 지시약 색이나 pH 변화를 보고 "여기서 멈춘다"고 정한 지점은 종말점이라고 해요. 둘이 얼마나 가까운지가 실험의 정확도를 결정해요.'
  },
  {
    title: '지시약과 pH 미터',
    body: '지시약은 정해진 pH 범위(변색 범위)에서 색이 바뀌어요. pH 미터는 넣을 때마다 pH 값을 숫자로 보여 줘요. 이 실험실에서는 pH 미터가 항상 켜져 있고, 지시약은 고르지 않아도 돼요.'
  }
];

const LIMITS = [
  '이 실험실은 컴퓨터 계산(25 °C, 이상적인 용액)으로 pH를 보여 줘요. 실제 실험의 손 조작(뷰렛 꼭지 다루기, 흔들어 섞기)은 연습할 수 없어요.',
  '실제 실험에서 생기는 여러 가지 오차를 모두 재현하지는 못해요. 선생님이 켜면 작은 측정 오차(±0.02)만 더해져요.',
  '그래서 6차시에 실제 적정 실험 영상을 보고 가상 실험과 비교해 볼 거예요.'
];

const CHECKS = [
  '실험실 안의 기록(넣은 부피, pH, 고른 이유)은 선생님이 볼 수 있어요.',
  'AI 조교는 정답 대신 생각할 거리를 질문으로 줘요. 4차시와 평가 시간에는 AI 조교를 쓸 수 없어요.',
  '이 실험실은 실제 실험을 대신하는 연습 도구이고, 한계가 있다는 것을 알았어요.'
];

export function render({ updateNextGate }) {
  const state = loadState();
  state.theoryChecks = state.theoryChecks || {};

  const card = createEl('section', 'page-card');
  card.append(
    createEl('p', 'page-kicker', '1차시 · 1번 페이지'),
    createEl('h1', 'page-title', '이론 학습'),
    createEl('p', 'page-desc', '중화 적정의 원리와 이 가상 실험실을 쓰는 방법을 확인해요.')
  );

  if (CONFIG.theoryVideoUrl) {
    const video = createEl('div', 'video-frame');
    const iframe = document.createElement('iframe');
    iframe.src = CONFIG.theoryVideoUrl;
    iframe.title = '중화 적정 이론 영상';
    iframe.allow = 'accelerometer; encrypted-media; picture-in-picture';
    iframe.allowFullscreen = true;
    video.appendChild(iframe);
    card.appendChild(video);
  }

  const conceptSection = createEl('div', 'section-block');
  conceptSection.appendChild(createEl('h2', 'section-title', '핵심 개념'));
  const grid = createEl('div', 'concept-grid');
  for (const c of CONCEPTS) {
    const item = createEl('div', 'concept-card');
    item.append(createEl('h3', 'concept-title', c.title), createEl('p', 'concept-body', c.body));
    grid.appendChild(item);
  }
  conceptSection.appendChild(grid);
  card.appendChild(conceptSection);

  const limitSection = createEl('div', 'section-block');
  limitSection.appendChild(createEl('h2', 'section-title', '이 가상 실험실의 한계'));
  const ul = createEl('ul', 'plain-list');
  for (const line of LIMITS) {
    ul.appendChild(createEl('li', '', line));
  }
  limitSection.appendChild(ul);
  card.appendChild(limitSection);

  const checkSection = createEl('div', 'section-block');
  checkSection.appendChild(createEl('h2', 'section-title', '안내 사항 확인'));
  CHECKS.forEach((text, i) => {
    const label = createEl('label', 'check-row');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.className = 'point-checkbox';
    box.checked = Boolean(state.theoryChecks[i]);
    box.addEventListener('change', () => {
      state.theoryChecks[i] = box.checked;
      if (CHECKS.every((_, j) => state.theoryChecks[j])) {
        recordEvent(state, 1, 'theory_checked', {});
      }
      saveState(state);
      syncGate();
    });
    label.append(box, createEl('span', '', text));
    checkSection.appendChild(label);
  });
  card.appendChild(checkSection);

  function syncGate() {
    const done = CHECKS.every((_, i) => state.theoryChecks[i]);
    updateNextGate({ allowed: done, reason: done ? '' : '안내 사항을 모두 확인하고 체크해 주세요.' });
  }
  syncGate();
  return card;
}
