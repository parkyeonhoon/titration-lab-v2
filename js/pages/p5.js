import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '3차시 · 5번 페이지',
    title: '지시약 고르기',
    description: '사용할 지시약 종류(또는 필요 없음)와 고른 이유를 선택하는 화면입니다.'
  });
}
