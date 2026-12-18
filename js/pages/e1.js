import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '7차시 · 평가 E1',
    title: '시약 선택',
    description: '무작위로 배정된 미지 시료를 확인하고 표준 용액과 지시약을 고르는 화면입니다.'
  });
}
