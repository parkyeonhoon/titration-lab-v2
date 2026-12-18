import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '5차시 · 14번 페이지',
    title: 'AI 결과 받기',
    description: '내가 입력한 데이터로 AI가 만든 분석 결과를 확인하는 화면입니다.'
  });
}
