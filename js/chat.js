/**
 * AI 조교 채팅 창 (AGENTS.md 5절)
 * - 오른쪽 아래 [AI 조교] 버튼, 누르면 화면 일부만 차지하는 창
 * - 넓은 화면: 오른쪽 약 360px / 좁은 화면: 아래에서 올라오는 창(약 55%)
 * - 잠금 페이지: 회색 버튼 + 안내, 열려 있던 창은 닫음
 */
import { api, apiEnabled } from './api.js';
import { loadState, getIdentity, getCachedSettings, chatStorageKey } from './state.js';

const MODE_LABELS = { question: '질문 모드', compare: '비교 모드' };
const INTRO = {
  question: '실험하다가 궁금한 점을 물어보세요. 정답 대신 생각해 볼 질문으로 도와 드릴게요.',
  compare: 'AI 결과의 근거가 궁금하면 물어보세요. 받아들일지 말지는 여러분이 정해요.'
};
const LOCKED_TEXT = '지금은 AI 없이 스스로 해 보는 시간이에요';
const OFF_TEXT = '선생님이 AI 조교를 잠시 꺼 두었어요';

// 페이지를 옮겨 다녀도 창이 열려 있는지는 유지한다.
const ui = { open: false, minimized: false };
let sending = false;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined && text !== null) {
    node.textContent = text;
  }
  return node;
}

function loadMessages() {
  try {
    const raw = window.localStorage.getItem(chatStorageKey());
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function saveMessages(list) {
  // 기기에는 최근 200개만 남긴다. 서버(chats)에는 전부 기록된다.
  window.localStorage.setItem(chatStorageKey(), JSON.stringify(list.slice(-200)));
}

/** AI에게 보낼 실험 상태 (AGENTS.md 5-2에서 허용한 항목만) */
function buildContext() {
  const state = loadState();
  const rounds = (state.rounds || []).filter(Boolean);
  const current = state.rounds?.[state.activeRoundIndex] || rounds[rounds.length - 1] || null;
  return {
    round: current ? current.round : null,
    titrantConc: state.draft?.titrantConc ?? current?.titrantConc ?? null,
    indicator: state.draft?.indicator ?? current?.indicator ?? null,
    titrantReason: state.draft?.titrantReason || current?.titrantReason || '',
    indicatorReason: state.draft?.indicatorReason || current?.indicatorReason || '',
    endpointVolume: current?.endpointVolume ?? null,
    points: current?.points || [],
    completedRounds: rounds
      .filter((r) => r.completed)
      .map((r) => ({ round: r.round, titrantConc: r.titrantConc, indicator: r.indicator, endpointVolume: r.endpointVolume })),
    trustedRound: state.trustedRound ?? null
  };
}

/**
 * @param {{ mode: 'question'|'compare'|'locked'|'none', pageId: string }} opts
 * @returns {HTMLElement|null}
 */
export function mountAiAssistant({ mode, pageId }) {
  document.body.classList.remove('ai-open');
  if (mode === 'none') {
    return null;
  }

  const settings = getCachedSettings();
  const teacherOff = apiEnabled() && settings && settings.ai_enabled === false;
  const locked = mode === 'locked' || teacherOff;

  const root = el('div', 'ai-root');

  // ----- 떠 있는 버튼 -----
  const fabWrap = el('div', 'ai-fab-wrap');
  const notice = el('div', 'ai-notice');
  notice.hidden = true;
  const fab = el('button', locked ? 'ai-fab locked' : 'ai-fab');
  fab.type = 'button';
  fab.setAttribute('aria-label', 'AI 조교');
  fab.append(el('span', '', locked ? '🔒' : '💬'), el('span', '', 'AI 조교'));
  fabWrap.append(notice, fab);
  root.appendChild(fabWrap);

  if (locked) {
    ui.open = false; // 잠금 페이지에서는 열려 있던 창을 닫는다.
    fab.addEventListener('click', () => {
      notice.textContent = mode === 'locked' ? LOCKED_TEXT : OFF_TEXT;
      notice.hidden = !notice.hidden;
    });
    return root;
  }

  // ----- 채팅 창 -----
  const panel = el('aside', 'ai-panel');
  panel.setAttribute('aria-label', 'AI 조교 채팅 창');

  const header = el('div', 'ai-panel-header');
  const titleWrap = el('div', 'ai-panel-title');
  titleWrap.append(el('strong', '', 'AI 조교'), el('span', `ai-mode-badge ${mode}`, MODE_LABELS[mode]));
  const minBtn = el('button', 'ai-icon-btn', '—');
  minBtn.type = 'button';
  minBtn.setAttribute('aria-label', '최소화');
  minBtn.title = '최소화';
  const closeBtn = el('button', 'ai-icon-btn', '✕');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', '닫기');
  closeBtn.title = '닫기';
  const headerBtns = el('div', 'ai-panel-actions');
  headerBtns.append(minBtn, closeBtn);
  header.append(titleWrap, headerBtns);

  const body = el('div', 'ai-panel-body');
  const list = el('div', 'ai-messages');
  list.setAttribute('aria-live', 'polite');

  const form = el('form', 'ai-input-row');
  const input = el('textarea', 'ai-input');
  input.rows = 2;
  input.maxLength = 500;
  input.placeholder = '질문을 입력하세요';
  const sendBtn = el('button', 'btn btn-primary ai-send', '보내기');
  sendBtn.type = 'submit';
  form.append(input, sendBtn);

  body.append(list, form);
  panel.append(header, body);
  root.appendChild(panel);

  function renderMessages(extra = []) {
    const all = loadMessages().filter((m) => m.mode === mode);
    const nodes = [el('div', 'ai-msg ai-msg-intro', INTRO[mode])];
    for (const m of [...all, ...extra]) {
      nodes.push(el('div', `ai-msg ai-msg-${m.role}`, m.content));
    }
    list.replaceChildren(...nodes);
    list.scrollTop = list.scrollHeight;
  }

  function applyOpenState() {
    panel.hidden = !ui.open;
    panel.classList.toggle('minimized', ui.minimized);
    minBtn.textContent = ui.minimized ? '▢' : '—';
    minBtn.setAttribute('aria-label', ui.minimized ? '다시 펼치기' : '최소화');
    minBtn.title = ui.minimized ? '다시 펼치기' : '최소화';
    fab.classList.toggle('active', ui.open);
    document.body.classList.toggle('ai-open', ui.open && !ui.minimized);
    if (ui.open && !ui.minimized) {
      renderMessages();
      setTimeout(() => input.focus(), 0);
    }
  }

  fab.addEventListener('click', () => {
    if (ui.open && !ui.minimized) {
      ui.open = false;
    } else {
      ui.open = true;
      ui.minimized = false;
    }
    applyOpenState();
  });
  minBtn.addEventListener('click', () => {
    ui.minimized = !ui.minimized;
    applyOpenState();
  });
  closeBtn.addEventListener('click', () => {
    ui.open = false;
    applyOpenState();
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      form.requestSubmit();
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || sending) {
      return;
    }
    const identity = getIdentity();
    if (!apiEnabled() || !identity?.studentId) {
      renderMessages([{ role: 'error', content: '서버가 연결되어 있지 않아 AI 조교를 쓸 수 없어요.' }]);
      return;
    }

    const messages = loadMessages();
    messages.push({ role: 'user', content: text, mode, page: pageId, ts: new Date().toISOString() });
    saveMessages(messages);
    input.value = '';
    sending = true;
    sendBtn.disabled = true;
    renderMessages([{ role: 'pending', content: '생각하는 중…' }]);

    const history = messages
      .filter((m) => m.mode === mode && (m.role === 'user' || m.role === 'assistant'))
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.content }));

    try {
      const res = await api.aiChat({
        student_id: identity.studentId,
        page: pageId,
        messages: history,
        context: mode === 'question' ? buildContext() : undefined
      });
      const after = loadMessages();
      after.push({ role: 'assistant', content: res.reply, mode, page: pageId, ts: new Date().toISOString() });
      saveMessages(after);
      renderMessages();
    } catch (err) {
      // 실패한 질문은 다시 보낼 수 있게 입력 칸에 돌려놓는다.
      const after = loadMessages();
      const idx = after.map((m) => m.role).lastIndexOf('user');
      if (idx !== -1 && after[idx].content === text) {
        after.splice(idx, 1);
        saveMessages(after);
      }
      input.value = text;
      renderMessages([{ role: 'error', content: err.message }]);
    } finally {
      sending = false;
      sendBtn.disabled = false;
    }
  });

  applyOpenState();
  return root;
}
