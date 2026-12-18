import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '4차시 · 13번 페이지',
    title: '제출',
    description: '판단별 확신도를 고르고 4차시 해석을 최종 제출하는 화면입니다.'
  });
}
