import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '4차시 · 9번 페이지',
    title: '데이터 고르기',
    description: '해석에 사용할 실험 회차를 고르고 선택한 이유를 적는 화면입니다.'
  });
}
