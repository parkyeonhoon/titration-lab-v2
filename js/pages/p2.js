import { loadState, saveState } from '../state.js';
import { createEl } from '../ui.js';

const AI_TIMELINE = [
  ['1~3차시', '질문 모드', '궁금한 점을 물으면 정답 대신 생각할 거리를 질문으로 돌려줘요.'],
  ['4차시', '잠금', 'AI 없이 내 힘으로 표·그래프를 만들고 해석해요.'],
  ['5차시', '비교 모드', '내 해석을 제출한 뒤, 같은 데이터로 AI가 만든 결과와 비교하고 받아들일지 정해요.'],
  ['7차시 평가', '잠금', 'AI 없이 혼자 실험하고 해석해요.']
];

export function render({ updateNextGate }) {
  const state = loadState();
  state.plan = state.plan || { titrant: '', indicator: '', question: '' };

  const card = createEl('section', 'page-card');
  card.append(
    createEl('p', 'page-kicker', '2차시 · 2번 페이지'),
    createEl('h1', 'page-title', '탐구 문제와 계획')
  );

  const mission = createEl('div', 'mission-box');
  mission.append(
    createEl('p', 'mission-label', '오늘의 탐구 문제'),
    createEl('p', 'mission-text', '미지 산 A의 정체와 농도를 밝혀라!'),
    createEl('p', 'mission-sub', '가상 실험실에서 직접 적정한 데이터로 ① 산의 세기(강산/약산) ② 농도(M) ③ 이 적정에 알맞은 지시약을 근거와 함께 밝혀요.')
  );
  card.appendChild(mission);

  const aiSection = createEl('div', 'section-block');
  aiSection.appendChild(createEl('h2', 'section-title', 'AI 조교는 언제 쓸 수 있나요?'));
  const table = createEl('table', 'data-table');
  const thead = createEl('thead');
  const hr = createEl('tr');
  for (const h of ['시간', 'AI 조교', '하는 일']) hr.appendChild(createEl('th', '', h));
  thead.appendChild(hr);
  const tbody = createEl('tbody');
  for (const row of AI_TIMELINE) {
    const tr = createEl('tr');
    row.forEach((cell) => tr.appendChild(createEl('td', '', cell)));
    tbody.appendChild(tr);
  }
  table.append(thead, tbody);
  aiSection.appendChild(table);
  aiSection.appendChild(createEl('p', 'choice-card-sub', '오른쪽 아래 [AI 조교] 버튼을 눌러 지금 한 번 말을 걸어 보세요. 예: "중화점이 뭐야?"'));
  card.appendChild(aiSection);

  const planSection = createEl('div', 'section-block');
  planSection.appendChild(createEl('h2', 'section-title', '나의 탐구 계획'));
  const fields = [
    ['titrant', '어떤 농도의 표준 용액(NaOH)을 쓰고 싶나요? 그 이유는?'],
    ['indicator', '지시약을 쓸 건가요? 쓴다면 어떤 기준으로 고를 건가요?'],
    ['question', '실험하면서 꼭 확인하고 싶은 점 한 가지']
  ];
  for (const [key, label] of fields) {
    const block = createEl('div', 'section-block');
    const l = createEl('label', 'field-label', label);
    const ta = createEl('textarea', 'text-area');
    ta.value = state.plan[key] || '';
    ta.addEventListener('input', () => {
      state.plan[key] = ta.value;
      saveState(state);
      syncGate();
    });
    block.append(l, ta);
    planSection.appendChild(block);
  }
  card.appendChild(planSection);

  function syncGate() {
    const done = ['titrant', 'indicator'].every((k) => String(state.plan[k] || '').trim());
    updateNextGate({ allowed: done, reason: done ? '' : '탐구 계획의 앞 두 칸을 적어 주세요.' });
  }
  syncGate();
  return card;
}
