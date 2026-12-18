import { api, apiEnabled } from '../api.js';
import { createEl } from '../ui.js';
import { teacherCard, downloadCsv, INDICATOR_NAMES, RUBRIC } from './tcommon.js';

function tagOf(students) {
  const map = new Map(students.map((s) => [s.id, `${s.team_no}-${s.student_no}`]));
  return (id) => map.get(id) || String(id);
}

function parse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const EXPORTS = [
  {
    file: '실험_기록.csv',
    label: '실험 기록 (회차별 부피–pH)',
    build: (d, tag) => {
      const runById = new Map(d.runs.map((r) => [r.id, r]));
      return {
        headers: ['이름표', '구분', '회차', 'NaOH 농도(M)', '지시약', '종말점(mL)', '처음부터 다시', '순서', '부피(mL)', 'pH'],
        rows: d.points.map((p) => {
          const r = runById.get(p.run_id) || {};
          return [tag(r.student_id), r.mode === 'eval' ? '평가' : '연습', r.round, r.titrant_conc, INDICATOR_NAMES[r.indicator] || r.indicator, r.endpoint_volume, r.restarted_count, p.seq, p.volume_ml, p.ph];
        })
      };
    }
  },
  {
    file: '해석_제출.csv',
    label: '해석 제출물 (13번 원본, 17번 최종, 평가)',
    build: (d, tag) => ({
      headers: ['이름표', '종류', '제출 시각', '산의 세기', '산의 세기 근거', '농도(M)', '농도 근거', '지시약', '지시약 근거', '확신도', '한 줄 성찰'],
      rows: d.submissions.map((s) => {
        const p = parse(s.payload_json) || {};
        const it = s.kind === 'final' ? p.final || {} : p.interpretation || {};
        const kind = { interpretation: '13번 원본', final: '17번 최종', eval: '평가' }[s.kind] || s.kind;
        return [
          tag(s.student_id), kind, s.ts, it.acidStrength, it.acidStrengthReason, it.concentrationM,
          it.concentrationProcess || it.concentrationReason, INDICATOR_NAMES[it.recommendedIndicator || it.indicator] || '',
          it.recommendedIndicatorReason || it.indicatorReason, s.confidence_json || '', it.reflection || ''
        ];
      })
    })
  },
  {
    file: '비교_활동.csv',
    label: '5차시 비교 활동 (수용·거부)',
    build: (d, tag) => ({
      headers: ['이름표', '항목', '내 결과', 'AI 결과', '결정', '근거', '시각'],
      rows: d.comparisons.map((c) => [tag(c.student_id), c.item, c.mine, c.ai, c.decision === 'accept' ? '받아들임' : c.decision === 'reject' ? '내 결과 유지' : '', c.reason, c.ts])
    })
  },
  {
    file: 'AI_대화.csv',
    label: 'AI 조교 대화',
    build: (d, tag) => ({
      headers: ['이름표', '페이지', '모드', '보낸 쪽', '내용', '시각'],
      rows: d.chats.map((c) => [tag(c.student_id), c.page, c.mode === 'compare' ? '비교' : '질문', c.role === 'user' ? '학생' : 'AI', c.content, c.ts])
    })
  },
  {
    file: '평가_점수.csv',
    label: '평가 시료·점수',
    build: (d, tag) => ({
      headers: ['이름표', '시료', '농도(M)', '시료 부피(mL)', ...RUBRIC.map((r) => r.label), '합계', '피드백', '채점 시각'],
      rows: d.eval_assignments.map((a) => {
        const sc = parse(a.scores_json) || {};
        const sum = RUBRIC.reduce((acc, r) => acc + (Number(sc[r.key]) || 0), 0);
        return [tag(a.student_id), a.acid, a.conc, a.sample_volume_ml, ...RUBRIC.map((r) => sc[r.key] ?? ''), sum, a.comment, a.scored_at];
      })
    })
  },
  {
    file: '조작_기록.csv',
    label: '조작 기록 (모든 클릭)',
    build: (d, tag) => ({
      headers: ['이름표', '페이지', '동작', '내용', '시각'],
      rows: d.events.map((e) => [tag(e.student_id), e.page, e.action, e.payload_json, e.ts])
    })
  }
];

export function render() {
  const card = teacherCard('T6', '내보내기', '기록과 점수를 CSV 파일로 내려받아요. 엑셀이나 구글 시트에서 열 수 있어요.');
  if (!apiEnabled()) return card;

  const list = createEl('div', 'export-list');
  const msg = createEl('p', 'choice-card-sub');
  for (const ex of EXPORTS) {
    const b = createEl('button', 'btn btn-teacher', `${ex.label} 내려받기`);
    b.type = 'button';
    b.addEventListener('click', async () => {
      b.disabled = true;
      try {
        const d = await api.teacherExport();
        const { headers, rows } = ex.build(d, tagOf(d.students));
        const stamp = new Date().toISOString().slice(0, 10);
        downloadCsv(`${stamp}_${ex.file}`, headers, rows);
        msg.textContent = `${ex.file}: ${rows.length}줄을 내려받았어요.`;
      } catch (err) {
        msg.textContent = err.message;
      } finally {
        b.disabled = false;
      }
    });
    list.appendChild(b);
  }
  card.append(list, msg);
  return card;
}
