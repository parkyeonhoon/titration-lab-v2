import { api, apiEnabled } from '../api.js';
import { loadState, saveState, recordEvent, getIdentity, getCachedSettings } from '../state.js';
import { createEl } from '../ui.js';

export function render({ navigate, updateNextGate }) {
  const state = loadState();
  const settings = getCachedSettings();

  const card = createEl('section', 'page-card');
  card.append(
    createEl('p', 'page-kicker eval', '7차시 평가 · E0'),
    createEl('h1', 'page-title', '수행평가 시작'),
    createEl('p', 'page-desc', '이번에는 AI 조교 없이 혼자 실험하고 해석해요. 미지 시료는 사람마다 다르게 무작위로 정해져요.')
  );

  const rules = createEl('ul', 'plain-list');
  for (const line of [
    '표준 용액과 지시약을 직접 고르고 이유를 적어요. (E1)',
    '실험은 딱 한 번만 할 수 있어요. 다시 하기와 처음부터 하기가 없어요. (E2)',
    '기록에서 점을 골라 그래프를 그리고 중화점과 반당량점을 표시해요. (E3)',
    '산의 세기, 농도, 적절한 지시약을 근거와 함께 적어 제출해요. 제출하면 고칠 수 없어요. (E4)'
  ]) {
    rules.appendChild(createEl('li', '', line));
  }
  card.appendChild(rules);

  const msg = createEl('div', 'notice-box');
  msg.hidden = true;

  if (state.eval.started) {
    card.appendChild(createEl('div', 'notice-box info', '평가를 이미 시작했어요. [다음]으로 이어서 진행하세요.'));
    updateNextGate({ allowed: true, reason: '' });
    return card;
  }

  if (!apiEnabled() || !settings?.eval_open) {
    card.appendChild(createEl('div', 'notice-box', '선생님이 평가 모드를 열면 [평가 시작] 버튼이 나타나요.'));
    updateNextGate({ allowed: false, reason: '평가가 아직 열리지 않았어요.' });
    return card;
  }

  const startBtn = createEl('button', 'btn btn-primary btn-wide', '평가 시작');
  startBtn.type = 'button';
  card.append(startBtn, msg);
  startBtn.addEventListener('click', async () => {
    startBtn.disabled = true;
    startBtn.textContent = '시료를 준비하는 중…';
    try {
      const res = await api.evalStart(getIdentity().studentId);
      const fresh = loadState();
      fresh.eval.started = true;
      fresh.eval.sampleVolumeMl = res.sample_volume_ml;
      fresh.eval.errorMode = Boolean(res.error_mode);
      recordEvent(fresh, 'E0', 'eval_start', {});
      saveState(fresh);
      navigate('#/e/1');
    } catch (err) {
      msg.hidden = false;
      msg.textContent = err.message;
      startBtn.disabled = false;
      startBtn.textContent = '평가 시작';
    }
  });
  updateNextGate({ allowed: false, reason: '[평가 시작]을 눌러 주세요.' });
  return card;
}
