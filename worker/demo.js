/**
 * [시연 데이터 넣기] (AGENTS.md 7절)
 * 가상의 학생 3명(1-1, 1-2, 2-1)의 3차시 실험, 4차시 제출, 5차시 비교 기록을 만든다.
 * 값은 지금 교사가 정한 미지 시료로 실제 계산한다.
 */
import { ACIDS } from '../js/chem.js';

const DEMO = [
  {
    team: 1, no: 1, final: true, eval: true,
    rounds: [
      { titrant: 0.1, indicator: 'btb', reason: '중간 농도라 부피를 읽기 좋을 것 같아서', indReason: '중성 근처에서 색이 바뀌어서' },
      { titrant: 0.1, indicator: 'phenolphthalein', reason: '같은 농도로 지시약만 바꿔 보려고', indReason: '1회차에서 색이 너무 일찍 바뀐 것 같아서' },
      { titrant: 0.1, indicator: 'phenolphthalein', reason: '같은 조건으로 한 번 더 확인', indReason: '2회차와 비교하려고' }
    ],
    trusted: 3, strengthRight: true, concError: 0, indicator: 'phenolphthalein', aiIndicator: 'phenolphthalein',
    decisions: ['accept', 'accept', 'accept', 'accept']
  },
  {
    team: 1, no: 2, final: true, eval: false,
    rounds: [
      { titrant: 0.2, indicator: 'methyl_orange', reason: '빨리 끝내고 싶어서 진한 용액', indReason: '색이 선명해서' },
      { titrant: 0.1, indicator: 'none', reason: '0.2 M은 한 방울에 너무 많이 변해서', indReason: 'pH 미터만 보고 판단해 보려고' },
      { titrant: 0.1, indicator: 'btb', reason: '2회차와 같은 농도', indReason: '중화점이 pH 7이라고 생각해서' }
    ],
    trusted: 2, strengthRight: false, concError: 0.004, indicator: 'btb', aiIndicator: 'phenolphthalein',
    decisions: ['accept', 'accept', 'reject', 'accept']
  },
  {
    team: 2, no: 1, final: false, eval: false,
    rounds: [
      { titrant: 0.1, indicator: 'phenolphthalein', reason: '교과서에서 자주 쓰는 농도', indReason: '산을 염기로 적정할 때 쓴다고 배워서' },
      { titrant: 0.1, indicator: 'phenolphthalein', reason: '같은 조건으로 반복', indReason: '같은 지시약' },
      { titrant: 0.2, indicator: 'phenolphthalein', reason: '농도를 바꾸면 어떻게 되는지 궁금해서', indReason: '같은 지시약' }
    ],
    trusted: 1, strengthRight: true, concError: -0.006, indicator: 'phenolphthalein', aiIndicator: 'phenolphthalein',
    decisions: []
  }
];

function volumesFor(ve) {
  const vols = [];
  const push = (v) => {
    const r = Math.round(v * 100) / 100;
    if (r <= 50 && (!vols.length || r > vols[vols.length - 1])) vols.push(r);
  };
  for (let v = 0; v <= Math.max(0, ve - 2); v += 1) push(v);
  for (let v = Math.max(0, Math.floor(ve - 2)) + 0.5; v < ve - 0.3; v += 0.5) push(v);
  for (let v = ve - 0.3; v <= ve + 0.3; v += 0.05) push(Math.round(v / 0.05) * 0.05);
  for (let v = Math.ceil(ve + 0.5); v <= Math.min(50, ve + 6); v += 1) push(v);
  return vols;
}

function phAt(curve, v) {
  return curve[Math.min(curve.length - 1, Math.round(v / 0.05))];
}

function minutesAgo(n) {
  return new Date(Date.now() - n * 60 * 1000).toISOString();
}

export async function seedDemoData(env, settings, { buildCurve, registerStudent }) {
  const Vs = settings.sample_volume_ml;
  const acidStrong = Boolean(ACIDS[settings.unknown_acid]?.strong);
  const created = [];

  for (const d of DEMO) {
    // 같은 이름표의 예전 기록을 지우고 새로 만든다.
    const old = await env.DB.prepare('SELECT id FROM students WHERE team_no = ? AND student_no = ?').bind(d.team, d.no).first();
    if (old) {
      const runIds = (await env.DB.prepare('SELECT id FROM runs WHERE student_id = ?').bind(old.id).all()).results.map((r) => r.id);
      const stmts = runIds.map((id) => env.DB.prepare('DELETE FROM run_points WHERE run_id = ?').bind(id));
      for (const t of ['runs', 'events', 'chats', 'submissions', 'ai_results', 'comparisons', 'eval_assignments']) {
        stmts.push(env.DB.prepare(`DELETE FROM ${t} WHERE student_id = ?`).bind(old.id));
      }
      await env.DB.batch(stmts);
    }
    const { student_id: sid } = await registerStudent({ team_no: d.team, student_no: d.no });
    created.push(`${d.team}-${d.no}`);

    const roundData = [];
    let t = 80;
    for (let i = 0; i < d.rounds.length; i += 1) {
      const r = d.rounds[i];
      const ve = (settings.unknown_conc * Vs) / r.titrant;
      const titrant = ve > 45 ? 0.1 : r.titrant;
      const veUse = (settings.unknown_conc * Vs) / titrant;
      const curve = buildCurve(settings, titrant);
      const points = volumesFor(veUse).map((v, seq) => ({ seq, volumeMl: v, ph: phAt(curve, v) }));
      // 1회차는 지시약에 따라 종말점을 조금 일찍 표시한 것으로 만든다.
      const early = i === 0 && (r.indicator === 'methyl_orange' || r.indicator === 'btb');
      const endpoint = Math.round((early ? veUse - 0.4 : veUse + 0.05) * 100) / 100;
      const started = minutesAgo(t);
      const ended = minutesAgo(t - 9);
      t -= 12;
      const run = await env.DB.prepare(
        `INSERT INTO runs (student_id, mode, round, titrant_conc, indicator, titrant_reason, indicator_reason,
           endpoint_volume, restarted_count, started_at, ended_at)
         VALUES (?, 'practice', ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`
      )
        .bind(sid, i + 1, titrant, r.indicator, r.reason, r.indReason, endpoint, i === 1 && d.no === 2 ? 1 : 0, started, ended)
        .first();
      await env.DB.batch(
        points.map((p) =>
          env.DB.prepare('INSERT INTO run_points (run_id, seq, volume_ml, ph) VALUES (?, ?, ?, ?)').bind(run.id, p.seq, p.volumeMl, p.ph)
        )
      );
      await env.DB.batch([
        env.DB.prepare('INSERT INTO events (student_id, page, action, payload_json, ts) VALUES (?, ?, ?, ?, ?)')
          .bind(sid, '4', 'choose_titrant', JSON.stringify({ round: i + 1, titrantConc: titrant }), started),
        env.DB.prepare('INSERT INTO events (student_id, page, action, payload_json, ts) VALUES (?, ?, ?, ?, ?)')
          .bind(sid, '6', 'mark_endpoint', JSON.stringify({ round: i + 1, endpointVolume: endpoint }), ended),
        env.DB.prepare('INSERT INTO events (student_id, page, action, payload_json, ts) VALUES (?, ?, ?, ?, ?)')
          .bind(sid, '6', 'complete_round', JSON.stringify({ round: i + 1, endpointVolume: endpoint }), ended)
      ]);
      roundData.push({ round: i + 1, titrant, veUse, points, curve, endpoint });
    }

    // 3차시 AI 질문 기록
    await env.DB.batch([
      env.DB.prepare("INSERT INTO chats (student_id, page, mode, role, content, ts) VALUES (?, '6', 'question', 'user', ?, ?)")
        .bind(sid, '색이 갑자기 바뀌었어, 이제 멈춰도 돼?', minutesAgo(70)),
      env.DB.prepare("INSERT INTO chats (student_id, page, mode, role, content, ts) VALUES (?, '6', 'question', 'assistant', ?, ?)")
        .bind(sid, '색이 바뀌기 직전과 직후에 pH가 얼마나 달라졌나요? 표에서 pH가 한 번에 가장 크게 바뀐 곳을 찾아볼까요?', minutesAgo(70)),
      env.DB.prepare("INSERT INTO chats (student_id, page, mode, role, content, ts) VALUES (?, '7', 'question', 'user', ?, ?)")
        .bind(sid, '1회차랑 2회차 종말점이 왜 달라?', minutesAgo(50)),
      env.DB.prepare("INSERT INTO chats (student_id, page, mode, role, content, ts) VALUES (?, '7', 'question', 'assistant', ?, ?)")
        .bind(sid, '두 회차에서 바꾼 조건은 무엇이었나요? 그 조건이 종말점을 알아차리는 순간에 어떤 영향을 주었을까요?', minutesAgo(50))
    ]);

    // 4차시 해석 제출 (13번)
    const tr = roundData[d.trusted - 1];
    const eqIdx = tr.points.reduce((best, p, i) => (Math.abs(p.volumeMl - tr.veUse) < Math.abs(tr.points[best].volumeMl - tr.veUse) ? i : best), 0);
    const halfV = Math.round((tr.veUse / 2) * 100) / 100;
    const pick = new Set([0, 2, 4, Math.max(0, eqIdx - 3), Math.max(0, eqIdx - 1), eqIdx, Math.min(tr.points.length - 1, eqIdx + 1), Math.min(tr.points.length - 1, eqIdx + 3), tr.points.length - 1]);
    const halfPt = tr.points.reduce((b, p) => (Math.abs(p.volumeMl - halfV) < Math.abs(b.volumeMl - halfV) ? p : b), tr.points[0]);
    pick.add(halfPt.seq);
    const myStrength = d.strengthRight ? (acidStrong ? 'strong' : 'weak') : (acidStrong ? 'weak' : 'strong');
    const myConc = Math.round((settings.unknown_conc + d.concError) * 1000) / 1000;
    const s4 = {
      selectedRound: d.trusted,
      selectedRoundReason: '종말점 근처를 가장 촘촘하게 측정한 회차라서',
      selectedPointSeqs: [...pick].sort((a, b) => a - b),
      graph: {
        xLabel: 'NaOH 부피 (mL)', xMin: '0', xMax: String(Math.ceil((tr.veUse + 8) / 5) * 5), xStep: '5',
        yLabel: 'pH', yMin: '0', yMax: '14', yStep: '2', connectCurve: true,
        eqPoint: { volumeMl: tr.points[eqIdx].volumeMl, ph: tr.points[eqIdx].ph },
        halfEqPoint: { volumeMl: halfPt.volumeMl, ph: halfPt.ph }
      },
      interpretation: {
        acidStrength: myStrength,
        acidStrengthReason: myStrength === 'weak' ? '처음 pH가 1보다 높고, 중화점 pH가 7보다 커서' : '처음 pH가 낮고 그래프가 7 근처에서 급하게 올라가서',
        concentrationM: String(myConc),
        concentrationProcess: `${tr.titrant} M × ${tr.points[eqIdx].volumeMl} mL = 미지 산 농도 × ${Vs} mL`,
        recommendedIndicator: d.indicator,
        recommendedIndicatorReason: '중화점 근처의 급격한 pH 변화 구간이 변색 범위와 겹쳐서',
        chosenIndicatorAppropriate: 'yes',
        chosenIndicatorAppropriateReason: '종말점과 중화점이 거의 같았다'
      },
      confidence: { strength: d.strengthRight ? 4 : 3, concentration: 3, indicator: 4 },
      submitted: true,
      submittedAt: minutesAgo(30)
    };
    await env.DB.prepare(
      "INSERT INTO submissions (student_id, kind, payload_json, confidence_json, locked, ts) VALUES (?, 'interpretation', ?, ?, 1, ?)"
    )
      .bind(sid, JSON.stringify(s4), JSON.stringify(s4.confidence), minutesAgo(30))
      .run();

    if (!d.final) {
      continue;
    }

    // 5차시 AI 결과와 비교, 최종 제출
    const ai = {
      equivalence_volume_ml: Math.round(tr.veUse * 100) / 100,
      equivalence_ph: Math.round(phAt(tr.curve, tr.veUse) * 100) / 100,
      equivalence_reason: '고른 점 가운데 pH가 가장 크게 뛴 구간의 가운데를 중화점으로 보았어요.',
      half_equivalence_volume_ml: halfV,
      half_equivalence_ph: Math.round(phAt(tr.curve, halfV) * 100) / 100,
      acid_strength: acidStrong ? 'strong' : 'weak',
      acid_strength_reason: acidStrong ? '처음 pH가 낮고 중화점 pH가 7 근처예요.' : '처음 pH가 같은 농도의 강산보다 높고, 중화점 pH가 7보다 커요.',
      concentration_m: Math.round(settings.unknown_conc * 1000) / 1000,
      concentration_process: `${tr.titrant} M × ${Math.round(tr.veUse * 100) / 100} mL ÷ ${Vs} mL`,
      recommended_indicator: d.aiIndicator,
      recommended_indicator_reason: '중화점의 pH가 이 지시약의 변색 범위 안에 있어요.',
      titrant_conc_m: tr.titrant,
      point_count: s4.selectedPointSeqs.length
    };
    await env.DB.prepare('INSERT INTO ai_results (student_id, payload_json, ts) VALUES (?, ?, ?)').bind(sid, JSON.stringify(ai), minutesAgo(20)).run();

    const items = [
      ['equivalence', `${s4.graph.eqPoint.volumeMl.toFixed(2)} mL`, `${ai.equivalence_volume_ml.toFixed(2)} mL`],
      ['strength', myStrength === 'strong' ? '강산' : '약산', ai.acid_strength === 'strong' ? '강산' : '약산'],
      ['concentration', `${myConc.toFixed(3)} M`, `${ai.concentration_m.toFixed(3)} M`],
      ['indicator', d.indicator, d.aiIndicator]
    ];
    const comparisons = items.map(([item, mine, aiText], i) => ({
      item, mine, ai: aiText, same: mine === aiText, decision: d.decisions[i],
      reason: d.decisions[i] === 'accept' ? '내 그래프에서도 같은 구간을 확인할 수 있어서 받아들였다.' : '내가 측정한 값으로 다시 계산해도 내 값이 맞아서 유지했다.'
    }));
    await env.DB.prepare(
      "INSERT INTO submissions (student_id, kind, payload_json, confidence_json, locked, ts) VALUES (?, 'final', ?, NULL, 1, ?)"
    )
      .bind(
        sid,
        JSON.stringify({
          final: {
            acidStrength: ai.acid_strength, acidStrengthReason: '처음 pH와 중화점 pH를 다시 확인했다',
            concentrationM: String(d.decisions[2] === 'accept' ? ai.concentration_m : myConc), concentrationReason: '중화점 부피로 다시 계산',
            indicator: d.aiIndicator, indicatorReason: '중화점 pH가 변색 범위 안', reflection: 'AI 답도 내 데이터로 확인해야 믿을 수 있다는 걸 알았다.'
          },
          comparisons,
          aiResult: ai,
          submittedAt: minutesAgo(10)
        }),
        minutesAgo(10)
      )
      .run();
    await env.DB.batch(
      comparisons.map((c) =>
        env.DB.prepare('INSERT INTO comparisons (student_id, item, mine, ai, decision, reason, ts) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .bind(sid, c.item, c.mine, c.ai, c.decision, c.reason, minutesAgo(12))
      )
    );
    await env.DB.prepare("INSERT INTO chats (student_id, page, mode, role, content, ts) VALUES (?, '15', 'compare', 'user', ?, ?)")
      .bind(sid, 'AI는 왜 이 부피를 중화점으로 골랐어?', minutesAgo(15))
      .run();
    await env.DB.prepare("INSERT INTO chats (student_id, page, mode, role, content, ts) VALUES (?, '15', 'compare', 'assistant', ?, ?)")
      .bind(sid, '고른 점들 가운데 pH가 가장 크게 바뀐 두 점 사이를 보았어요. 여러분의 그래프에서도 같은 구간이 가장 가파른지 확인해 보시겠어요?', minutesAgo(15))
      .run();

    if (d.eval) {
      // 평가 예시: 시료를 배정하고 1회 실험과 해석 제출까지
      const conc = 0.12;
      const acid = acidStrong ? 'acetic' : 'hcl';
      await env.DB.prepare('INSERT INTO eval_assignments (student_id, acid, conc, sample_volume_ml) VALUES (?, ?, ?, ?)')
        .bind(sid, acid, conc, Vs)
        .run();
      const ecurve = buildCurve({ unknown_acid: acid, unknown_conc: conc, sample_volume_ml: Vs }, 0.1);
      const eve = (conc * Vs) / 0.1;
      const epts = volumesFor(eve).map((v, seq) => ({ seq, volumeMl: v, ph: phAt(ecurve, v) }));
      const erun = await env.DB.prepare(
        `INSERT INTO runs (student_id, mode, round, titrant_conc, indicator, titrant_reason, indicator_reason, endpoint_volume, restarted_count, started_at, ended_at)
         VALUES (?, 'eval', 1, 0.1, 'phenolphthalein', '부피를 읽기 좋은 중간 농도', '중화점 pH가 7보다 클 것 같아서', ?, 0, ?, ?) RETURNING id`
      )
        .bind(sid, Math.round((eve + 0.05) * 100) / 100, minutesAgo(8), minutesAgo(4))
        .first();
      await env.DB.batch(
        epts.map((p) => env.DB.prepare('INSERT INTO run_points (run_id, seq, volume_ml, ph) VALUES (?, ?, ?, ?)').bind(erun.id, p.seq, p.volumeMl, p.ph))
      );
      await env.DB.prepare("INSERT INTO submissions (student_id, kind, payload_json, locked, ts) VALUES (?, 'eval', ?, 1, ?)")
        .bind(
          sid,
          JSON.stringify({
            eqPoint: { volumeMl: Math.round(eve * 100) / 100 },
            interpretation: {
              acidStrength: ACIDS[acid].strong ? 'strong' : 'weak', acidStrengthReason: '처음 pH와 중화점 pH로 판단',
              concentrationM: '0.12', concentrationProcess: `0.1 M × ${eve.toFixed(2)} mL ÷ ${Vs} mL`,
              recommendedIndicator: 'phenolphthalein', recommendedIndicatorReason: '급격한 변화 구간이 변색 범위와 겹침'
            }
          }),
          minutesAgo(2)
        )
        .run();
    }
  }
  return { ok: true, created };
}
