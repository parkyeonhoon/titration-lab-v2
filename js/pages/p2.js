import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '2차시 · 2번 페이지',
    title: '탐구 문제',
    description: '미지 산 A의 정체와 농도를 밝히는 탐구 문제를 확인하는 화면입니다.'
  });
}
