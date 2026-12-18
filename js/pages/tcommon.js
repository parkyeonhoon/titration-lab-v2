/**
 * 교사 화면 공용 도우미
 */
import { apiEnabled } from '../api.js';
import { createEl } from '../ui.js';
import { INDICATORS } from '../chem.js';

export const INDICATOR_NAMES = Object.fromEntries(Object.values(INDICATORS).map((i) => [i.id, i.name]));

export const PAGE_LABELS = {
  0: '0 이름표', 1: '1 이론', 2: '2 탐구 문제', 3: '3 미지 시료', 4: '4 표준 용액', 5: '5 지시약',
  6: '6 실험대', 7: '7 회차 결과', 8: '8 기록 정리', 9: '9 데이터 고르기', 10: '10 점 고르기',
  11: '11 그래프', 12: '12 해석', 13: '13 제출', 14: '14 AI 결과', 15: '15 차이 찾기',
  16: '16 수용·거부', 17: '17 최종 해석', 18: '18 성찰',
  E0: 'E0 평가 시작', E1: 'E1 시약', E2: 'E2 평가 실험', E3: 'E3 그래프', E4: 'E4 해석 제출'
};

export function teacherCard(code, title, desc) {
  const card = createEl('section', 'page-card');
  card.append(
    createEl('p', 'page-kicker teacher', `교사 화면 · ${code}`),
    createEl('h1', 'page-title', title)
  );
  if (desc) card.appendChild(createEl('p', 'page-desc', desc));
  if (!apiEnabled()) {
    card.appendChild(createEl('div', 'notice-box', '서버가 연결되어 있지 않아 교사 화면을 쓸 수 없어요. js/config.js의 workerUrl을 확인해 주세요.'));
  }
  return card;
}

export function errorBox(message) {
  return createEl('div', 'notice-box', message);
}

export function simpleTable(headers, rows) {
  const wrap = createEl('div', 'table-scroll');
  const table = createEl('table', 'data-table');
  const thead = createEl('thead');
  const hr = createEl('tr');
  headers.forEach((h) => hr.appendChild(createEl('th', '', h)));
  thead.appendChild(hr);
  const tbody = createEl('tbody');
  for (const row of rows) {
    const tr = createEl('tr');
    for (const cell of row) {
      const td = createEl('td');
      if (cell instanceof Node) td.appendChild(cell); else td.textContent = cell ?? '';
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  table.append(thead, tbody);
  wrap.appendChild(table);
  return wrap;
}

export function fmtTime(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? ts : d.toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function minutesSince(ts) {
  if (!ts) return null;
  return Math.round((Date.now() - new Date(ts).getTime()) / 60000);
}

export function toggleRow(label, desc, checked, onChange) {
  const row = createEl('div', 'toggle-row');
  const text = createEl('div');
  text.append(createEl('div', 'toggle-label', label));
  if (desc) text.appendChild(createEl('div', 'choice-card-sub', desc));
  const btn = createEl('button');
  btn.type = 'button';
  btn.setAttribute('role', 'switch');
  btn.setAttribute('aria-label', label);
  let current = Boolean(checked);
  const paint = () => {
    btn.className = current ? 'switch on' : 'switch';
    btn.textContent = current ? '켜짐' : '꺼짐';
    btn.setAttribute('aria-checked', String(current));
  };
  paint();
  btn.addEventListener('click', async () => {
    const prev = current;
    current = !current;
    paint();
    btn.disabled = true;
    try {
      await onChange(current);
    } catch {
      current = prev; // 저장에 실패하면 되돌린다.
      paint();
    } finally {
      btn.disabled = false;
    }
  });
  row.append(text, btn);
  return row;
}

/** 화면 안의 확인 상자 (브라우저 confirm 금지) */
export function inlineConfirm(message, confirmText, onConfirm) {
  const box = createEl('div', 'inline-confirm');
  box.hidden = true;
  const yes = createEl('button', 'btn btn-danger', confirmText);
  yes.type = 'button';
  const no = createEl('button', 'btn', '취소');
  no.type = 'button';
  const actions = createEl('div', 'inline-confirm-actions');
  actions.append(yes, no);
  box.append(createEl('p', '', message), actions);
  yes.addEventListener('click', () => { box.hidden = true; onConfirm(); });
  no.addEventListener('click', () => { box.hidden = true; });
  return box;
}

// ---------- CSV 내려받기 ----------

function csvCell(v) {
  if (v === null || v === undefined) return '';
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function downloadCsv(filename, headers, rows) {
  const lines = [headers.map(csvCell).join(',')];
  for (const r of rows) lines.push(r.map(csvCell).join(','));
  // 엑셀에서 한글이 깨지지 않도록 BOM을 붙인다.
  const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// 7차시 수행평가 채점 기준 (각 1~3점)
export const RUBRIC = [
  { key: 'design', label: '실험 설계', levels: ['표준 용액·지시약을 골랐으나 근거가 없거나 맞지 않음', '선택의 근거가 있으나 일부가 부정확함', '중화점 pH·변색 범위·측정 정밀도를 근거로 알맞게 선택함'] },
  { key: 'data', label: '데이터 수집·처리', levels: ['종말점 근처 측정이 부족하고 그래프 점 선택이 부적절함', '종말점 근처를 측정했으나 그래프 표시가 일부 부정확함', '종말점 근처를 촘촘히 측정하고 중화점·반당량점을 알맞게 표시함'] },
  { key: 'interpret', label: '해석의 정확성', levels: ['산의 세기와 농도가 모두 틀림', '산의 세기 또는 농도 중 하나가 맞음 (농도 오차 ±5% 이내)', '산의 세기와 농도가 모두 맞음 (농도 오차 ±5% 이내)'] },
  { key: 'reasoning', label: '과학적 근거', levels: ['근거가 없거나 데이터와 관계없음', '데이터나 개념 중 한쪽만 근거로 듦', '측정 데이터와 화학 개념을 함께 근거로 듦'] }
];
