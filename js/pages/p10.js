import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '4차시 · 10번 페이지',
    title: '표 입력',
    description: '선택한 회차의 부피와 pH 값을 표에 직접 입력하는 화면입니다.'
  });
}
