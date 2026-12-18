import { createEl } from '../ui.js';
import { getSampleInfo, refreshSettings } from '../state.js';

/** 교사가 정한 시료 부피와 오차 설정을 서버에서 받아 둔다. */
export async function prepare() {
  await refreshSettings();
}

export function render() {
  const sample = getSampleInfo();

  const card = createEl('section', 'page-card');
  card.append(
    createEl('p', 'page-kicker', '3차시 · 3번 페이지'),
    createEl('h1', 'page-title', '미지 시료 확인'),
    createEl('p', 'page-desc', '오늘 탐구할 미지 산 시료의 기본 정보를 확인하세요. 산의 종류와 농도는 실험을 통해 직접 밝혀야 합니다.')
  );

  const showcase = createEl('div', 'sample-showcase');

  const bottle = createEl('div', 'sample-bottle');
  bottle.append(
    createEl('div', 'sample-cap'),
    createEl('div', 'sample-tag', sample.label)
  );

  const infoGrid = createEl('div', 'summary-grid');
  infoGrid.style.flex = '1';
  infoGrid.style.marginTop = '0';

  const items = [
    ['시료 이름', sample.label],
    ['준비된 시료 부피', sample.volumeMl ? `${sample.volumeMl.toFixed(1)} mL` : '확인 중'],
    ['산의 정체', '비공개 (탐구 대상)'],
    ['시료 농도', '비공개 (탐구 대상)'],
    ['측정 오차', sample.errorMode ? '켜짐 (±0.02 pH, ±0.02 mL)' : '꺼짐']
  ];

  for (const [label, value] of items) {
    const item = createEl('div', 'summary-item');
    item.append(
      createEl('span', 'summary-label', label),
      createEl('span', 'summary-value', value)
    );
    infoGrid.appendChild(item);
  }

  showcase.append(bottle, infoGrid);
  card.appendChild(showcase);

  return card;
}
