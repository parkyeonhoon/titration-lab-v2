import { api, apiEnabled } from '../api.js';
import { createEl } from '../ui.js';
import { teacherCard, errorBox, toggleRow } from './tcommon.js';

const STAGES = [
  [1, '1차시 이론'],
  [2, '2차시 탐구 계획'],
  [3, '3차시 가상 실험'],
  [4, '4차시 AI 없이 해석'],
  [5, '5차시 AI 결과 비교']
];

export function render() {
  const card = teacherCard('T3', '진행 제어', '학생은 여기서 연 차시의 페이지까지만 들어갈 수 있어요. 바꾼 내용은 학생 화면에 20초 안에 반영돼요.');
  if (!apiEnabled()) return card;
  const body = createEl('div');
  const msg = createEl('div', 'notice-box');
  msg.hidden = true;
  card.append(body, msg);

  async function save(patch) {
    try {
      const { settings } = await api.updateTeacherSettings(patch);
      msg.hidden = true;
      return settings;
    } catch (err) {
      msg.hidden = false;
      msg.textContent = err.message;
      throw err;
    }
  }

  function draw(settings) {
    const stageSection = createEl('div', 'section-block');
    stageSection.appendChild(createEl('h2', 'section-title', '차시 열기'));
    stageSection.appendChild(createEl('p', 'choice-card-sub', `지금: ${settings.open_stage}차시까지 열려 있어요. 버튼을 누르면 그 차시까지 열리고, 뒤 차시는 잠겨요.`));
    const row = createEl('div', 'stage-buttons');
    for (const [n, label] of STAGES) {
      const b = createEl('button', n <= settings.open_stage ? 'stage-btn open' : 'stage-btn', `${label}`);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(n <= settings.open_stage));
      b.addEventListener('click', async () => {
        const s = await save({ open_stage: n }).catch(() => null);
        if (s) draw(s);
      });
      row.appendChild(b);
    }
    stageSection.appendChild(row);

    const toggles = createEl('div', 'section-block');
    toggles.appendChild(createEl('h2', 'section-title', '수업 도구'));
    toggles.append(
      toggleRow('AI 조교', '끄면 모든 학생 페이지에서 AI 조교가 잠겨요.', Boolean(settings.ai_enabled), (v) => save({ ai_enabled: v })),
      toggleRow('6차시 성찰 (18번)', '켜면 학생이 18번 성찰 페이지에 들어갈 수 있어요.', Boolean(settings.reflection_open), (v) => save({ reflection_open: v })),
      toggleRow('7차시 평가 모드', '켜면 학생에게 E0 [평가 시작] 버튼이 보여요. 평가가 끝나면 꺼 주세요. 학생마다 미지 시료가 무작위로 정해져요.', Boolean(settings.eval_open), (v) => save({ eval_open: v }))
    );
    body.replaceChildren(stageSection, toggles);
  }

  api.teacherSettings().then(({ settings }) => draw(settings)).catch((err) => body.appendChild(errorBox(err.message)));
  return card;
}
