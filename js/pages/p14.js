import { api, apiEnabled } from '../api.js';
import { getSelectedPoints, validateGraphAxes, isFinalLocked } from '../flow.js';
import { loadState, saveState, recordEvent, getIdentity } from '../state.js';
import { renderCustomAxisGraph } from '../graph.js';
import { createEl } from '../ui.js';
import { INDICATOR_NAMES } from './stage5common.js';

/** 다른 기기에서 이미 받은 AI 결과가 있으면 서버에서 가져온다. */
export async function prepare() {
  const state = loadState();
  const identity = getIdentity();
  if (state.stage5.aiResult || !apiEnabled() || !identity?.studentId) {
    return;
  }
  const res = await api.aiResult(identity.studentId);
  if (res.result) {
    state.stage5.aiResult = res.result;
    state.stage5.aiResultTs = res.ts;
    saveState(state);
  }
}

function resultItem(label, value, reason) {
  const item = createEl('div', 'ai-result-item');
  item.append(createEl('span', 'summary-label', label), createEl('span', 'summary-value', value));
  if (reason) {
    item.appendChild(createEl('p', 'ai-result-reason', reason));
  }
  return item;
}

export function render({ navigate, updateNextGate }) {
  const state = loadState();
  const sub = state.stage4Submission?.payload;
  const ai = state.stage5.aiResult;

  const card = createEl('section', 'page-card');
  card.append(
    createEl('p', 'page-kicker', '5차시 · 14번 페이지'),
    createEl('h1', 'page-title', 'AI 결과 받기'),
    createEl('p', 'page-desc', '4차시에 내가 고른 데이터(부피–pH 표)를 AI에게 보내, AI가 같은 데이터로 해석한 결과를 받아 봅니다. AI는 미지 산의 정체와 농도를 모르고, 여러분의 표만 봅니다.')
  );

  if (!ai) {
    const box = createEl('div', 'section-block');
    const btn = createEl('button', 'btn btn-primary btn-wide', 'AI 결과 받기');
    btn.type = 'button';
    const msg = createEl('div', 'notice-box');
    msg.hidden = true;
    box.append(btn, msg);
    card.appendChild(box);

    if (!apiEnabled()) {
      btn.disabled = true;
      msg.hidden = false;
      msg.textContent = '서버가 연결되어 있지 않아 AI 결과를 받을 수 없어요.';
    }

    btn.addEventListener('click', async () => {
      const identity = getIdentity();
      btn.disabled = true;
      btn.textContent = 'AI가 해석하는 중… (최대 30초)';
      msg.hidden = true;
      try {
        const res = await api.aiCompare(identity.studentId);
        state.stage5.aiResult = res.result;
        state.stage5.aiResultTs = new Date().toISOString();
        recordEvent(state, 14, 'ai_result_received', {});
        saveState(state);
        navigate('#/p/14');
      } catch (err) {
        msg.hidden = false;
        msg.textContent = err.message;
        btn.disabled = false;
        btn.textContent = '다시 받기';
      }
    });

    updateNextGate({ allowed: false, reason: '[AI 결과 받기]를 먼저 눌러 주세요.' });
    return card;
  }

  // 학생 데이터로 그린 그래프 위에 AI가 고른 중화점·반당량점을 표시한다.
  const graphSection = createEl('div', 'section-block');
  graphSection.appendChild(createEl('h2', 'section-title', '내 데이터 위에 표시한 AI의 중화점'));
  const axes = validateGraphAxes(sub?.graph || {});
  const points = getSelectedPoints(state, sub);
  if (axes.valid && points.length) {
    const toPoint = (v, ph) => (Number.isFinite(v) && Number.isFinite(ph) ? { volumeMl: v, ph } : null);
    graphSection.appendChild(renderCustomAxisGraph({
      axes: axes.axes,
      points,
      connectCurve: true,
      eqPoint: toPoint(ai.equivalence_volume_ml, ai.equivalence_ph),
      halfEqPoint: toPoint(ai.half_equivalence_volume_ml, ai.half_equivalence_ph)
    }));
    graphSection.appendChild(createEl('p', 'choice-card-sub', '점과 선은 내가 고른 데이터이고, 중화점·반당량점 표시는 AI가 고른 위치예요.'));
  }
  card.appendChild(graphSection);

  const resultSection = createEl('div', 'section-block');
  resultSection.appendChild(createEl('h2', 'section-title', 'AI의 해석'));
  const grid = createEl('div', 'ai-result-grid');
  const fmt = (v, unit, d) => (Number.isFinite(v) ? `${v.toFixed(d)} ${unit}` : '—');
  grid.append(
    resultItem('중화점 부피', fmt(ai.equivalence_volume_ml, 'mL', 2), ai.equivalence_reason),
    resultItem('산의 세기', ai.acid_strength === 'strong' ? '강산' : ai.acid_strength === 'weak' ? '약산' : '—', ai.acid_strength_reason),
    resultItem('미지 산의 농도', fmt(ai.concentration_m, 'M', 3), ai.concentration_process),
    resultItem('적절한 지시약', INDICATOR_NAMES[ai.recommended_indicator] || '—', ai.recommended_indicator_reason)
  );
  resultSection.appendChild(grid);
  card.appendChild(resultSection);

  card.appendChild(createEl('div', 'notice-box info', 'AI의 결과가 항상 맞는 것은 아니에요. 다음 페이지에서 내 결과와 하나씩 비교해 보세요.'));

  if (isFinalLocked(state)) {
    updateNextGate({ allowed: true, reason: '' });
  } else {
    updateNextGate({ allowed: true, reason: '' });
  }
  return card;
}
