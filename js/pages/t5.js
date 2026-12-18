import { api, apiEnabled } from '../api.js';
import { createEl } from '../ui.js';
import { teacherCard, errorBox, simpleTable, INDICATOR_NAMES, RUBRIC } from './tcommon.js';

function rubricTable() {
  return simpleTable(['평가 요소', '1점', '2점', '3점'], RUBRIC.map((r) => [r.label, ...r.levels]));
}

export function render({ navigate }) {
  const card = teacherCard('T5', '평가 관리', '학생별로 배정된 평가 시료와 정답, 제출한 해석을 보고 채점 기준표에 따라 점수를 입력해요. 이 화면의 정답은 학생 화면에 보이지 않아요.');
  if (!apiEnabled()) return card;

  const rubric = createEl('div', 'section-block');
  rubric.appendChild(createEl('h2', 'section-title', '채점 기준표 (요소별 1~3점, 총 12점)'));
  rubric.appendChild(rubricTable());
  card.appendChild(rubric);

  const slot = createEl('div', 'section-block');
  slot.appendChild(createEl('h2', 'section-title', '학생별 채점'));
  card.appendChild(slot);

  api.teacherEval().then(({ rows }) => {
    if (!rows.length) {
      slot.appendChild(errorBox('아직 평가를 시작한 학생이 없어요. T3에서 평가 모드를 켜면 학생이 E0에서 시작할 수 있어요.'));
      return;
    }
    for (const r of rows) {
      const box = createEl('div', 'compare-item');
      const it = r.eval_payload?.interpretation || {};
      const myConc = Number(it.concentrationM);
      const err = Number.isFinite(myConc) && r.conc ? ((myConc - r.conc) / r.conc) * 100 : null;
      const rightStrength = it.acidStrength ? (it.acidStrength === 'strong') === r.acid_strong : null;
      box.appendChild(createEl('h3', 'section-title', `${r.team_no}모둠 ${r.student_no}번`));
      box.appendChild(simpleTable(['구분', '내용'], [
        ['정답 시료', `${r.acid_name} (${r.acid_strong ? '강산' : '약산'}) ${r.conc} M, ${r.sample_volume_ml} mL`],
        ['고른 시약', r.titrant_conc ? `NaOH ${r.titrant_conc} M · ${INDICATOR_NAMES[r.indicator] || r.indicator}` : '아직 고르지 않음'],
        ['종말점 / 정답 중화점', `${r.endpoint_volume ?? '—'} mL / ${r.answer_equivalence_ml ?? '—'} mL`],
        ['산의 세기', it.acidStrength ? `${it.acidStrength === 'strong' ? '강산' : '약산'} ${rightStrength ? '✓ 맞음' : '✗ 틀림'} — ${it.acidStrengthReason || ''}` : '미제출'],
        ['농도', it.concentrationM ? `${it.concentrationM} M (오차 ${err !== null ? `${err >= 0 ? '+' : ''}${err.toFixed(1)}%` : '—'}) — ${it.concentrationProcess || ''}` : '미제출'],
        ['적절한 지시약', it.recommendedIndicator ? `${INDICATOR_NAMES[it.recommendedIndicator]} — ${it.recommendedIndicatorReason || ''}` : '미제출'],
        ['상태', r.submitted_at ? '해석 제출함' : r.ended_at ? '실험만 끝냄' : '진행 중']
      ]));

      const scoreRow = createEl('div', 'score-row');
      const scores = { ...(r.scores || {}) };
      const total = createEl('strong', 'score-total');
      const updateTotal = () => {
        const sum = RUBRIC.reduce((acc, c) => acc + (Number(scores[c.key]) || 0), 0);
        total.textContent = `합계 ${sum} / 12`;
      };
      for (const c of RUBRIC) {
        const field = createEl('label', 'score-field');
        field.appendChild(createEl('span', 'summary-label', c.label));
        const sel = createEl('select', 'select-input');
        const blank = createEl('option', '', '—');
        blank.value = '';
        sel.appendChild(blank);
        for (const n of [1, 2, 3]) {
          const o = createEl('option', '', `${n}점`);
          o.value = String(n);
          o.selected = scores[c.key] === n;
          sel.appendChild(o);
        }
        sel.addEventListener('change', () => {
          if (sel.value) scores[c.key] = Number(sel.value); else delete scores[c.key];
          updateTotal();
        });
        field.appendChild(sel);
        scoreRow.appendChild(field);
      }
      updateTotal();
      const comment = createEl('textarea', 'text-area');
      comment.placeholder = '피드백 (선택)';
      comment.value = r.comment || '';
      const saveBtn = createEl('button', 'btn btn-teacher', '점수 저장');
      saveBtn.type = 'button';
      const msg = createEl('span', 'choice-card-sub', r.scored_at ? '저장된 점수가 있어요.' : '');
      saveBtn.addEventListener('click', async () => {
        saveBtn.disabled = true;
        try {
          await api.saveEvalScore(r.id, scores, comment.value);
          msg.textContent = `저장했어요 (${new Date().toLocaleTimeString('ko-KR')})`;
        } catch (e) {
          msg.textContent = e.message;
        } finally {
          saveBtn.disabled = false;
        }
      });
      const actions = createEl('div', 'lab-actions');
      actions.append(saveBtn, total, msg);
      box.append(scoreRow, comment, actions);
      slot.appendChild(box);
    }
  }).catch((err) => slot.appendChild(errorBox(err.message)));

  return card;
}
