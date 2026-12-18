/**
 * 실험실 기본 설정 (2차 작업: 서버 연결 전 임시 설정 포함)
 */
export const CONFIG = {
  // 임시 미지 시료 설정 (3번 페이지 등 학생 화면에서는 정체와 농도를 표시하지 않음)
  // acid: 'hcl' | 'formic' | 'acetic'
  demoUnknownSample: {
    label: '미지 산 A',
    acid: 'acetic',
    concM: 0.10,
    volumeMl: 20.0,
    errorMode: false
  },
  maxBuretMl: 50.0,
  maxPracticeRounds: 3
};
