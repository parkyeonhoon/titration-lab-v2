import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '3차시 · 8번 페이지',
    title: '실험 기록 정리',
    description: '회차별 눈금을 정리하고 가장 믿을 만한 회차를 잠정 선택하는 화면입니다.'
  });
}
