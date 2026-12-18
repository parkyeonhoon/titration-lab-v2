import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '1차시 · 1번 페이지',
    title: '이론 학습',
    description: '중화 적정의 원리 영상, 핵심 개념, 실험 안내사항을 확인하는 화면입니다.'
  });
}
