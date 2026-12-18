import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '3차시 · 4번 페이지',
    title: '표준 용액 고르기',
    description: '실험에 사용할 NaOH 표준 용액의 농도와 고른 이유를 작성하는 화면입니다.'
  });
}
