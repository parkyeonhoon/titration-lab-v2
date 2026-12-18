import { api, apiEnabled } from '../api.js';
import { createEl } from '../ui.js';
import { teacherCard, errorBox, simpleTable, fmtTime, minutesSince, PAGE_LABELS } from './tcommon.js';

/** 도움이 필요해 보이는 학생 (교사가 살펴볼 신호일 뿐, 판정이 아님) */
export function helpSignals(s) {
  const signals = [];
  const idle = minutesSince(s.last_active);
  const submitted = String(s.submitted || '');
  if (s.restarts >= 2) signals.push(`처음부터 다시 ${s.restarts}회`);
  if (s.ai_questions >= 8) signals.push(`AI 질문 ${s.ai_questions}회`);
  if (idle !== null && idle >= 10 && !submitted.includes('final')) signals.push(`${idle}분째 활동 없음`);
  if (s.last_page === '6' && s.rounds_done === 0 && idle !== null && idle >= 5) signals.push('실험대에서 오래 머묾');
  return signals;
}

export function render({ navigate, onLeave }) {
  const card = teacherCard('T2', '현황판', '학생별 진행 상황을 15초마다 새로 고쳐요. 이름표를 누르면 그 학생의 기록(T4)으로 가요.');
  if (!apiEnabled()) return card;

  const meta = createEl('p', 'choice-card-sub');
  const summary = createEl('div', 'summary-grid');
  const slot = createEl('div');
  card.append(meta, summary, slot);

  async function load() {
    try {
      const { students } = await api.teacherOverview();
      const count = (pred) => students.filter(pred).length;
      const stat = (label, value) => {
        const item = createEl('div', 'summary-item');
        item.append(createEl('span', 'summary-label', label), createEl('span', 'summary-value', value));
        return item;
      };
      const needHelp = students.filter((s) => helpSignals(s).length);
      summary.replaceChildren(
        stat('접속한 학생', `${students.length}명`),
        stat('4차시 제출(13번)', `${count((s) => String(s.submitted || '').includes('interpretation'))}명`),
        stat('5차시 제출(17번)', `${count((s) => String(s.submitted || '').includes('final'))}명`),
        stat('평가 제출', `${count((s) => String(s.submitted || '').includes('eval'))}명`),
        stat('살펴볼 학생', `${needHelp.length}명`)
      );

      if (!students.length) {
        slot.replaceChildren(errorBox('아직 접속한 학생이 없어요. T1에서 [시연 데이터 넣기]를 누르면 예시 학생 3명이 생겨요.'));
      } else {
        const rows = students.map((s) => {
          const link = createEl('a', 'table-link', `${s.team_no}모둠 ${s.student_no}번`);
          link.href = `#/teacher/records?id=${s.id}`;
          const subs = String(s.submitted || '');
          const subText = [subs.includes('interpretation') ? '13번' : null, subs.includes('final') ? '17번' : null, subs.includes('eval') ? '평가' : null]
            .filter(Boolean).join(' · ') || '—';
          const signals = helpSignals(s);
          const help = signals.length ? createEl('span', 'help-badge', signals.join(', ')) : '—';
          return [
            link,
            PAGE_LABELS[s.last_page] || (s.last_page ?? '—'),
            `${s.rounds_done}회`,
            subText,
            String(s.ai_questions),
            fmtTime(s.last_active),
            help
          ];
        });
        slot.replaceChildren(simpleTable(['이름표', '현재 페이지', '완료한 회차', '제출', 'AI 질문', '마지막 활동', '살펴볼 점'], rows));
      }
      meta.textContent = `마지막 새로 고침: ${new Date().toLocaleTimeString('ko-KR')}`;
    } catch (err) {
      slot.replaceChildren(errorBox(err.message));
    }
  }

  load();
  const timer = setInterval(load, 15000);
  onLeave(() => clearInterval(timer));
  return card;
}
