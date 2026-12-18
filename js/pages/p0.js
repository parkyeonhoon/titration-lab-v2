import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '공통 · 0번 페이지',
    title: '이름표 고르기',
    description: '모둠 번호와 개인 번호를 목록에서 고르고 실험실에 들어가는 화면입니다.'
  });
}
