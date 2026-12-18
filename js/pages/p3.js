import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '3차시 · 3번 페이지',
    title: '미지 시료 확인',
    description: '선생님이 지정한 미지 산 시료의 상태를 확인하는 화면입니다.'
  });
}
