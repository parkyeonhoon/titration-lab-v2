import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '교사 화면 · T5',
    title: '평가 관리',
    description: '학생별 평가 시료와 정답을 확인하고 채점 기준표 점수를 입력하는 화면입니다.',
    isTeacher: true
  });
}
