import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '5차시 · 15번 페이지',
    title: '차이 찾기',
    description: '항목별로 내 결과와 AI 결과를 나란히 비교하는 화면입니다.'
  });
}
