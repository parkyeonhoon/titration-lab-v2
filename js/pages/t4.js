import { api, apiEnabled } from '../api.js';
import { renderTitrationGraph } from '../graph.js';
import { createEl } from '../ui.js';
import { ACIDS } from '../chem.js';
import { teacherCard, errorBox, simpleTable, fmtTime, INDICATOR_NAMES, PAGE_LABELS } from './tcommon.js';

const COLORS = ['#94a3b8', '#0ea5e9', '#2563eb'];
const ITEM_LABELS = { equivalence: '중화점 부피', strength: '산의 세기', concentration: '농도', indicator: '지시약' };
const strength = (v) => (v === 'strong' ? '강산' : v === 'weak' ? '약산' : '—');
const indName = (v) => INDICATOR_NAMES[v] || v || '—';

function section(title) {
  const s = createEl('div', 'section-block record-section');
  s.appendChild(createEl('h2', 'section-title', title));
  return s;
}

function interpBlock(title, rows) {
  const box = createEl('div', 'compare-side');
  box.appendChild(createEl('strong', '', title));
  const dl = createEl('dl', 'record-dl');
  for (const [k, v] of rows) {
    dl.append(createEl('dt', '', k), createEl('dd', '', v || '—'));
  }
  box.appendChild(dl);
  return box;
}

function renderDetail(d) {
  const wrap = createEl('div');

  // 1. 3차시 실험 기록
  const practice = d.runs.filter((r) => r.mode === 'practice');
  const s1 = section('3차시 실험 기록');
  if (practice.length) {
    s1.appendChild(renderTitrationGraph({
      series: practice.map((r, i) => ({
        label: `${r.round}회차 (NaOH ${r.titrant_conc} M, ${indName(r.indicator)})`,
        points: r.points,
        color: COLORS[i % COLORS.length],
        endpointVolume: r.endpoint_volume
      }))
    }));
    s1.appendChild(simpleTable(
      ['회차', 'NaOH', '고른 이유', '지시약', '고른 이유', '종말점', '처음부터 다시', '측정 점'],
      practice.map((r) => [
        `${r.round}회차`, `${r.titrant_conc} M`, r.titrant_reason, indName(r.indicator), r.indicator_reason,
        r.endpoint_volume !== null ? `${r.endpoint_volume} mL` : '—', `${r.restarted_count}회`, `${r.points.length}개`
      ])
    ));
  } else {
    s1.appendChild(errorBox('아직 실험 기록이 없어요.'));
  }
  wrap.appendChild(s1);

  // 2. 4차시 원본 vs 5차시 최종
  const s2 = section('해석: 4차시 원본(13번)과 5차시 최종본(17번)');
  const first = d.submissions.interpretation?.payload;
  const fin = d.submissions.final?.payload;
  if (first) {
    const it = first.interpretation || {};
    const conf = first.confidence || {};
    const sides = createEl('div', 'compare-sides');
    sides.appendChild(interpBlock(`13번 원본 (${fmtTime(d.submissions.interpretation.ts)})`, [
      ['고른 회차', first.selectedRound ? `${first.selectedRound}회차 — ${first.selectedRoundReason || ''}` : ''],
      ['중화점', first.graph?.eqPoint ? `${first.graph.eqPoint.volumeMl.toFixed(2)} mL (pH ${first.graph.eqPoint.ph.toFixed(2)})` : ''],
      ['반당량점', first.graph?.halfEqPoint ? `${first.graph.halfEqPoint.volumeMl.toFixed(2)} mL (pH ${first.graph.halfEqPoint.ph.toFixed(2)})` : ''],
      ['산의 세기', `${strength(it.acidStrength)} — ${it.acidStrengthReason || ''} (확신도 ${conf.strength ?? '—'})`],
      ['농도', `${it.concentrationM || '—'} M — ${it.concentrationProcess || ''} (확신도 ${conf.concentration ?? '—'})`],
      ['적절한 지시약', `${indName(it.recommendedIndicator)} — ${it.recommendedIndicatorReason || ''} (확신도 ${conf.indicator ?? '—'})`]
    ]));
    if (fin) {
      const f = fin.final || {};
      sides.appendChild(interpBlock(`17번 최종본 (${fmtTime(d.submissions.final.ts)})`, [
        ['산의 세기', `${strength(f.acidStrength)} — ${f.acidStrengthReason || ''}`],
        ['농도', `${f.concentrationM || '—'} M — ${f.concentrationReason || ''}`],
        ['적절한 지시약', `${indName(f.indicator)} — ${f.indicatorReason || ''}`],
        ['한 줄 성찰', f.reflection]
      ]));
    } else {
      sides.appendChild(interpBlock('17번 최종본', [['상태', '아직 제출하지 않았어요.']]));
    }
    s2.appendChild(sides);
  } else {
    s2.appendChild(errorBox('아직 13번을 제출하지 않았어요.'));
  }
  wrap.appendChild(s2);

  // 3. 비교 활동지
  const s3 = section('5차시 비교 활동 (AI 결과 수용·거부)');
  if (d.ai_result) {
    const ai = d.ai_result;
    s3.appendChild(createEl('p', 'choice-card-sub', `AI 결과: 중화점 ${ai.equivalence_volume_ml} mL · ${strength(ai.acid_strength)} · ${ai.concentration_m} M · ${indName(ai.recommended_indicator)} (점 ${ai.point_count}개 사용)`));
  }
  if (d.comparisons.length) {
    s3.appendChild(simpleTable(['항목', '내 결과', 'AI 결과', '결정', '근거'], d.comparisons.map((c) => [
      ITEM_LABELS[c.item] || c.item, INDICATOR_NAMES[c.mine] || c.mine, INDICATOR_NAMES[c.ai] || c.ai,
      c.decision === 'accept' ? '받아들임' : c.decision === 'reject' ? '내 결과 유지' : '—', c.reason
    ])));
  } else {
    s3.appendChild(errorBox('아직 비교 활동을 제출하지 않았어요.'));
  }
  wrap.appendChild(s3);

  // 4. AI 대화
  const s4 = section(`AI 조교 대화 (${d.chats.filter((c) => c.role === 'user').length}회 질문)`);
  if (d.chats.length) {
    const log = createEl('div', 'chat-log');
    for (const c of d.chats) {
      const line = createEl('div', `chat-line ${c.role}`);
      line.append(
        createEl('span', 'chat-meta', `${PAGE_LABELS[c.page] || c.page} · ${c.mode === 'compare' ? '비교' : '질문'} · ${fmtTime(c.ts)}`),
        createEl('span', 'chat-text', `${c.role === 'user' ? '학생' : 'AI'}: ${c.content}`)
      );
      log.appendChild(line);
    }
    s4.appendChild(log);
  } else {
    s4.appendChild(errorBox('AI 조교에게 질문한 기록이 없어요.'));
  }
  wrap.appendChild(s4);

  // 5. 성찰
  const refl = d.events.find((e) => e.action === 'reflection_saved');
  if (refl) {
    const s5 = section('6차시 성찰 (18번)');
    const a = refl.payload?.answers || {};
    s5.appendChild(interpBlock(fmtTime(refl.ts), [
      ['AI 조교의 도움', a.ai_help], ['AI 결과 판단 기준', a.ai_judge], ['실제 실험과 비교', a.real_vs_virtual]
    ]));
    wrap.appendChild(s5);
  }

  // 6. 평가
  const evalRun = d.runs.find((r) => r.mode === 'eval');
  if (d.eval_assignment) {
    const s6 = section('7차시 평가');
    const a = d.eval_assignment;
    s6.appendChild(createEl('p', 'choice-card-sub', `배정된 시료: ${ACIDS[a.acid]?.name || a.acid} ${a.conc} M, ${a.sample_volume_ml} mL (채점은 T5에서)`));
    if (evalRun) {
      s6.appendChild(renderTitrationGraph({
        series: [{ label: `평가 실험 (NaOH ${evalRun.titrant_conc} M, ${indName(evalRun.indicator)})`, points: evalRun.points, color: '#7c3aed', endpointVolume: evalRun.endpoint_volume }]
      }));
    }
    const ev = d.submissions.eval?.payload;
    if (ev) {
      const it = ev.interpretation || {};
      s6.appendChild(interpBlock('평가 해석 제출', [
        ['산의 세기', `${strength(it.acidStrength)} — ${it.acidStrengthReason || ''}`],
        ['농도', `${it.concentrationM || '—'} M — ${it.concentrationProcess || ''}`],
        ['적절한 지시약', `${indName(it.recommendedIndicator)} — ${it.recommendedIndicatorReason || ''}`]
      ]));
    }
    wrap.appendChild(s6);
  }

  // 7. 조작 기록
  const s7 = section(`조작 기록 (최근 ${d.events.length}개)`);
  const details = document.createElement('details');
  details.appendChild(createEl('summary', '', '펼쳐 보기'));
  details.appendChild(simpleTable(['시각', '페이지', '동작', '내용'], d.events.map((e) => [
    fmtTime(e.ts), PAGE_LABELS[e.page] || e.page, e.action, e.payload ? JSON.stringify(e.payload).slice(0, 120) : ''
  ])));
  s7.appendChild(details);
  wrap.appendChild(s7);

  return wrap;
}

export function render({ navigate, params }) {
  const card = teacherCard('T4', '학생 기록', '학생을 고르면 조작 기록, AI 대화, 그래프·해석, 비교 활동지를 볼 수 있어요.');
  if (!apiEnabled()) return card;

  const pickerRow = createEl('div', 'section-block');
  const sel = createEl('select', 'select-input');
  sel.id = 't4-student';
  sel.setAttribute('aria-label', '학생 고르기');
  pickerRow.appendChild(sel);
  const slot = createEl('div');
  card.append(pickerRow, slot);

  const currentId = params.get('id');
  api.teacherOverview().then(({ students }) => {
    const ph = createEl('option', '', students.length ? '학생을 고르세요' : '학생이 없어요');
    ph.value = '';
    sel.appendChild(ph);
    for (const s of students) {
      const o = createEl('option', '', `${s.team_no}모둠 ${s.student_no}번`);
      o.value = String(s.id);
      o.selected = String(s.id) === currentId;
      sel.appendChild(o);
    }
  }).catch((err) => slot.appendChild(errorBox(err.message)));

  sel.addEventListener('change', () => {
    if (sel.value) navigate(`#/teacher/records?id=${sel.value}`);
  });

  if (currentId) {
    slot.appendChild(createEl('p', 'choice-card-sub', '불러오는 중…'));
    api.teacherStudent(currentId)
      .then((d) => slot.replaceChildren(renderDetail(d)))
      .catch((err) => slot.replaceChildren(errorBox(err.message)));
  }
  return card;
}
