/**
 * 가상 중화 적정 실험실 화학 모델 (25 °C, 활동도 보정 없음, 순수 함수)
 * 전하 균형식을 이분법으로 풀어 pH를 계산한다.
 */

export const KW = 1.0e-14;

export const ACIDS = {
  hcl: {
    id: 'hcl',
    name: '염산',
    formula: 'HCl',
    strong: true,
    ka: null
  },
  formic: {
    id: 'formic',
    name: '폼산',
    formula: 'HCOOH',
    strong: false,
    ka: 1.8e-4
  },
  acetic: {
    id: 'acetic',
    name: '아세트산',
    formula: 'CH3COOH',
    strong: false,
    ka: 1.8e-5
  }
};

export const TITRANT_CONCS = [0.05, 0.1, 0.2];

export const INDICATORS = {
  methyl_orange: {
    id: 'methyl_orange',
    name: '메틸 오렌지',
    range: [3.1, 4.4],
    rangeLabel: 'pH 3.1 ~ 4.4',
    acidColor: [220, 38, 38],     // 빨강
    midColor: [249, 115, 22],     // 주황
    baseColor: [234, 179, 8],     // 노랑
    acidLabel: '빨강',
    midLabel: '주황 (변색 구간)',
    baseLabel: '노랑'
  },
  btb: {
    id: 'btb',
    name: 'BTB',
    range: [6.0, 7.6],
    rangeLabel: 'pH 6.0 ~ 7.6',
    acidColor: [234, 179, 8],     // 노랑
    midColor: [34, 197, 94],      // 초록
    baseColor: [37, 99, 235],     // 파랑
    acidLabel: '노랑',
    midLabel: '초록 (변색 구간)',
    baseLabel: '파랑'
  },
  phenolphthalein: {
    id: 'phenolphthalein',
    name: '페놀프탈레인',
    range: [8.2, 10.0],
    rangeLabel: 'pH 8.2 ~ 10.0',
    acidColor: [241, 245, 249],   // 무색(투명한 용액)
    midColor: [244, 114, 182],    // 연한 분홍
    baseColor: [219, 39, 119],    // 진한 분홍
    acidLabel: '무색',
    midLabel: '연한 분홍 (변색 구간)',
    baseLabel: '진한 분홍'
  },
  none: {
    id: 'none',
    name: '필요 없음',
    range: null,
    rangeLabel: '지시약 없음',
    acidColor: [241, 245, 249],
    midColor: [241, 245, 249],
    baseColor: [241, 245, 249],
    acidLabel: '무색',
    midLabel: '무색',
    baseLabel: '무색'
  }
};

/**
 * 전하 균형식 잔차 f(pH) = [H+] + [Na+] - [OH-] - [A-]
 * pH가 커질수록 엄격하게 감소하므로 이분법으로 유일해를 구한다.
 *
 * @param {number} ph
 * @param {number} cA - 희석 후 산의 총 농도 (M)
 * @param {number} cB - 희석 후 Na+ 농도 (M)
 * @param {{ strong: boolean, ka: number | null }} acidSpec
 * @returns {number}
 */
function chargeBalanceResidual(ph, cA, cB, acidSpec) {
  const h = Math.pow(10, -ph);
  const oh = KW / h;
  const aMinus = acidSpec.strong ? cA : cA * (acidSpec.ka / (h + acidSpec.ka));
  return h + cB - oh - aMinus;
}

/**
 * 1가 산(HCl, 폼산, 아세트산)을 NaOH로 적정할 때의 pH를 전하 균형식으로 계산한다.
 *
 * @param {{
 *   acidId: 'hcl' | 'formic' | 'acetic',
 *   acidConcM: number,
 *   acidVolumeMl: number,
 *   titrantConcM: number,
 *   titrantVolumeMl: number
 * }} params
 * @returns {number} 계산된 pH
 */
export function calculatePH({
  acidId,
  acidConcM,
  acidVolumeMl,
  titrantConcM,
  titrantVolumeMl
}) {
  const acidSpec = ACIDS[acidId];
  if (!acidSpec) {
    throw new Error(`알 수 없는 산 종류입니다: ${acidId}`);
  }
  if (acidConcM < 0 || acidVolumeMl <= 0 || titrantConcM < 0 || titrantVolumeMl < 0) {
    throw new Error('농도와 부피 값은 0 이상(시료 부피는 양수)이어야 합니다.');
  }

  const totalVolumeMl = acidVolumeMl + titrantVolumeMl;
  const cA = (acidConcM * acidVolumeMl) / totalVolumeMl;
  const cB = (titrantConcM * titrantVolumeMl) / totalVolumeMl;

  let low = -1.0;
  let high = 15.0;

  for (let i = 0; i < 80; i += 1) {
    const mid = (low + high) / 2;
    const residual = chargeBalanceResidual(mid, cA, cB, acidSpec);
    if (residual > 0) {
      low = mid;
    } else {
      high = mid;
    }
  }

  return (low + high) / 2;
}

/**
 * 측정 오차 적용 (±0.02 pH 무작위). errorMode가 꺼져 있으면 그대로 반환.
 *
 * @param {number} exactPh
 * @param {boolean} errorMode
 * @param {() => number} [rng]
 * @returns {number}
 */
export function applyPhMeasurementError(exactPh, errorMode, rng = Math.random) {
  if (!errorMode) {
    return exactPh;
  }
  const delta = (rng() * 2 - 1) * 0.02;
  return Math.max(0, Math.min(14, exactPh + delta));
}

/**
 * 종말점 눈금 읽기 오차 적용 (±0.02 mL 무작위). errorMode가 꺼져 있으면 그대로 반환.
 *
 * @param {number} exactVolumeMl
 * @param {boolean} errorMode
 * @param {() => number} [rng]
 * @returns {number}
 */
export function applyVolumeMeasurementError(exactVolumeMl, errorMode, rng = Math.random) {
  if (!errorMode) {
    return exactVolumeMl;
  }
  const delta = (rng() * 2 - 1) * 0.02;
  return Math.max(0, exactVolumeMl + delta);
}

function lerpChannel(a, b, t) {
  return Math.round(a + (b - a) * t);
}

function lerpRgb(c1, c2, t) {
  return [
    lerpChannel(c1[0], c2[0], t),
    lerpChannel(c1[1], c2[1], t),
    lerpChannel(c1[2], c2[2], t)
  ];
}

/**
 * pH 값에 따른 지시약 색과 한국어 설명을 돌려준다 (pH 계산에는 영향을 주지 않음).
 *
 * @param {string} indicatorId
 * @param {number} ph
 * @returns {{ cssColor: string, label: string, alpha: number }}
 */
export function getIndicatorColor(indicatorId, ph) {
  const spec = INDICATORS[indicatorId] || INDICATORS.none;
  if (!spec.range) {
    const [r, g, b] = spec.acidColor;
    return {
      cssColor: `rgba(${r}, ${g}, ${b}, 0.45)`,
      label: spec.acidLabel,
      alpha: 0.45
    };
  }

  const [low, high] = spec.range;
  const isPhenol = spec.id === 'phenolphthalein';

  if (ph < low) {
    const [r, g, b] = spec.acidColor;
    const alpha = isPhenol ? 0.45 : 0.78;
    return {
      cssColor: `rgba(${r}, ${g}, ${b}, ${alpha})`,
      label: spec.acidLabel,
      alpha
    };
  }

  if (ph > high) {
    const [r, g, b] = spec.baseColor;
    return {
      cssColor: `rgba(${r}, ${g}, ${b}, 0.84)`,
      label: spec.baseLabel,
      alpha: 0.84
    };
  }

  const t = (ph - low) / (high - low);
  const midPoint = 0.5;
  const rgb = t < midPoint
    ? lerpRgb(spec.acidColor, spec.midColor, t / midPoint)
    : lerpRgb(spec.midColor, spec.baseColor, (t - midPoint) / midPoint);

  const alpha = isPhenol ? 0.45 + t * 0.39 : 0.8;
  return {
    cssColor: `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha.toFixed(2)})`,
    label: spec.midLabel,
    alpha
  };
}
