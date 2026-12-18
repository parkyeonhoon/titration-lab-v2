import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '7차시 · 평가 E2',
    title: '평가 실험대',
    description: '다시 하기 없이 딱 1회만 중화 적정 실험을 진행하는 화면입니다.'
  });
}
