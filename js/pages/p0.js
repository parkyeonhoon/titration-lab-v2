import { CONFIG } from '../config.js';
import { api, apiEnabled } from '../api.js';
import { getIdentity, setIdentity, refreshSettings } from '../state.js';
import { createEl } from '../ui.js';

function numberSelect(labelText, max, selected) {
  const field = createEl('div', 'section-block');
  const id = `sel-${labelText}`;
  const label = createEl('label', 'field-label', labelText);
  label.htmlFor = id;
  const select = createEl('select', 'select-input');
  select.id = id;
  const placeholder = createEl('option', '', '고르세요');
  placeholder.value = '';
  select.appendChild(placeholder);
  for (let i = 1; i <= max; i += 1) {
    const opt = createEl('option', '', `${i}`);
    opt.value = String(i);
    if (selected === i) {
      opt.selected = true;
    }
    select.appendChild(opt);
  }
  field.append(label, select);
  return { field, select };
}

export function render({ navigate, updateNextGate }) {
  const card = createEl('section', 'page-card');
  card.append(
    createEl('p', 'page-kicker', '공통 · 0번 페이지'),
    createEl('h1', 'page-title', '이름표 고르기'),
    createEl('p', 'page-desc', '내 모둠 번호와 개인 번호를 골라 주세요. 이름은 적지 않아요. 같은 이름표를 고르면 하던 곳부터 이어서 할 수 있어요.')
  );

  const current = getIdentity();

  if (current) {
    const box = createEl('div', 'identity-current');
    box.append(
      createEl('span', 'summary-label', '지금 이름표'),
      createEl('span', 'identity-tag', `${current.teamNo}모둠 ${current.studentNo}번`)
    );
    card.appendChild(box);
  }

  const row = createEl('div', 'identity-row');
  const team = numberSelect('모둠 번호', CONFIG.teamMax, current?.teamNo ?? null);
  const num = numberSelect('개인 번호', CONFIG.studentMax, current?.studentNo ?? null);
  row.append(team.field, num.field);
  card.appendChild(row);

  const message = createEl('div', 'notice-box');
  message.hidden = true;

  const startBtn = createEl('button', 'btn btn-primary btn-wide', '이 이름표로 시작');
  startBtn.type = 'button';

  if (!apiEnabled()) {
    card.appendChild(
      createEl('p', 'page-desc muted', '지금은 서버 없이 이 기기 안에서만 기록이 저장되는 연습 상태예요.')
    );
  }

  card.append(startBtn, message);

  function selectedValues() {
    const teamNo = Number(team.select.value);
    const studentNo = Number(num.select.value);
    return { teamNo, studentNo, ready: teamNo > 0 && studentNo > 0 };
  }

  function refresh() {
    const { teamNo, studentNo, ready } = selectedValues();
    startBtn.disabled = !ready;
    if (ready && current && current.teamNo === teamNo && current.studentNo === studentNo) {
      startBtn.textContent = '이어서 하기';
    } else {
      startBtn.textContent = '이 이름표로 시작';
    }
  }

  team.select.addEventListener('change', refresh);
  num.select.addEventListener('change', refresh);

  startBtn.addEventListener('click', async () => {
    const { teamNo, studentNo, ready } = selectedValues();
    if (!ready) {
      return;
    }
    startBtn.disabled = true;
    message.hidden = true;
    let studentId = null;
    if (apiEnabled()) {
      startBtn.textContent = '연결하는 중…';
      try {
        const res = await api.register(teamNo, studentNo);
        studentId = res.student_id;
        await refreshSettings();
      } catch (err) {
        message.hidden = false;
        message.textContent = err.message;
        refresh();
        return;
      }
    }
    setIdentity({ teamNo, studentNo, studentId });
    navigate('#/p/1');
  });

  refresh();
  updateNextGate(
    current
      ? { allowed: true, reason: '' }
      : { allowed: false, reason: '이름표를 고르고 [이 이름표로 시작]을 눌러 주세요.' }
  );
  return card;
}
