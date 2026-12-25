/**
 * EqLab Interactive SVG Flowchart Renderer
 * Safe escaping + dynamic active-node highlighting synced with step playback.
 */
import { formatNum } from './solvers.js';

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function cssVar(name, fallback = '#888') {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

export function renderFlowchart(container, result, stepIdx) {
  if (!container || !result) return;
  const steps = result.rows || [];
  const step = steps[stepIdx];
  const isFinal = steps.length > 0 && stepIdx === steps.length - 1;
  const activePhase = isFinal ? 'end' : stepIdx === 0 ? 'compute' : 'update';
  const m = result.method;
  let nodes = [];

  if (result.family === 'root') {
    const isBracket = m === 'bisection' || m === 'regula';
    const formula =
      m === 'bisection'
        ? 'xr = (xl + xu) / 2'
        : m === 'regula'
          ? 'xr = (xl·fu − xu·fl) / (fu − fl)'
          : m === 'newton'
            ? 'xᵢ₊₁ = xᵢ − f(xᵢ) / f′(xᵢ)'
            : m === 'fixed-point'
              ? 'xᵢ₊₁ = g(xᵢ)'
              : 'xᵢ₊₁ = xᵢ − f(xᵢ)·Δx / Δf';
    nodes = [
      { type: 'pill', label: isBracket ? 'Input f(x), [xl, xu], tol' : 'Input f(x), x₀, tol', state: 'done' },
      { type: 'box', label: formula, state: activePhase === 'compute' ? 'active' : 'done' },
      { type: 'diamond', label: 'εₐ < tol  or  f(xr) ≈ 0 ?', state: isFinal ? 'active' : '' },
      {
        type: 'box',
        label: isBracket
          ? step?.branch === 'left'
            ? 'f(xl)·f(xr)<0 → xu=xr'
            : 'f(xl)·f(xr)>0 → xl=xr'
          : 'Shift: xᵢ ← xᵢ₊₁ & repeat',
        state: activePhase === 'update' ? 'active' : '',
      },
      { type: 'pill', label: isFinal ? `Root ≈ ${formatNum(step?.xr, 5)}` : 'Output Approx. Root', state: isFinal ? 'active' : '' },
    ];
  } else if (result.family === 'linear') {
    nodes = [
      { type: 'pill', label: 'Input Matrix A, Vector b', state: 'done' },
      {
        type: 'box',
        label: m === 'gaussian' ? 'Eliminate below pivot' : m === 'lu' ? 'Factor A = L · U' : 'xᵢ = (bᵢ − Σ aᵢⱼxⱼ) / aᵢᵢ',
        state: activePhase === 'compute' ? 'active' : 'done',
      },
      {
        type: 'diamond',
        label: m === 'gaussian' ? 'Upper triangular?' : m === 'lu' ? 'Solved Lz = b?' : 'εₐ < tol ?',
        state: isFinal ? 'active' : '',
      },
      {
        type: 'box',
        label: m === 'gaussian' || m === 'lu' ? 'Back-substitution' : 'Update vector x, repeat',
        state: activePhase === 'update' ? 'active' : '',
      },
      { type: 'pill', label: isFinal ? 'Output Solution (x, y)' : 'Solution Vector', state: isFinal ? 'active' : '' },
    ];
  } else if (result.family === 'integral' && result.isInterpolation) {
    nodes = [
      { type: 'pill', label: 'Input (xᵢ, yᵢ) points, x*', state: 'done' },
      {
        type: 'box',
        label: m === 'lagrange' ? 'Build basis Lᵢ(x*)' : 'Compute divided diffs f[xᵢ..]',
        state: activePhase === 'compute' ? 'active' : 'done',
      },
      { type: 'diamond', label: 'All terms summed?', state: isFinal ? 'active' : '' },
      { type: 'box', label: 'Accumulate P(x*) += term', state: activePhase === 'update' ? 'active' : '' },
      { type: 'pill', label: isFinal ? `P(x*) = ${formatNum(result.answer, 5)}` : 'Output Interpolated y', state: isFinal ? 'active' : '' },
    ];
  } else if (result.family === 'integral') {
    nodes = [
      { type: 'pill', label: 'Input f(x), [a, b], n', state: 'done' },
      { type: 'box', label: 'h = (b − a) / n, nodes xᵢ', state: stepIdx === 0 ? 'active' : 'done' },
      {
        type: 'box',
        label:
          m === 'trapezoidal'
            ? 'Weights: 1, 2, 2, …, 1'
            : m === 'simpson13'
              ? 'Weights: 1, 4, 2, 4, …, 1'
              : 'Weights: 1, 3, 3, 2, …, 1',
        state: !isFinal && stepIdx > 0 ? 'active' : '',
      },
      { type: 'box', label: 'Accumulate Σ wᵢ · f(xᵢ)', state: activePhase === 'update' ? 'active' : '' },
      { type: 'pill', label: isFinal ? `Area ≈ ${formatNum(result.answer, 5)}` : 'Multiply scale & Output', state: isFinal ? 'active' : '' },
    ];
  } else {
    nodes = [
      { type: 'pill', label: 'Input y′ = f(t,y), y₀, h', state: 'done' },
      {
        type: 'box',
        label: m === 'euler' ? 'k₁ = f(t, y)' : m === 'heun' ? 'k₁, k₂ predictor-corrector' : 'Compute k₁, k₂, k₃, k₄',
        state: activePhase === 'compute' ? 'active' : 'done',
      },
      { type: 'diamond', label: 't < t_end ?', state: !isFinal && activePhase === 'update' ? 'active' : '' },
      { type: 'box', label: 'y ← y + h·slope, t ← t + h', state: activePhase === 'update' ? 'active' : '' },
      { type: 'pill', label: isFinal ? `y(${result.tEnd}) ≈ ${formatNum(result.answer, 5)}` : 'Output Trajectory', state: isFinal ? 'active' : '' },
    ];
  }

  const w = 360;
  const h = 290;
  const cx = w / 2;
  const ys = [26, 86, 150, 214, 268];
  const muted = cssVar('--muted', '#94a3b8');
  const primary = cssVar('--primary', '#6366f1');
  const card = cssVar('--surface', '#111827');
  const border = cssVar('--border', '#273244');
  const fg = cssVar('--text', '#e5e7eb');

  const out = [
    `<svg viewBox="0 0 ${w} ${h}" class="flowchart-svg" xmlns="http://www.w3.org/2000/svg">`,
    `<defs><marker id="eq-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="${muted}"/></marker></defs>`,
  ];

  for (let i = 0; i < 4; i++) {
    out.push(
      `<line x1="${cx}" y1="${ys[i] + 18}" x2="${cx}" y2="${ys[i + 1] - 20}" stroke="${muted}" stroke-width="1.5" marker-end="url(#eq-arrow)" />`
    );
  }
  out.push(
    `<path d="M ${cx + 128} ${ys[3]} L ${w - 16} ${ys[3]} L ${w - 16} ${ys[1]} L ${cx + 132} ${ys[1]}" fill="none" stroke="${isFinal ? muted : primary}" stroke-width="1.5" stroke-dasharray="4 3" marker-end="url(#eq-arrow)" />`
  );
  out.push(`<text x="${cx + 12}" y="${ys[2] + 34}" font-size="11" fill="${muted}">No</text>`);
  out.push(`<text x="${w - 40}" y="${ys[2] + 3}" font-size="11" fill="${muted}">loop</text>`);

  nodes.forEach((nd, i) => {
    const y = ys[i];
    out.push(`<g class="flow-node ${esc(nd.state || '')}">`);
    if (nd.type === 'pill') {
      out.push(`<rect class="flow-bg" x="${cx - 122}" y="${y - 17}" width="244" height="34" rx="17" fill="${card}" stroke="${border}" stroke-width="1.5" />`);
    } else if (nd.type === 'diamond') {
      out.push(`<polygon class="flow-bg" points="${cx},${y - 23} ${cx + 122},${y} ${cx},${y + 23} ${cx - 122},${y}" fill="${card}" stroke="${border}" stroke-width="1.5" />`);
    } else {
      out.push(`<rect class="flow-bg" x="${cx - 128}" y="${y - 18}" width="256" height="36" rx="8" fill="${card}" stroke="${border}" stroke-width="1.5" />`);
    }
    out.push(
      `<text x="${cx}" y="${y + 4}" text-anchor="middle" font-size="12" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="${fg}">${esc(nd.label)}</text>`
    );
    out.push(`</g>`);
  });

  out.push(`</svg>`);
  container.innerHTML = out.join('');
}
