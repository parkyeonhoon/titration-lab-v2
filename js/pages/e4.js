import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '7차시 · 평가 E4',
    title: '평가 해석 제출',
    description: '평가 실험의 해석을 정리해 최종 제출하는 화면입니다.'
  });
}
