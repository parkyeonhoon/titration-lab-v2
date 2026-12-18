import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '3차시 · 7번 페이지',
    title: '회차 결과',
    description: '종말점 부피와 지난 회차 곡선을 비교하고 다음 회차 진행을 선택하는 화면입니다.'
  });
}
