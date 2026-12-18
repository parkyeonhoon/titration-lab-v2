import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '교사 화면 · T6',
    title: '내보내기',
    description: '학생 실험 기록과 평가 점수를 CSV 파일로 내려받는 화면입니다.',
    isTeacher: true
  });
}
