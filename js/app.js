import * as p0 from './pages/p0.js';
import * as p1 from './pages/p1.js';
import * as p2 from './pages/p2.js';
import * as p3 from './pages/p3.js';
import * as p4 from './pages/p4.js';
import * as p5 from './pages/p5.js';
import * as p6 from './pages/p6.js';
import * as p7 from './pages/p7.js';
import * as p8 from './pages/p8.js';
import * as p9 from './pages/p9.js';
import * as p10 from './pages/p10.js';
import * as p11 from './pages/p11.js';
import * as p12 from './pages/p12.js';
import * as p13 from './pages/p13.js';
import * as p14 from './pages/p14.js';
import * as p15 from './pages/p15.js';
import * as p16 from './pages/p16.js';
import * as p17 from './pages/p17.js';
import * as p18 from './pages/p18.js';

import * as e0 from './pages/e0.js';
import * as e1 from './pages/e1.js';
import * as e2 from './pages/e2.js';
import * as e3 from './pages/e3.js';
import * as e4 from './pages/e4.js';

import * as t1 from './pages/t1.js';
import * as t2 from './pages/t2.js';
import * as t3 from './pages/t3.js';
import * as t4 from './pages/t4.js';
import * as t5 from './pages/t5.js';
import * as t6 from './pages/t6.js';

import { canAccessStudentRoute } from './flow.js';
import { loadState, getIdentity, refreshSettings, getCachedSettings } from './state.js';
import { apiEnabled, getSyncStatus } from './api.js';
import { mountAiAssistant } from './chat.js';

const SYNC_LABELS = {
  idle: '',
  pending: '저장 대기',
  saving: '저장 중…',
  saved: '서버에 저장됨',
  error: '저장 실패 · 다시 시도 중'
};

function createSyncBadge() {
  if (!apiEnabled()) {
    return null;
  }
  const badge = document.createElement('span');
  badge.className = 'sync-badge';
  const update = (status) => {
    badge.dataset.status = status;
    badge.textContent = SYNC_LABELS[status] || '';
    badge.hidden = !badge.textContent;
  };
  update(getSyncStatus());
  window.addEventListener('sync-status', (e) => {
    if (badge.isConnected) {
      update(e.detail);
    }
  });
  return badge;
}

function renderMessageCard(kickerText, titleText, descText, buttonText, buttonHash) {
  const card = document.createElement('section');
  card.className = 'page-card';
  const kicker = document.createElement('p');
  kicker.className = 'page-kicker';
  kicker.textContent = kickerText;
  const title = document.createElement('h1');
  title.className = 'page-title';
  title.textContent = titleText;
  const desc = document.createElement('p');
  desc.className = 'page-desc';
  desc.textContent = descText;
  card.append(kicker, title, desc);
  if (buttonText) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-primary';
    btn.style.marginTop = '18px';
    btn.textContent = buttonText;
    btn.addEventListener('click', () => {
      if (buttonHash === window.location.hash) {
        renderRoute();
      } else {
        window.location.hash = buttonHash;
      }
    });
    card.appendChild(btn);
  }
  return card;
}

const STUDENT_FLOW = [
  { hash: '#/p/0', stage: '공통', label: '0번 페이지', ai: 'none', module: p0 },
  { hash: '#/p/1', stage: '1차시', label: '1번 페이지', ai: 'question', module: p1 },
  { hash: '#/p/2', stage: '2차시', label: '2번 페이지', ai: 'question', module: p2 },
  { hash: '#/p/3', stage: '3차시', label: '3번 페이지', ai: 'question', module: p3 },
  { hash: '#/p/4', stage: '3차시', label: '4번 페이지', ai: 'question', module: p4 },
  { hash: '#/p/5', stage: '3차시', label: '5번 페이지', ai: 'question', module: p5 },
  { hash: '#/p/6', stage: '3차시', label: '6번 페이지', ai: 'question', module: p6 },
  { hash: '#/p/7', stage: '3차시', label: '7번 페이지', ai: 'question', module: p7 },
  { hash: '#/p/8', stage: '3차시', label: '8번 페이지', ai: 'question', module: p8 },
  { hash: '#/p/9', stage: '4차시', label: '9번 페이지', ai: 'locked', module: p9 },
  { hash: '#/p/10', stage: '4차시', label: '10번 페이지', ai: 'locked', module: p10 },
  { hash: '#/p/11', stage: '4차시', label: '11번 페이지', ai: 'locked', module: p11 },
  { hash: '#/p/12', stage: '4차시', label: '12번 페이지', ai: 'locked', module: p12 },
  { hash: '#/p/13', stage: '4차시', label: '13번 페이지', ai: 'locked', module: p13 },
  { hash: '#/p/14', stage: '5차시', label: '14번 페이지', ai: 'compare', module: p14 },
  { hash: '#/p/15', stage: '5차시', label: '15번 페이지', ai: 'compare', module: p15 },
  { hash: '#/p/16', stage: '5차시', label: '16번 페이지', ai: 'compare', module: p16 },
  { hash: '#/p/17', stage: '5차시', label: '17번 페이지', ai: 'compare', module: p17 },
  { hash: '#/p/18', stage: '6차시', label: '18번 페이지', ai: 'question', module: p18 },
  { hash: '#/e/0', stage: '7차시 (평가)', label: 'E0 페이지', ai: 'locked', isEval: true, module: e0 },
  { hash: '#/e/1', stage: '7차시 (평가)', label: 'E1 페이지', ai: 'locked', isEval: true, module: e1 },
  { hash: '#/e/2', stage: '7차시 (평가)', label: 'E2 페이지', ai: 'locked', isEval: true, module: e2 },
  { hash: '#/e/3', stage: '7차시 (평가)', label: 'E3 페이지', ai: 'locked', isEval: true, module: e3 },
  { hash: '#/e/4', stage: '7차시 (평가)', label: 'E4 페이지', ai: 'locked', isEval: true, module: e4 }
];

const TEACHER_ROUTES = [
  { hash: '#/teacher/settings', code: 'T1', label: '수업 설정', module: t1 },
  { hash: '#/teacher/dashboard', code: 'T2', label: '현황판', module: t2 },
  { hash: '#/teacher/control', code: 'T3', label: '진행 제어', module: t3 },
  { hash: '#/teacher/records', code: 'T4', label: '학생 기록', module: t4 },
  { hash: '#/teacher/eval', code: 'T5', label: '평가 관리', module: t5 },
  { hash: '#/teacher/export', code: 'T6', label: '내보내기', module: t6 }
];

const appEl = document.getElementById('app');
let renderToken = 0;
let lastAccessKey = '';
let leaveHandlers = []; // 화면을 떠날 때 정리할 일 (예: 현황판 자동 새로 고침 멈추기)

/** 지금 페이지의 접근 가능 여부와 AI 사용 여부를 한 줄로 요약 (교사 설정이 바뀌었는지 비교용) */
function accessKey(hash) {
  const settings = apiEnabled() ? getCachedSettings() : null;
  const access = canAccessStudentRoute(loadState(), hash, settings);
  return `${hash}|${access.allowed}|${settings ? settings.ai_enabled : ''}`;
}

// 학생 화면에서는 20초마다 교사 설정(차시 열기, AI 켜기·끄기)을 확인하고, 바뀌면 다시 그린다.
if (apiEnabled()) {
  setInterval(() => {
    const hash = getCurrentHash();
    if (!hash.startsWith('#/p/') && !hash.startsWith('#/e/')) {
      return;
    }
    if (document.querySelector('textarea:focus, input:focus')) {
      return; // 글을 쓰는 중에는 방해하지 않는다.
    }
    refreshSettings()
      .then(() => {
        if (getCurrentHash() === hash && accessKey(hash) !== lastAccessKey) {
          renderRoute();
        }
      })
      .catch(() => {});
  }, 20000);
}

function navigate(hash) {
  if (window.location.hash === hash) {
    renderRoute();
    return;
  }
  window.location.hash = hash;
}

function getCurrentHash() {
  const raw = window.location.hash;
  if (!raw || raw === '#') {
    return '#/';
  }
  return raw;
}

function renderHome() {
  document.body.classList.remove('ai-open');
  const screen = document.createElement('div');
  screen.className = 'home-screen';

  const center = document.createElement('main');
  center.className = 'home-center';

  const badge = document.createElement('span');
  badge.className = 'home-badge';
  badge.textContent = '고등학교 화학 반응의 세계';

  const title = document.createElement('h1');
  title.className = 'home-title';
  title.textContent = '가상 중화 적정 실험실';

  const subtitle = document.createElement('p');
  subtitle.className = 'home-subtitle';
  subtitle.textContent = '시작할 역할을 골라 주세요.';

  const actions = document.createElement('div');
  actions.className = 'home-actions';

  const studentBtn = document.createElement('button');
  studentBtn.type = 'button';
  studentBtn.className = 'btn btn-primary btn-role';
  studentBtn.textContent = '학생으로 시작';
  studentBtn.addEventListener('click', () => navigate('#/p/0'));

  const teacherBtn = document.createElement('button');
  teacherBtn.type = 'button';
  teacherBtn.className = 'btn btn-teacher btn-role';
  teacherBtn.textContent = '교사로 시작';
  teacherBtn.addEventListener('click', () => navigate('#/teacher/dashboard'));

  actions.append(studentBtn, teacherBtn);
  center.append(badge, title, subtitle, actions);

  const footer = document.createElement('footer');
  footer.className = 'home-footer';
  footer.textContent = '프로토타입 시연용입니다';

  screen.append(center, footer);
  appEl.replaceChildren(screen);
}

function renderStudentPage(index) {
  const entry = STUDENT_FLOW[index];
  const prevEntry = index > 0 ? STUDENT_FLOW[index - 1] : null;
  const nextEntry = index < STUDENT_FLOW.length - 1 ? STUDENT_FLOW[index + 1] : null;

  const topBar = document.createElement('header');
  topBar.className = 'top-bar';

  const topInner = document.createElement('div');
  topInner.className = 'top-bar-inner';

  const topRow = document.createElement('div');
  topRow.className = 'top-bar-row';

  const meta = document.createElement('div');
  meta.className = 'progress-meta';

  const stagePill = document.createElement('span');
  stagePill.className = entry.isEval ? 'stage-pill eval' : 'stage-pill';
  stagePill.textContent = entry.stage;

  const counter = document.createElement('span');
  counter.className = 'page-counter';
  counter.textContent = `${entry.label} (${index + 1} / ${STUDENT_FLOW.length})`;

  meta.append(stagePill, counter);

  const identity = getIdentity();
  if (identity) {
    const who = document.createElement('span');
    who.className = 'identity-chip';
    who.textContent = `${identity.teamNo}모둠 ${identity.studentNo}번`;
    meta.appendChild(who);
  }
  const syncBadge = createSyncBadge();
  if (syncBadge) {
    meta.appendChild(syncBadge);
  }

  const homeBtn = document.createElement('button');
  homeBtn.type = 'button';
  homeBtn.className = 'btn';
  homeBtn.textContent = '첫 화면으로';
  homeBtn.addEventListener('click', () => navigate('#/'));

  topRow.append(meta, homeBtn);

  const track = document.createElement('div');
  track.className = 'progress-track';

  const fill = document.createElement('div');
  fill.className = entry.isEval ? 'progress-fill eval' : 'progress-fill';
  const percent = Math.round(((index + 1) / STUDENT_FLOW.length) * 100);
  fill.style.width = `${percent}%`;

  track.appendChild(fill);
  topInner.append(topRow, track);
  topBar.appendChild(topInner);

  const bottomNav = document.createElement('nav');
  bottomNav.className = 'bottom-nav';
  bottomNav.setAttribute('aria-label', '페이지 이동');

  const bottomInner = document.createElement('div');
  bottomInner.className = 'bottom-nav-inner';

  if (prevEntry) {
    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'btn';
    prevBtn.textContent = '이전';
    prevBtn.addEventListener('click', () => navigate(prevEntry.hash));
    bottomInner.appendChild(prevBtn);
  } else {
    const spacer = document.createElement('span');
    spacer.className = 'nav-spacer';
    bottomInner.appendChild(spacer);
  }

  let gateState = {
    allowed: true,
    reason: '',
    onNext: null
  };

  let nextBtn = null;
  let nextHint = null;

  if (nextEntry) {
    const nextGroup = document.createElement('div');
    nextGroup.className = 'next-group';

    nextHint = document.createElement('span');
    nextHint.className = 'next-hint';

    nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'btn btn-primary';
    nextBtn.textContent = '다음';
    nextBtn.addEventListener('click', () => {
      if (!gateState.allowed) {
        return;
      }
      const targetHash = gateState.onNext ? gateState.onNext() : null;
      navigate(targetHash || nextEntry.hash);
    });

    nextGroup.append(nextHint, nextBtn);
    bottomInner.appendChild(nextGroup);
  }

  function updateNextGate(nextGate) {
    gateState = {
      ...gateState,
      ...nextGate
    };
    if (nextBtn) {
      nextBtn.disabled = !gateState.allowed;
    }
    if (nextHint) {
      nextHint.textContent = gateState.allowed ? '' : (gateState.reason || '');
    }
  }

  const main = document.createElement('main');
  main.className = 'page-main';

  const needsIdentity = entry.hash !== '#/p/0' && !getIdentity();
  const access = needsIdentity
    ? { allowed: true }
    : canAccessStudentRoute(loadState(), entry.hash, apiEnabled() ? getCachedSettings() : null);
  lastAccessKey = accessKey(entry.hash);
  if (needsIdentity) {
    main.appendChild(
      renderMessageCard(
        `${entry.stage} · ${entry.label}`,
        '먼저 이름표를 골라 주세요',
        '0번 페이지에서 모둠 번호와 개인 번호를 고르면 시작할 수 있어요.',
        '0번 페이지로 이동',
        '#/p/0'
      )
    );
    updateNextGate({ allowed: false, reason: '이름표를 먼저 골라 주세요.' });
  } else if (!access.allowed) {
    const blockedCard = document.createElement('section');
    blockedCard.className = 'page-card';

    const kicker = document.createElement('p');
    kicker.className = 'page-kicker';
    kicker.textContent = `${entry.stage} · ${entry.label}`;

    const title = document.createElement('h1');
    title.className = 'page-title';
    title.textContent = '아직 들어갈 수 없는 단계예요';

    const desc = document.createElement('p');
    desc.className = 'page-desc';
    desc.textContent = access.reason;

    const goBtn = document.createElement('button');
    goBtn.type = 'button';
    goBtn.className = 'btn btn-primary';
    goBtn.style.marginTop = '18px';
    if (access.teacherLock) {
      title.textContent = '선생님이 아직 열지 않은 단계예요';
      desc.textContent = access.reason.replace('선생님이 아직 열지 않은 단계예요. ', '').replace(/^\((\d)차시\)$/, '$1차시는 선생님이 열어 주면 들어갈 수 있어요.');
      goBtn.textContent = '다시 확인하기';
      goBtn.addEventListener('click', () => {
        refreshSettings().catch(() => {}).finally(() => renderRoute());
      });
    } else {
      goBtn.textContent = '13번 제출 페이지로 이동';
      goBtn.addEventListener('click', () => navigate(access.redirectTo || '#/p/13'));
    }

    blockedCard.append(kicker, title, desc, goBtn);
    main.appendChild(blockedCard);
    updateNextGate({ allowed: false, reason: access.reason });
  } else if (entry.module.prepare) {
    // 서버에서 필요한 값(pH 표, 설정)을 받아 온 뒤 그린다.
    const loading = renderMessageCard(`${entry.stage} · ${entry.label}`, '준비하는 중…', '잠시만 기다려 주세요.');
    main.appendChild(loading);
    updateNextGate({ allowed: false, reason: '' });
    const token = ++renderToken;
    entry.module
      .prepare()
      .then(() => {
        if (token !== renderToken) {
          return;
        }
        // 준비 중에 잠가 둔 [다음]을 풀고 그린다. 입력이 필요한 페이지는 render 안에서 다시 잠근다.
        updateNextGate({ allowed: true, reason: '', onNext: null });
        main.replaceChildren(entry.module.render({ navigate, updateNextGate }));
      })
      .catch((err) => {
        if (token !== renderToken) {
          return;
        }
        main.replaceChildren(
          renderMessageCard(
            `${entry.stage} · ${entry.label}`,
            '서버에 연결하지 못했어요',
            err.message || '잠시 뒤 다시 시도해 주세요.',
            '다시 시도',
            entry.hash
          )
        );
      });
  } else {
    main.appendChild(entry.module.render({ navigate, updateNextGate }));
  }

  bottomNav.appendChild(bottomInner);

  const nodes = [topBar, main, bottomNav];
  const pageId = entry.hash.replace('#/p/', '').replace('#/e/', 'E');
  const aiWrap = mountAiAssistant({ mode: entry.ai, pageId });
  if (aiWrap) {
    nodes.push(aiWrap);
  }
  appEl.replaceChildren(...nodes);
}

function renderTeacherPage(route) {
  document.body.classList.remove('ai-open');
  const topBar = document.createElement('header');
  topBar.className = 'top-bar';

  const topInner = document.createElement('div');
  topInner.className = 'top-bar-inner';

  const topRow = document.createElement('div');
  topRow.className = 'top-bar-row';

  const meta = document.createElement('div');
  meta.className = 'progress-meta';

  const pill = document.createElement('span');
  pill.className = 'stage-pill teacher';
  pill.textContent = `교사 화면 · ${route.code}`;

  const label = document.createElement('span');
  label.className = 'page-counter';
  label.textContent = route.label;

  meta.append(pill, label);

  const homeBtn = document.createElement('button');
  homeBtn.type = 'button';
  homeBtn.className = 'btn';
  homeBtn.textContent = '첫 화면으로';
  homeBtn.addEventListener('click', () => navigate('#/'));

  topRow.append(meta, homeBtn);

  const tabs = document.createElement('nav');
  tabs.className = 'teacher-tabs';
  tabs.setAttribute('aria-label', '교사 메뉴');

  for (const item of TEACHER_ROUTES) {
    const link = document.createElement('a');
    link.href = item.hash;
    link.className = item.hash === route.hash ? 'teacher-tab active' : 'teacher-tab';
    link.textContent = `${item.code} ${item.label}`;
    tabs.appendChild(link);
  }

  topInner.append(topRow, tabs);
  topBar.appendChild(topInner);

  const main = document.createElement('main');
  main.className = 'page-main';
  const params = new URLSearchParams(getCurrentHash().split('?')[1] || '');
  main.appendChild(route.module.render({ navigate, params, onLeave: (fn) => { leaveHandlers.push(fn); } }));

  appEl.replaceChildren(topBar, main);
}

function renderNotFound() {
  const main = document.createElement('main');
  main.className = 'page-main';

  const card = document.createElement('section');
  card.className = 'page-card';

  const title = document.createElement('h1');
  title.className = 'page-title';
  title.textContent = '페이지를 찾을 수 없습니다';

  const desc = document.createElement('p');
  desc.className = 'page-desc';
  desc.textContent = '첫 화면으로 돌아가서 다시 선택해 주세요.';

  const homeBtn = document.createElement('button');
  homeBtn.type = 'button';
  homeBtn.className = 'btn btn-primary';
  homeBtn.style.marginTop = '20px';
  homeBtn.textContent = '첫 화면으로';
  homeBtn.addEventListener('click', () => navigate('#/'));

  card.append(title, desc, homeBtn);
  main.appendChild(card);
  appEl.replaceChildren(main);
}

function renderRoute() {
  renderToken += 1;
  for (const fn of leaveHandlers) {
    try {
      fn();
    } catch {
      // 무시
    }
  }
  leaveHandlers = [];
  const hash = getCurrentHash();

  if (hash === '#/') {
    renderHome();
    return;
  }

  const studentIndex = STUDENT_FLOW.findIndex((item) => item.hash === hash);
  if (studentIndex !== -1) {
    renderStudentPage(studentIndex);
    return;
  }

  const teacherRoute = TEACHER_ROUTES.find((item) => item.hash === hash.split('?')[0]);
  if (teacherRoute) {
    renderTeacherPage(teacherRoute);
    return;
  }

  renderNotFound();
}

window.addEventListener('hashchange', renderRoute);

// 서버가 연결되어 있으면 시작할 때 설정을 한 번 받아 둔다.
if (apiEnabled()) {
  refreshSettings().catch(() => {});
}
window.addEventListener('DOMContentLoaded', renderRoute);
if (document.readyState !== 'loading') {
  renderRoute();
}
