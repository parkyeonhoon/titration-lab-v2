import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '6차시 · 18번 페이지',
    title: '성찰',
    description: '탐구 과정 전체를 돌아보며 배운 점을 정리하는 선택 성찰 화면입니다.'
  });
}
