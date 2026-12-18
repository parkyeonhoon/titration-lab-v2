import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '5차시 · 17번 페이지',
    title: '최종 해석과 성찰',
    description: '최종 해석과 한 줄 성찰을 작성해 제출하는 화면입니다.'
  });
}
