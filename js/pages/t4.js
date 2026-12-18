import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '교사 화면 · T4',
    title: '학생 기록',
    description: '학생별 조작 기록, AI 대화, 그래프·해석, 비교 활동지를 확인하는 화면입니다.',
    isTeacher: true
  });
}
