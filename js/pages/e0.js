import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '7차시 · 평가 E0',
    title: '평가 시작',
    description: '평가 모드 안내를 확인하고 평가를 시작하는 화면입니다.'
  });
}
