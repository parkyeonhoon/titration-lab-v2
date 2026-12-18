import { renderSkeletonPage } from './skeleton.js';

export function render() {
  return renderSkeletonPage({
    kicker: '4차시 · 12번 페이지',
    title: '해석 쓰기',
    description: '산의 세기, 농도, 적절한 지시약과 각 판단의 근거를 작성하는 화면입니다.'
  });
}
