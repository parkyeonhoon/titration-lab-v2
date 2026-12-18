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
        // 여러 회차를 겹쳐 그릴 때 종말점 글자가 겹치지 않게 한 줄씩 내린다.
        const labelRow = series.filter((s, j) => j < series.indexOf(item) && !s.muted && typeof s.endpointVolume === 'number').length;
        svg.appendChild(svgEl('text', {
          x: Math.min(ex + 6, width - pad.right - 68),
          y: pad.top + 16 + labelRow * 16,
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

function buildTicks(minVal, maxVal, stepVal) {
  const ticks = [];
  const eps = stepVal * 1e-6;
  for (let v = minVal; v <= maxVal + eps && ticks.length <= 52; v += stepVal) {
    ticks.push(Number(v.toFixed(4)));
  }
  return ticks;
}

function drawMarkerPoint(svg, x, y, color, labelText) {
  svg.appendChild(svgEl('circle', {
    cx: x.toFixed(1),
    cy: y.toFixed(1),
    r: 7,
    fill: '#ffffff',
    stroke: color,
    'stroke-width': 3
  }));
  svg.appendChild(svgEl('circle', {
    cx: x.toFixed(1),
    cy: y.toFixed(1),
    r: 3,
    fill: color
  }));
  svg.appendChild(svgEl('text', {
    x: (x + 10).toFixed(1),
    y: Math.max(y - 8, 28).toFixed(1),
    fill: color,
    class: 'svg-endpoint-tag'
  }, labelText));
}

/**
 * 11번/13번용 학생 맞춤 축 그래프 (점 찍기, 부피순 곡선 잇기, 클릭으로 중화점·반당량점 표시)
 * @param {{
 *   axes: { xLabel: string, xMin: number, xMax: number, xStep: number, yLabel: string, yMin: number, yMax: number, yStep: number },
 *   points: Array<{ volumeMl: number, ph: number }>,
 *   connectCurve: boolean,
 *   eqPoint: { volumeMl: number, ph: number } | null,
 *   halfEqPoint: { volumeMl: number, ph: number } | null,
 *   pickMode?: 'eq' | 'halfEq' | null,
 *   onPlotClick?: (pt: { volumeMl: number, ph: number }) => void
 * }} options
 * @returns {HTMLElement}
 */
export function renderCustomAxisGraph({
  axes,
  points = [],
  connectCurve = false,
  eqPoint = null,
  halfEqPoint = null,
  pickMode = null,
  onPlotClick = null
}) {
  const wrap = document.createElement('div');
  wrap.className = 'graph-wrap';

  const width = 640;
  const height = 380;
  const pad = { top: 24, right: 28, bottom: 56, left: 64 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const xSpan = axes.xMax - axes.xMin;
  const ySpan = axes.yMax - axes.yMin;
  const toX = (v) => pad.left + ((v - axes.xMin) / xSpan) * plotW;
  const toY = (ph) => pad.top + ((axes.yMax - ph) / ySpan) * plotH;

  const svg = svgEl('svg', {
    viewBox: `0 0 ${width} ${height}`,
    class: pickMode ? 'titration-svg interactive-pick' : 'titration-svg',
    role: 'img',
    'aria-label': `${axes.xLabel}에 따른 ${axes.yLabel} 그래프`
  });

  const clipId = `plot-clip-${Math.random().toString(36).slice(2, 8)}`;
  const defs = svgEl('defs');
  const clipPath = svgEl('clipPath', { id: clipId });
  clipPath.appendChild(svgEl('rect', {
    x: pad.left,
    y: pad.top,
    width: plotW,
    height: plotH
  }));
  defs.appendChild(clipPath);
  svg.appendChild(defs);

  svg.appendChild(svgEl('rect', {
    x: pad.left,
    y: pad.top,
    width: plotW,
    height: plotH,
    fill: '#ffffff',
    stroke: pickMode ? '#2563eb' : '#cbd5e1',
    'stroke-width': pickMode ? 2 : 1
  }));

  for (const yVal of buildTicks(axes.yMin, axes.yMax, axes.yStep)) {
    const y = toY(yVal);
    svg.appendChild(svgEl('line', {
      x1: pad.left,
      y1: y.toFixed(1),
      x2: width - pad.right,
      y2: y.toFixed(1),
      stroke: '#e2e8f0',
      'stroke-width': 1
    }));
    svg.appendChild(svgEl('text', {
      x: pad.left - 10,
      y: (y + 4).toFixed(1),
      'text-anchor': 'end',
      class: 'svg-tick'
    }, String(yVal)));
  }

  for (const xVal of buildTicks(axes.xMin, axes.xMax, axes.xStep)) {
    const x = toX(xVal);
    svg.appendChild(svgEl('line', {
      x1: x.toFixed(1),
      y1: pad.top,
      x2: x.toFixed(1),
      y2: height - pad.bottom,
      stroke: '#e2e8f0',
      'stroke-width': 1
    }));
    svg.appendChild(svgEl('text', {
      x: x.toFixed(1),
      y: height - pad.bottom + 20,
      'text-anchor': 'middle',
      class: 'svg-tick'
    }, String(xVal)));
  }

  svg.appendChild(svgEl('text', {
    x: pad.left + plotW / 2,
    y: height - 12,
    'text-anchor': 'middle',
    class: 'svg-axis-label'
  }, axes.xLabel));

  svg.appendChild(svgEl('text', {
    x: 18,
    y: pad.top + plotH / 2,
    'text-anchor': 'middle',
    transform: `rotate(-90 18 ${pad.top + plotH / 2})`,
    class: 'svg-axis-label'
  }, axes.yLabel));

  const plotGroup = svgEl('g', { 'clip-path': `url(#${clipId})` });

  if (connectCurve && points.length >= 2) {
    const sorted = [...points].sort((a, b) => a.volumeMl - b.volumeMl);
    const pointsStr = sorted.map((p) => `${toX(p.volumeMl).toFixed(1)},${toY(p.ph).toFixed(1)}`).join(' ');
    plotGroup.appendChild(svgEl('polyline', {
      fill: 'none',
      stroke: '#2563eb',
      'stroke-width': 2.5,
      'stroke-linejoin': 'round',
      'stroke-linecap': 'round',
      points: pointsStr
    }));
  }

  for (const p of points) {
    plotGroup.appendChild(svgEl('circle', {
      cx: toX(p.volumeMl).toFixed(1),
      cy: toY(p.ph).toFixed(1),
      r: 4,
      fill: '#1d4ed8'
    }));
  }

  if (halfEqPoint) {
    drawMarkerPoint(
      plotGroup,
      toX(halfEqPoint.volumeMl),
      toY(halfEqPoint.ph),
      '#d97706',
      `반당량점 (${halfEqPoint.volumeMl.toFixed(2)}, ${halfEqPoint.ph.toFixed(2)})`
    );
  }

  if (eqPoint) {
    drawMarkerPoint(
      plotGroup,
      toX(eqPoint.volumeMl),
      toY(eqPoint.ph),
      '#dc2626',
      `중화점 (${eqPoint.volumeMl.toFixed(2)}, ${eqPoint.ph.toFixed(2)})`
    );
  }

  svg.appendChild(plotGroup);

  if (pickMode && onPlotClick) {
    svg.addEventListener('click', (event) => {
      let svgX;
      let svgY;
      const ctm = svg.getScreenCTM();
      if (ctm) {
        const pt = svg.createSVGPoint();
        pt.x = event.clientX;
        pt.y = event.clientY;
        const mapped = pt.matrixTransform(ctm.inverse());
        svgX = mapped.x;
        svgY = mapped.y;
      } else {
        const rect = svg.getBoundingClientRect();
        svgX = ((event.clientX - rect.left) / rect.width) * width;
        svgY = ((event.clientY - rect.top) / rect.height) * height;
      }

      const clampedX = Math.min(Math.max(svgX, pad.left), width - pad.right);
      const clampedY = Math.min(Math.max(svgY, pad.top), height - pad.bottom);

      const volumeMl = Math.round((axes.xMin + ((clampedX - pad.left) / plotW) * xSpan) * 100) / 100;
      const ph = Math.round((axes.yMax - ((clampedY - pad.top) / plotH) * ySpan) * 100) / 100;
      onPlotClick({ volumeMl, ph });
    });
  }

  wrap.appendChild(svg);
  return wrap;
}
