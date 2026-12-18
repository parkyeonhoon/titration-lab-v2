import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '교사 화면 · T3',
    title: '진행 제어',
    description: '차시별 단계 열기·잠그기, 성찰 열기, AI 조교 켜기·끄기, 평가 모드를 제어하는 화면입니다.',
    isTeacher: true
  });
}
