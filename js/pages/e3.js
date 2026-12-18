import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '7차시 · 평가 E3',
    title: '표 입력과 그래프 그리기',
    description: '평가 실험에서 측정한 부피와 pH를 표로 입력하고 그래프를 그리는 화면입니다.'
  });
}
