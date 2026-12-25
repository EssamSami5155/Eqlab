/**
 * EqLab HiDPI Canvas Plotter
 * Zero-dependency scientific plotting for root-finding, linear systems,
 * integration panels, polynomial interpolation, ODE trajectories, and error decay.
 */
import { formatNum } from './solvers.js';

function cssVar(name, fallback = '#888') {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

function prepCanvas(canvas) {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(260, rect.width);
  const h = rect.height || 240;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = cssVar('--bg', '#0b1120');
  ctx.fillRect(0, 0, w, h);
  return { ctx, w, h };
}

function drawAxes(ctx, w, h, pad, xMin, xMax, yMin, yMax) {
  const tx = (x) => pad.l + ((x - xMin) / (xMax - xMin || 1)) * (w - pad.l - pad.r);
  const ty = (y) => h - pad.b - ((y - yMin) / (yMax - yMin || 1)) * (h - pad.t - pad.b);
  const nx = w < 340 ? 3 : w < 500 ? 4 : 5;
  const ny = h < 190 ? 3 : 4;

  ctx.strokeStyle = cssVar('--border', '#1f2937');
  ctx.lineWidth = 1;
  ctx.font = w < 360 ? '11px ui-monospace, SFMono-Regular, Menlo, monospace' : '12px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = cssVar('--muted', '#94a3b8');

  for (let i = 0; i <= nx; i++) {
    const xv = xMin + (i / nx) * (xMax - xMin);
    const px = tx(xv);
    ctx.beginPath();
    ctx.moveTo(px, pad.t);
    ctx.lineTo(px, h - pad.b);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillText(formatNum(xv, 2), px, h - pad.b + 16);
  }
  for (let i = 0; i <= ny; i++) {
    const yv = yMin + (i / ny) * (yMax - yMin);
    const py = ty(yv);
    ctx.beginPath();
    ctx.moveTo(pad.l, py);
    ctx.lineTo(w - pad.r, py);
    ctx.stroke();
    ctx.textAlign = 'right';
    ctx.fillText(formatNum(yv, 2), pad.l - 6, py + 4);
  }

  ctx.strokeStyle = cssVar('--muted', '#94a3b8');
  ctx.lineWidth = 1.25;
  if (yMin <= 0 && yMax >= 0) {
    const y0 = ty(0);
    ctx.beginPath();
    ctx.moveTo(pad.l, y0);
    ctx.lineTo(w - pad.r, y0);
    ctx.stroke();
  }
  if (xMin <= 0 && xMax >= 0) {
    const x0 = tx(0);
    ctx.beginPath();
    ctx.moveTo(x0, pad.t);
    ctx.lineTo(x0, h - pad.b);
    ctx.stroke();
  }
  return { tx, ty };
}

export function drawMainPlot(canvas, result, stepIdx, context = {}) {
  if (!canvas || !result) return;
  const { ctx, w, h } = prepCanvas(canvas);
  const pad = { l: w < 360 ? 44 : 52, r: 14, t: 18, b: 28 };
  const step = result.rows[stepIdx];
  if (!step) return;

  const primary = cssVar('--primary', '#6366f1');
  const success = cssVar('--success', '#10b981');
  const warning = cssVar('--warning', '#f59e0b');
  const accent = cssVar('--accent', '#06b6d4');
  const danger = cssVar('--danger', '#ef4444');
  const fg = cssVar('--text', '#e5e7eb');

  if (result.family === 'root') {
    const f = context.f;
    const span = Math.max(1.2, Math.abs(context.b - context.a) * 1.45);
    const mid = (context.a + context.b) / 2;
    const xMin = mid - span;
    const xMax = mid + span;
    const samples = [];
    let yMin = Infinity;
    let yMax = -Infinity;
    for (let i = 0; i <= 160; i++) {
      const xv = xMin + (i / 160) * (xMax - xMin);
      const yv = f(xv);
      if (Number.isFinite(yv) && Math.abs(yv) < 1e6) {
        samples.push({ x: xv, y: yv });
        yMin = Math.min(yMin, yv);
        yMax = Math.max(yMax, yv);
      }
    }
    if (!samples.length) return;
    const yPad = (yMax - yMin || 2) * 0.14;
    const { tx, ty } = drawAxes(ctx, w, h, pad, xMin, xMax, yMin - yPad, yMax + yPad);

    if (step.xl !== undefined && step.xu !== undefined) {
      ctx.fillStyle = 'rgba(99, 102, 241, 0.13)';
      ctx.fillRect(tx(step.xl), pad.t, tx(step.xu) - tx(step.xl), h - pad.t - pad.b);
    }

    ctx.strokeStyle = primary;
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    samples.forEach((p, idx) => (idx === 0 ? ctx.moveTo(tx(p.x), ty(p.y)) : ctx.lineTo(tx(p.x), ty(p.y))));
    ctx.stroke();

    if (result.method === 'newton') {
      ctx.strokeStyle = warning;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(tx(step.x), ty(step.fx));
      ctx.lineTo(tx(step.xr), ty(0));
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (result.method === 'secant') {
      ctx.strokeStyle = warning;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(tx(step.x0), ty(step.f0));
      ctx.lineTo(tx(step.xr), ty(0));
      ctx.stroke();
    } else if (result.method === 'regula') {
      ctx.strokeStyle = warning;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(tx(step.xl), ty(step.fl));
      ctx.lineTo(tx(step.xu), ty(step.fu));
      ctx.stroke();
    }

    const px = tx(step.xr);
    const py = ty(0);
    ctx.fillStyle = success;
    ctx.beginPath();
    ctx.arc(px, py, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    const clampedX = Math.max(pad.l + 44, Math.min(w - pad.r - 44, px));
    ctx.fillText(`xᵣ=${formatNum(step.xr, 4)}`, clampedX, Math.max(pad.t + 14, py - 11));
  } else if (result.family === 'linear') {
    const [[a11, a12], [a21, a22]] = result.A;
    const [b1, b2] = result.b;
    const [ex, ey] = result.exact;
    const span = 4;
    const xMin = ex - span;
    const xMax = ex + span;
    const yMin = ey - span;
    const yMax = ey + span;
    const { tx, ty } = drawAxes(ctx, w, h, pad, xMin, xMax, yMin, yMax);

    const drawLine = (a, b, c, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      if (Math.abs(b) > 1e-6) {
        ctx.moveTo(tx(xMin), ty((c - a * xMin) / b));
        ctx.lineTo(tx(xMax), ty((c - a * xMax) / b));
      } else {
        ctx.moveTo(tx(c / a), ty(yMin));
        ctx.lineTo(tx(c / a), ty(yMax));
      }
      ctx.stroke();
    };
    drawLine(a11, a12, b1, primary);
    drawLine(a21, a22, b2, warning);

    ctx.fillStyle = success;
    ctx.beginPath();
    ctx.arc(tx(ex), ty(ey), 6, 0, Math.PI * 2);
    ctx.fill();
    if (step.x !== null) {
      ctx.fillStyle = danger;
      ctx.beginPath();
      ctx.arc(tx(step.x), ty(step.y), 5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (result.family === 'integral' && result.isInterpolation) {
    const pts = result.points;
    const xs = [...pts.map((p) => p.x), result.xEval];
    const xMin = Math.min(...xs) - 0.5;
    const xMax = Math.max(...xs) + 0.5;
    const samples = [];
    let yMin = Infinity;
    let yMax = -Infinity;
    for (let i = 0; i <= 140; i++) {
      const xv = xMin + (i / 140) * (xMax - xMin);
      const yv = result.evalPoly(xv);
      if (Number.isFinite(yv)) {
        samples.push({ x: xv, y: yv });
        yMin = Math.min(yMin, yv);
        yMax = Math.max(yMax, yv);
      }
    }
    const yp = (yMax - yMin || 2) * 0.15;
    const { tx, ty } = drawAxes(ctx, w, h, pad, xMin, xMax, yMin - yp, yMax + yp);

    ctx.strokeStyle = primary;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    samples.forEach((p, idx) => (idx === 0 ? ctx.moveTo(tx(p.x), ty(p.y)) : ctx.lineTo(tx(p.x), ty(p.y))));
    ctx.stroke();

    pts.forEach((p) => {
      ctx.fillStyle = warning;
      ctx.beginPath();
      ctx.arc(tx(p.x), ty(p.y), 5, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.fillStyle = success;
    ctx.beginPath();
    ctx.arc(tx(result.xEval), ty(result.answer), 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    const interpX = Math.max(pad.l + 54, Math.min(w - pad.r - 54, tx(result.xEval)));
    ctx.fillText(`P(${formatNum(result.xEval, 2)})=${formatNum(result.answer, 3)}`, interpX, Math.max(pad.t + 14, ty(result.answer) - 10));
  } else if (result.family === 'integral') {
    const f = context.f;
    const { a, b, pts } = result;
    const curve = [];
    let yMin = 0;
    let yMax = 0;
    for (let i = 0; i <= 140; i++) {
      const xv = a + (i / 140) * (b - a);
      const yv = f(xv);
      curve.push({ x: xv, y: yv });
      yMin = Math.min(yMin, yv);
      yMax = Math.max(yMax, yv);
    }
    const yp = (yMax - yMin || 1) * 0.15;
    const { tx, ty } = drawAxes(ctx, w, h, pad, a, b, yMin - yp * 0.3, yMax + yp);

    for (let i = 0; i < Math.min(stepIdx, pts.length - 1); i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      ctx.fillStyle = 'rgba(99, 102, 241, 0.24)';
      ctx.strokeStyle = primary;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tx(p0.x), ty(0));
      ctx.lineTo(tx(p0.x), ty(p0.y));
      ctx.lineTo(tx(p1.x), ty(p1.y));
      ctx.lineTo(tx(p1.x), ty(0));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.strokeStyle = fg;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    curve.forEach((p, idx) => (idx === 0 ? ctx.moveTo(tx(p.x), ty(p.y)) : ctx.lineTo(tx(p.x), ty(p.y))));
    ctx.stroke();
  } else {
    const { euler, heun, rk4 } = result.series;
    const all = [...euler, ...heun, ...rk4];
    const yMin = Math.min(...all.map((p) => p.y)) - 0.3;
    const yMax = Math.max(...all.map((p) => p.y)) + 0.3;
    const { tx, ty } = drawAxes(ctx, w, h, pad, 0, result.tEnd, yMin, yMax);
    const drawSeries = (arr, color, lw) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.beginPath();
      arr.forEach((p, i) => (i === 0 ? ctx.moveTo(tx(p.t), ty(p.y)) : ctx.lineTo(tx(p.t), ty(p.y))));
      ctx.stroke();
    };
    drawSeries(euler, warning, 1.8);
    drawSeries(heun, accent, 1.8);
    drawSeries(rk4, primary, 2.5);

    ctx.fillStyle = success;
    ctx.beginPath();
    ctx.arc(tx(step.t), ty(step.y), 6, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawConvergencePlot(canvas, legendEl, seriesList) {
  if (!canvas) return;
  const { ctx, w, h } = prepCanvas(canvas);
  const pad = { l: w < 360 ? 44 : 52, r: 14, t: 14, b: 26 };

  const valid = seriesList.filter((s) => s.pts.length > 0);
  if (!valid.length) {
    if (legendEl) legendEl.textContent = 'Iterative methods only';
    ctx.fillStyle = cssVar('--muted', '#94a3b8');
    ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('Error decay appears for iterative methods', w / 2, h / 2);
    return;
  }

  if (legendEl) {
    legendEl.innerHTML = valid
      .map(
        (s) =>
          `<span class="legend-chip"><span class="legend-dot" style="background:${s.color}"></span>${s.label}</span>`
      )
      .join('');
  }

  const xMax = Math.max(2, ...valid.flatMap((s) => s.pts.map((p) => p.x)));
  const yVals = valid.flatMap((s) => s.pts.map((p) => p.y));
  const yMin = Math.floor(Math.min(...yVals) - 0.5);
  const yMax = Math.ceil(Math.max(...yVals) + 0.5);
  const { tx, ty } = drawAxes(ctx, w, h, pad, 1, xMax, yMin, yMax);

  valid.forEach((s) => {
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    s.pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(tx(p.x), ty(p.y)) : ctx.lineTo(tx(p.x), ty(p.y))));
    ctx.stroke();
  });
}
