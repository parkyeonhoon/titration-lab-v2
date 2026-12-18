import { api, apiEnabled } from '../api.js';
import { ACIDS } from '../chem.js';
import { createEl } from '../ui.js';
import { teacherCard, errorBox, toggleRow, inlineConfirm } from './tcommon.js';

export function render({ navigate }) {
  const card = teacherCard('T1', '수업 설정', '반 전체가 같은 미지 시료로 실험해요. 정체와 농도는 학생 화면과 AI 조교에 절대 보내지 않아요.');
  if (!apiEnabled()) return card;

  const body = createEl('div');
  card.appendChild(body);

  api.teacherSettings().then(({ settings }) => {
    const form = createEl('div', 'section-block');
    form.appendChild(createEl('h2', 'section-title', '미지 시료 지정'));
    const grid = createEl('div', 'settings-grid');

    const acidField = createEl('div');
    const acidSel = createEl('select', 'select-input');
    acidSel.id = 't1-acid';
    for (const a of Object.values(ACIDS)) {
      const o = createEl('option', '', `${a.name} (${a.formula}, ${a.strong ? '강산' : `약산 Ka=${a.ka.toExponential(1)}`})`);
      o.value = a.id;
      o.selected = a.id === settings.unknown_acid;
      acidSel.appendChild(o);
    }
    const acidLabel = createEl('label', 'field-label', '산의 종류');
    acidLabel.htmlFor = 't1-acid';
    acidField.append(acidLabel, acidSel);

    const numField = (id, label, value, step) => {
      const wrap = createEl('div');
      const l = createEl('label', 'field-label', label);
      l.htmlFor = id;
      const input = createEl('input', 'text-input');
      input.id = id;
      input.type = 'number';
      input.step = step;
      input.value = value;
      wrap.append(l, input);
      return { wrap, input };
    };
    const conc = numField('t1-conc', '농도 (M, 0.05~0.20)', settings.unknown_conc, '0.001');
    const vol = numField('t1-vol', '시료 부피 (mL)', settings.sample_volume_ml, '0.1');
    grid.append(acidField, conc.wrap, vol.wrap);
    form.appendChild(grid);

    const preview = createEl('p', 'choice-card-sub');
    const updatePreview = () => {
      const c = Number(conc.input.value);
      const v = Number(vol.input.value);
      const parts = [0.05, 0.1, 0.2].map((t) => {
        const ve = (c * v) / t;
        return `NaOH ${t.toFixed(3)} M → 중화점 ${Number.isFinite(ve) ? ve.toFixed(2) : '—'} mL${ve > 50 ? ' (뷰렛 50 mL 초과!)' : ''}`;
      });
      preview.textContent = `예상 중화점: ${parts.join(' · ')}`;
    };
    conc.input.addEventListener('input', updatePreview);
    vol.input.addEventListener('input', updatePreview);
    updatePreview();
    form.appendChild(preview);

    let errorMode = Boolean(settings.error_mode);
    const errRow = toggleRow('측정 오차', '켜면 pH ±0.02, 종말점 눈금 ±0.02 mL의 무작위 오차가 생겨요. [설정 저장]을 눌러야 반영돼요.', errorMode, (next) => {
      errorMode = next;
    });
    form.appendChild(errRow);

    const msg = createEl('div', 'notice-box');
    msg.hidden = true;
    const saveBtn = createEl('button', 'btn btn-teacher', '설정 저장');
    saveBtn.type = 'button';
    saveBtn.addEventListener('click', async () => {
      saveBtn.disabled = true;
      try {
        await api.updateTeacherSettings({
          unknown_acid: acidSel.value,
          unknown_conc: Number(conc.input.value),
          sample_volume_ml: Number(vol.input.value),
          error_mode: errorMode
        });
        msg.hidden = false;
        msg.className = 'notice-box info';
        msg.textContent = '저장했어요. 학생 화면에는 다음 실험부터 적용돼요. (이미 시작한 회차는 그대로)';
      } catch (err) {
        msg.hidden = false;
        msg.className = 'notice-box';
        msg.textContent = err.message;
      } finally {
        saveBtn.disabled = false;
      }
    });
    form.append(saveBtn, msg);
    body.appendChild(form);

    // 시연용 도구
    const tools = createEl('div', 'section-block');
    tools.appendChild(createEl('h2', 'section-title', '시연용 도구'));
    const demoBtn = createEl('button', 'btn btn-teacher', '시연 데이터 넣기');
    demoBtn.type = 'button';
    const demoMsg = createEl('p', 'choice-card-sub', '가상의 학생 3명(1모둠 1·2번, 2모둠 1번)의 3차시 실험, 4차시 제출, 5차시 비교 기록을 만들어요. 1모둠 1번은 평가 기록도 있어요.');
    demoBtn.addEventListener('click', async () => {
      demoBtn.disabled = true;
      demoBtn.textContent = '만드는 중…';
      try {
        const r = await api.seedDemo();
        demoMsg.textContent = `만들었어요: ${r.created.join(', ')}. T2 현황판과 T4 학생 기록에서 확인해 보세요.`;
      } catch (err) {
        demoMsg.textContent = err.message;
      } finally {
        demoBtn.disabled = false;
        demoBtn.textContent = '시연 데이터 넣기';
      }
    });

    const resetBtn = createEl('button', 'btn btn-danger', '모든 기록 지우기');
    resetBtn.type = 'button';
    const resetMsg = createEl('p', 'choice-card-sub');
    const confirm = inlineConfirm('정말 모든 학생의 기록을 지울까요? 되돌릴 수 없어요. (수업 설정은 남아요)', '모두 지우기', async () => {
      try {
        await api.resetAll();
        resetMsg.textContent = '모든 기록을 지웠어요.';
      } catch (err) {
        resetMsg.textContent = err.message;
      }
    });
    resetBtn.addEventListener('click', () => { confirm.hidden = false; });
    const row = createEl('div', 'lab-actions');
    row.append(demoBtn, resetBtn);
    tools.append(row, demoMsg, confirm, resetMsg);
    body.appendChild(tools);
  }).catch((err) => body.appendChild(errorBox(err.message)));

  return card;
}
