import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '3차시 · 6번 페이지',
    title: '실험대',
    description: '뷰렛으로 표준 용액을 넣으며 pH 미터와 지시약 색 변화를 관찰하는 화면입니다.'
  });
}
