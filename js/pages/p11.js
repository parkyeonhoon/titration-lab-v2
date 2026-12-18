import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '4차시 · 11번 페이지',
    title: '그래프 그리기',
    description: '축 이름과 눈금을 정하고 적정 곡선과 중화점·반당량점을 표시하는 화면입니다.'
  });
}
