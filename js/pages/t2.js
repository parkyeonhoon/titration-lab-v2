import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '교사 화면 · T2',
    title: '현황판',
    description: '학생별 현재 페이지, 회차, 제출 여부, AI 질문 수와 도움이 필요한 학생을 확인하는 화면입니다.',
    isTeacher: true
  });
}
