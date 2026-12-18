/**
 * 실험실 기본 설정
 */
export const CONFIG = {
  // Cloudflare Worker 주소. 비워 두면 서버 없이 이 브라우저 안에서만 동작한다(연습용).
  // 예: 'https://titration-lab-v2.<계정이름>.workers.dev'
  workerUrl: 'https://titration-lab-v2.parkyeonhoon.workers.dev',

  // 서버 없이 동작할 때만 쓰는 연습용 시료. 서버를 연결하면 쓰지 않는다.
  // 실제 수업의 미지 시료는 교사 화면(T1)에서 정하고 서버(D1)에만 저장한다.
  offlineSample: {
    acid: 'formic',
    concM: 0.08,
    volumeMl: 20.0,
    errorMode: false
  },

  // 1번 이론 학습 영상 주소 (유튜브 '퍼가기' 주소 등). 비워 두면 영상 칸을 보여 주지 않는다.
  theoryVideoUrl: '',

  sampleLabel: '미지 산 A',
  teamMax: 8,
  studentMax: 6,
  maxBuretMl: 50.0,
  maxPracticeRounds: 3
};
