const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs = {}, text = null) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  if (text !== null) {
    el.textContent = text;
  }
  return el;
}

/**
 * 적정 곡선 SVG 그래프를 생성한다.
 * @param {{
 *   series: Array<{
 *     label: string,
 *     points: Array<{ volumeMl: number, ph: number }>,
 *     color: string,
 *     muted?: boolean,
 *     endpointVolume?: number | null
 *   }>,
 *   xMax?: number,
 *   emptyText?: string
 * }} options
 * @returns {HTMLElement}
 */
export function renderTitrationGraph({
  series = [],
  xMax: fixedXMax = null,
  emptyText = '아직 기록된 측정값이 없습니다.'
}) {
  const wrap = document.createElement('div');
  wrap.className = 'graph-wrap';

  const allPoints = series.flatMap((s) => s.points || []);
  const maxVol = allPoints.reduce((acc, p) => Math.max(acc, p.volumeMl), 0);
  const xMax = fixedXMax || Math.max(30, Math.ceil((maxVol + 5) / 10) * 10);
  const yMin = 0;
  const yMax = 14;

  const width = 640;
  const height = 360;
  const pad = { top: 20, right: 24, bottom: 52, left: 56 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const toX = (v) => pad.left + (Math.min(Math.max(v, 0), xMax) / xMax) * plotW;
  const toY = (ph) => pad.top + ((yMax - Math.min(Math.max(ph, yMin), yMax)) / (yMax - yMin)) * plotH;

  const svg = svgEl('svg', {
    viewBox: `0 0 ${width} ${height}`,
    class: 'titration-svg',
    role: 'img',
    'aria-label': '넣은 NaOH 부피에 따른 pH 변화 그래프'
  });

  svg.appendChild(svgEl('rect', {
    x: pad.left,
    y: pad.top,
    width: plotW,
    height: plotH,
    fill: '#ffffff',
    stroke: '#cbd5e1',
    'stroke-width': 1
  }));

  // 가로 격자 (pH 0~14, 2 단위)
  for (let ph = 0; ph <= 14; ph += 2) {
    const y = toY(ph);
    svg.appendChild(svgEl('line', {
      x1: pad.left,
      y1: y,
      x2: width - pad.right,
      y2: y,
      stroke: ph === 7 ? '#cbd5e1' : '#e2e8f0',
      'stroke-dasharray': ph === 7 ? '4 4' : 'none',
      'stroke-width': 1
    }));
    svg.appendChild(svgEl('text', {
      x: pad.left - 10,
      y: y + 4,
      'text-anchor': 'end',
      class: 'svg-tick'
    }, String(ph)));
  }

  // 세로 격자 (부피)
  const xStep = xMax <= 30 ? 5 : 10;
  for (let v = 0; v <= xMax; v += xStep) {
    const x = toX(v);
    svg.appendChild(svgEl('line', {
      x1: x,
      y1: pad.top,
      x2: x,
      y2: height - pad.bottom,
      stroke: '#e2e8f0',
      'stroke-width': 1
    }));
    svg.appendChild(svgEl('text', {
      x,
      y: height - pad.bottom + 18,
      'text-anchor': 'middle',
      class: 'svg-tick'
    }, String(v)));
  }

  // 축 이름
  svg.appendChild(svgEl('text', {
    x: pad.left + plotW / 2,
    y: height - 10,
    'text-anchor': 'middle',
    class: 'svg-axis-label'
  }, '넣은 NaOH 부피 (mL)'));

  const yLabel = svgEl('text', {
    x: 18,
    y: pad.top + plotH / 2,
    'text-anchor': 'middle',
    transform: `rotate(-90 18 ${pad.top + plotH / 2})`,
    class: 'svg-axis-label'
  }, 'pH');
  svg.appendChild(yLabel);

  if (allPoints.length === 0) {
    svg.appendChild(svgEl('text', {
      x: pad.left + plotW / 2,
      y: pad.top + plotH / 2,
      'text-anchor': 'middle',
      class: 'svg-empty'
    }, emptyText));
  }

  // 시리즈 그리기 (회색 지난 회차 먼저, 현재 회차 나중에)
  for (const item of series) {
    const pts = item.points || [];
    if (pts.length === 0) {
      continue;
    }

    if (pts.length >= 2) {
      const pointsStr = pts.map((p) => `${toX(p.volumeMl).toFixed(1)},${toY(p.ph).toFixed(1)}`).join(' ');
      svg.appendChild(svgEl('polyline', {
        fill: 'none',
        stroke: item.color,
        'stroke-width': item.muted ? 2 : 3,
        'stroke-dasharray': item.muted ? '5 4' : 'none',
        'stroke-linejoin': 'round',
        'stroke-linecap': 'round',
        points: pointsStr
      }));
    }

    for (const p of pts) {
      svg.appendChild(svgEl('circle', {
        cx: toX(p.volumeMl).toFixed(1),
        cy: toY(p.ph).toFixed(1),
        r: item.muted ? 2.5 : 3.5,
        fill: item.color
      }));
    }

    if (typeof item.endpointVolume === 'number') {
      const ex = toX(item.endpointVolume);
      svg.appendChild(svgEl('line', {
        x1: ex.toFixed(1),
        y1: pad.top,
        x2: ex.toFixed(1),
        y2: height - pad.bottom,
        stroke: item.muted ? '#94a3b8' : '#dc2626',
        'stroke-width': item.muted ? 1.5 : 2,
        'stroke-dasharray': '4 3'
      }));
      if (!item.muted) {
        svg.appendChild(svgEl('text', {
          x: Math.min(ex + 6, width - pad.right - 68),
          y: pad.top + 16,
          fill: '#dc2626',
          class: 'svg-endpoint-tag'
        }, `종말점 ${item.endpointVolume.toFixed(2)} mL`));
      }
    }
  }

  wrap.appendChild(svg);

  if (series.length > 0) {
    const legend = document.createElement('div');
    legend.className = 'graph-legend';
    for (const item of series) {
      const badge = document.createElement('span');
      badge.className = 'graph-legend-item';
      const swatch = document.createElement('span');
      swatch.className = 'graph-legend-swatch';
      swatch.style.backgroundColor = item.color;
      badge.append(swatch, document.createTextNode(item.label));
      legend.appendChild(badge);
    }
    wrap.appendChild(legend);
  }

  return wrap;
}
