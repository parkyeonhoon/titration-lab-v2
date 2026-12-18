import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '5차시 · 16번 페이지',
    title: '수용·거부',
    description: '항목마다 AI 결과를 받아들일지 거부할지 결정하고 근거를 쓰는 화면입니다.'
  });
}
