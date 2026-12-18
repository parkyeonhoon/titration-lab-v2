import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '교사 화면 · T1',
    title: '수업 설정',
    description: '미지 시료와 측정 오차를 정하고 시연 데이터 넣기·기록 지우기를 실행하는 화면입니다.',
    isTeacher: true
  });
}
