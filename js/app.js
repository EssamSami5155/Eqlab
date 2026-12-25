/**
 * EqLab Main Application Controller
 * Connects safe math engine, numerical solvers, interactive SVG flowchart,
 * HiDPI Canvas plots, playback controls, theme switcher, and CSV export.
 */
import { compile, compileWithDerivative } from './math-engine.js';
import {
  formatNum,
  solveRoot,
  solveLinear2D,
  solveIntegration,
  solveInterpolation,
  solveODE,
} from './solvers.js';
import { renderFlowchart } from './flowchart.js';
import { drawMainPlot, drawConvergencePlot } from './plotter.js';

const $ = (id) => document.getElementById(id);

const state = {
  family: 'root',
  result: null,
  compareSeries: [],
  plotContext: {},
  stepIdx: 0,
  timer: null,
  lastHeaders: [],
  lastRows: [],
};

const METHOD_ORDERS = {
  bisection: 'Linear O(1)',
  regula: 'Superlinear',
  newton: 'Quadratic O(2)',
  secant: 'Order ≈ 1.618',
  'fixed-point': 'Linear',
  gaussian: 'Direct O(n³)',
  lu: 'Direct O(n³)',
  jacobi: 'Iterative',
  'gauss-seidel': 'Iterative (faster)',
  trapezoidal: 'O(h²)',
  simpson13: 'O(h⁴)',
  simpson38: 'O(h⁴)',
  lagrange: 'Exact deg ≤ n−1',
  'newton-dd': 'Exact deg ≤ n−1',
  euler: 'O(h)',
  heun: 'O(h²)',
  rk4: 'O(h⁴)',
};

const METHOD_COLORS = {
  bisection: '#f59e0b',
  regula: '#06b6d4',
  newton: '#6366f1',
  secant: '#10b981',
  'fixed-point': '#ec4899',
};

function clearErrors() {
  ['root-error', 'linear-error', 'int-error', 'ode-error'].forEach((id) => {
    const el = $(id);
    if (el) {
      el.textContent = '';
      el.classList.add('hidden');
    }
  });
}

function showError(msg) {
  const id =
    state.family === 'linear'
      ? 'linear-error'
      : state.family === 'integral'
        ? 'int-error'
        : state.family === 'ode'
          ? 'ode-error'
          : 'root-error';
  const el = $(id);
  if (el) {
    el.textContent = msg;
    el.classList.remove('hidden');
  }
}

function stopPlay() {
  if (state.timer) {
    clearInterval(state.timer);
    state.timer = null;
  }
  $('btn-play').textContent = '▶ Play Steps';
}

function updateRootLabels() {
  const m = $('root-method').value;
  const lblA = $('lbl-a');
  const lblB = $('lbl-b');
  const inpB = $('root-b');
  const fpRow = $('fp-row');

  fpRow.classList.toggle('hidden', m !== 'fixed-point');

  if (m === 'newton' || m === 'fixed-point') {
    lblA.textContent = 'x₀ (guess)';
    lblB.textContent = '(unused)';
    inpB.disabled = true;
  } else if (m === 'secant') {
    lblA.textContent = 'x₀';
    lblB.textContent = 'x₁';
    inpB.disabled = false;
  } else {
    lblA.textContent = 'a (xₗ)';
    lblB.textContent = 'b (xᵤ)';
    inpB.disabled = false;
  }
}

function updateIntMode() {
  const m = $('int-method').value;
  const isInterp = m === 'lagrange' || m === 'newton-dd';
  $('int-fields').classList.toggle('hidden', isInterp);
  $('interp-fields').classList.toggle('hidden', !isInterp);
}

function parsePoints(text) {
  return text
    .split(';')
    .map((pair) => pair.trim())
    .filter(Boolean)
    .map((pair) => {
      const parts = pair.split(',').map((s) => Number(s.trim()));
      if (parts.length !== 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) {
        throw new Error(`Invalid point "${pair}". Use format "x,y; x,y".`);
      }
      return { x: parts[0], y: parts[1] };
    });
}

function updateKPIs() {
  const r = state.result;
  if (!r) return;
  $('kpi-answer').textContent = Array.isArray(r.answer)
    ? `(${formatNum(r.answer[0], 4)}, ${formatNum(r.answer[1], 4)})`
    : formatNum(r.answer, 6);

  if (r.family === 'root' && r.dfText) {
    $('kpi-answer-sub').textContent = `f′(x) = ${r.dfText}`;
  } else if (r.family === 'integral' && !r.isInterpolation) {
    $('kpi-answer-sub').textContent = `Ref ≈ ${formatNum(r.ref, 6)} (n=${r.n})`;
  } else if (r.family === 'ode') {
    $('kpi-answer-sub').textContent = `Fine RK4 ref ≈ ${formatNum(r.refEnd, 5)}`;
  } else if (r.family === 'linear') {
    $('kpi-answer-sub').textContent = `det(A) = ${formatNum(r.det, 3)} ${r.diagDominant ? '• Diag. dom.' : ''}`;
  } else {
    $('kpi-answer-sub').textContent = r.method;
  }

  $('kpi-error').textContent = r.error !== null && r.error !== undefined ? `${formatNum(r.error, 4)}%` : '—';
  $('kpi-error-sub').textContent =
    r.family === 'root' ? `Target < ${$('root-tol').value}%` : 'Relative vs. reference';
  $('kpi-iters').textContent = String(r.rows.length);
  $('kpi-order').textContent = METHOD_ORDERS[r.method] || '—';

  const statusEl = $('kpi-status');
  statusEl.textContent = r.status;
  statusEl.classList.toggle('warn', !r.converged);
  $('kpi-method-name').textContent = r.method.toUpperCase();
}

function renderTable() {
  const r = state.result;
  const thead = $('iter-thead');
  const tbody = $('iter-tbody');
  let headers = [];
  let mapRow = () => [];

  if (r.family === 'root') {
    if (r.method === 'bisection' || r.method === 'regula') {
      headers = ['Iter', 'xₗ', 'xᵤ', 'xᵣ', 'f(xᵣ)', 'εₐ (%)'];
      mapRow = (d) => [d.iter, formatNum(d.xl, 5), formatNum(d.xu, 5), formatNum(d.xr, 6), formatNum(d.fr, 5), d.ea === null ? '—' : formatNum(d.ea, 4)];
    } else if (r.method === 'newton') {
      headers = ['Iter', 'xᵢ', 'f(xᵢ)', 'f′(xᵢ)', 'xᵢ₊₁', 'εₐ (%)'];
      mapRow = (d) => [d.iter, formatNum(d.x, 5), formatNum(d.fx, 5), formatNum(d.dfx, 5), formatNum(d.xr, 6), d.ea === null ? '—' : formatNum(d.ea, 4)];
    } else if (r.method === 'fixed-point') {
      headers = ['Iter', 'xᵢ', 'g(xᵢ)', 'f(xᵢ₊₁)', 'εₐ (%)'];
      mapRow = (d) => [d.iter, formatNum(d.x, 5), formatNum(d.gx, 6), formatNum(d.fr, 5), d.ea === null ? '—' : formatNum(d.ea, 4)];
    } else {
      headers = ['Iter', 'x₀', 'x₁', 'x₂', 'f(x₂)', 'εₐ (%)'];
      mapRow = (d) => [d.iter, formatNum(d.x0, 5), formatNum(d.x1, 5), formatNum(d.xr, 6), formatNum(d.fr, 5), d.ea === null ? '—' : formatNum(d.ea, 4)];
    }
  } else if (r.family === 'linear') {
    if (r.method === 'gaussian' || r.method === 'lu') {
      headers = ['Step', 'Stage', 'Operation', 'Detail'];
      mapRow = (d) => [d.iter, d.stage, d.op, d.detail];
    } else {
      headers = ['Iter', 'x', 'y', 'εₐ (%)', 'True Error'];
      mapRow = (d) => [d.iter, formatNum(d.x, 5), formatNum(d.y, 5), formatNum(d.ea, 4), formatNum(d.errTrue, 5)];
    }
  } else if (r.family === 'integral' && r.isInterpolation) {
    headers = r.method === 'lagrange'
      ? ['i', 'xᵢ', 'yᵢ', 'Lᵢ(x*)', 'Term', 'Cumulative']
      : ['Order', 'Div. Diff.', 'Product', 'Term', 'Cumulative'];
    mapRow = r.method === 'lagrange'
      ? (d) => [d.i, formatNum(d.x, 3), formatNum(d.y, 4), formatNum(d.basis, 5), formatNum(d.term, 5), formatNum(d.cum, 5)]
      : (d) => [d.order, formatNum(d.coeff, 5), formatNum(d.prod, 5), formatNum(d.term, 5), formatNum(d.cum, 5)];
  } else if (r.family === 'integral') {
    headers = ['Node i', 'xᵢ', 'f(xᵢ)', 'Weight', 'Contribution', 'Cumulative'];
    mapRow = (d) => [d.i, formatNum(d.x, 4), formatNum(d.fx, 5), d.w, formatNum(d.contrib, 5), formatNum(d.cum, 5)];
  } else {
    headers = ['Step', 't', 'y', 'k₁', 'Slope'];
    mapRow = (d) => [d.iter, formatNum(d.t, 3), formatNum(d.y, 6), formatNum(d.k1, 5), formatNum(d.slope, 5)];
  }

  state.lastHeaders = headers;
  state.lastRows = r.rows.map(mapRow);

  thead.innerHTML = '';
  const htr = document.createElement('tr');
  headers.forEach((h) => {
    const th = document.createElement('th');
    th.textContent = h;
    htr.appendChild(th);
  });
  thead.appendChild(htr);

  tbody.innerHTML = '';
  state.lastRows.forEach((vals, idx) => {
    const tr = document.createElement('tr');
    tr.dataset.idx = String(idx);
    vals.forEach((v) => {
      const td = document.createElement('td');
      td.textContent = String(v);
      tr.appendChild(td);
    });
    tr.addEventListener('click', () => {
      stopPlay();
      state.stepIdx = idx;
      updateStepView();
    });
    tbody.appendChild(tr);
  });
}

function updateStepDetail(step) {
  const box = $('step-detail');
  box.innerHTML = '';
  const r = state.result;
  if (!r || !step) return;

  const lines = [];
  if (r.family === 'root') {
    if (r.method === 'bisection') {
      lines.push(`Interval: [xₗ, xᵤ] = [${formatNum(step.xl, 5)}, ${formatNum(step.xu, 5)}]`);
      lines.push(`Midpoint: xᵣ = (${formatNum(step.xl, 5)} + ${formatNum(step.xu, 5)}) / 2 = ${formatNum(step.xr, 6)}`);
      lines.push(`Sign check: f(xₗ)·f(xᵣ) → ${step.branch === 'left' ? 'keep left [xₗ, xᵣ]' : step.branch === 'right' ? 'keep right [xᵣ, xᵤ]' : 'exact root'}`);
      lines.push(`Relative error: εₐ = ${step.ea === null ? '— (first iteration)' : formatNum(step.ea, 5) + '%'}`);
    } else if (r.method === 'regula') {
      lines.push(`Bracket: [${formatNum(step.xl, 5)}, ${formatNum(step.xu, 5)}], f(xₗ) = ${formatNum(step.fl, 4)}, f(xᵤ) = ${formatNum(step.fu, 4)}`);
      lines.push(`False position root: xᵣ = ${formatNum(step.xr, 6)}, f(xᵣ) = ${formatNum(step.fr, 5)}`);
      lines.push(`Next bracket: ${step.branch === 'left' ? 'set xᵤ = xᵣ' : 'set xₗ = xᵣ'}`);
    } else if (r.method === 'newton') {
      lines.push(`Current xᵢ = ${formatNum(step.x, 6)}, f(xᵢ) = ${formatNum(step.fx, 5)}, f′(xᵢ) = ${formatNum(step.dfx, 5)}`);
      lines.push(`Update: xᵢ₊₁ = ${formatNum(step.x, 5)} − (${formatNum(step.fx, 5)} / ${formatNum(step.dfx, 5)}) = ${formatNum(step.xr, 6)}`);
      lines.push(`Relative error: εₐ = ${formatNum(step.ea, 5)}%`);
    } else if (r.method === 'fixed-point') {
      lines.push(`xᵢ = ${formatNum(step.x, 6)} → xᵢ₊₁ = g(xᵢ) = ${formatNum(step.gx, 6)}`);
      lines.push(`Check f(xᵢ₊₁) = ${formatNum(step.fr, 5)},  εₐ = ${formatNum(step.ea, 5)}%`);
    } else {
      lines.push(`Secant points: x₀ = ${formatNum(step.x0, 5)}, x₁ = ${formatNum(step.x1, 5)}`);
      lines.push(`Next iterate: x₂ = ${formatNum(step.xr, 6)}, f(x₂) = ${formatNum(step.fr, 5)}`);
      lines.push(`Relative error: εₐ = ${formatNum(step.ea, 5)}%`);
    }
  } else if (r.family === 'linear') {
    if (step.stage) {
      lines.push(`Stage: ${step.stage}`);
      lines.push(`Operation: ${step.op}`);
      lines.push(`Result: ${step.detail}`);
    } else {
      lines.push(`Iteration ${step.iter}: x = ${formatNum(step.x, 6)}, y = ${formatNum(step.y, 6)}`);
      lines.push(`Relative error: εₐ = ${formatNum(step.ea, 5)}%  |  True distance error = ${formatNum(step.errTrue, 6)}`);
    }
  } else if (r.family === 'integral' && r.isInterpolation) {
    lines.push(
      r.method === 'lagrange'
        ? `Basis L_${step.i}(${r.xEval}) = ${formatNum(step.basis, 5)}  |  y_${step.i}·L_${step.i} = ${formatNum(step.term, 5)}`
        : `Order ${step.order} coeff = ${formatNum(step.coeff, 5)}  |  product = ${formatNum(step.prod, 5)}`
    );
    lines.push(`Cumulative P(${r.xEval}) = ${formatNum(step.cum, 6)}`);
  } else if (r.family === 'integral') {
    lines.push(`Node i = ${step.i}, xᵢ = ${formatNum(step.x, 5)}, f(xᵢ) = ${formatNum(step.fx, 5)}, weight = ${step.w}`);
    lines.push(`Term = ${formatNum(step.contrib, 6)}  |  Cumulative area = ${formatNum(step.cum, 6)}`);
  } else {
    lines.push(`t = ${formatNum(step.t, 4)}, y = ${formatNum(step.y, 6)}`);
    const ks = [`k₁=${formatNum(step.k1, 5)}`];
    if (step.k2 !== null) ks.push(`k₂=${formatNum(step.k2, 5)}`);
    if (step.k3 !== null) ks.push(`k₃=${formatNum(step.k3, 5)}`);
    if (step.k4 !== null) ks.push(`k₄=${formatNum(step.k4, 5)}`);
    lines.push(`${ks.join(',  ')}  |  slope = ${formatNum(step.slope, 5)}`);
  }

  lines.forEach((line) => {
    const div = document.createElement('div');
    div.textContent = line;
    box.appendChild(div);
  });
}

function updatePlotHeaders(step) {
  const r = state.result;
  if (!r || !step) return;
  if (r.family === 'root') {
    $('main-plot-title').textContent = 'Live Function & Root-Finding Step';
    $('main-plot-badge').textContent = `f(xᵣ) = ${formatNum(step.fr, 5)}`;
  } else if (r.family === 'linear') {
    $('main-plot-title').textContent = '2D System Intersection (Ax = b)';
    $('main-plot-badge').textContent = `Exact (${formatNum(r.exact[0], 3)}, ${formatNum(r.exact[1], 3)})`;
  } else if (r.family === 'integral' && r.isInterpolation) {
    $('main-plot-title').textContent = 'Interpolating Polynomial Curve';
    $('main-plot-badge').textContent = `P(${r.xEval}) = ${formatNum(r.answer, 5)}`;
  } else if (r.family === 'integral') {
    $('main-plot-title').textContent = 'Shaded Quadrature Panels';
    $('main-plot-badge').textContent = `Cumulative ≈ ${formatNum(step.cum, 5)}`;
  } else {
    $('main-plot-title').textContent = 'ODE Trajectory: RK4 (blue) vs Heun vs Euler';
    $('main-plot-badge').textContent = `y(${formatNum(step.t, 2)}) = ${formatNum(step.y, 5)}`;
  }
}

function buildConvergenceSeries() {
  const r = state.result;
  if (!r) return [];
  if (r.family === 'root' && $('compare-toggle').checked) {
    return state.compareSeries.map((s) => ({
      label: s.method,
      color: METHOD_COLORS[s.method] || '#6366f1',
      pts: s.rows.filter((x) => x.ea !== null && x.ea > 0).map((x) => ({ x: x.iter, y: Math.log10(x.ea) })),
    }));
  }
  return [
    {
      label: r.method,
      color: METHOD_COLORS[r.method] || '#6366f1',
      pts: r.rows.filter((x) => x.ea !== null && x.ea > 0).map((x) => ({ x: x.iter, y: Math.log10(x.ea) })),
    },
  ];
}

function updateStepView() {
  const r = state.result;
  if (!r) return;
  const step = r.rows[state.stepIdx];
  const total = r.rows.length;

  $('step-num').textContent = total ? String(state.stepIdx + 1) : '0';
  $('step-total').textContent = String(total);
  $('step-badge').textContent = `Step ${state.stepIdx + 1}`;

  const slider = $('step-slider');
  slider.max = String(Math.max(0, total - 1));
  slider.value = String(state.stepIdx);

  updateStepDetail(step);
  updatePlotHeaders(step);
  renderFlowchart($('flowchart-wrap'), r, state.stepIdx);
  drawMainPlot($('main-canvas'), r, state.stepIdx, state.plotContext);
  drawConvergencePlot($('conv-canvas'), $('conv-plot-legend'), buildConvergenceSeries());

  document.querySelectorAll('#iter-tbody tr').forEach((tr, i) => {
    tr.classList.toggle('active-row', i === state.stepIdx);
  });
}

function runCurrent() {
  stopPlay();
  clearErrors();

  try {
    if (state.family === 'root') {
      updateRootLabels();
      const expr = $('root-expr').value;
      const method = $('root-method').value;
      const a = Number($('root-a').value);
      const b = Number($('root-b').value);
      const tol = Number($('root-tol').value) || 0.01;
      const compiled = compileWithDerivative(expr, 'x');
      let gCompiled = null;
      if (method === 'fixed-point' && $('root-g').value.trim()) {
        gCompiled = compile($('root-g').value, ['x']);
      }
      state.result = solveRoot(method, compiled, a, b, tol, 50, gCompiled);
      state.plotContext = { f: compiled.f, a, b };
      state.compareSeries = [];
      ['bisection', 'regula', 'newton', 'secant'].forEach((m) => {
        try {
          state.compareSeries.push(solveRoot(m, compiled, a, b, tol, 50));
        } catch {
          // Skip incompatible method gracefully on comparison chart
        }
      });
    } else if (state.family === 'linear') {
      const A = [
        [Number($('a11').value), Number($('a12').value)],
        [Number($('a21').value), Number($('a22').value)],
      ];
      const b = [Number($('b1').value), Number($('b2').value)];
      state.result = solveLinear2D($('lin-method').value, A, b, Number($('lin-max').value));
      state.plotContext = {};
    } else if (state.family === 'integral') {
      updateIntMode();
      const method = $('int-method').value;
      if (method === 'lagrange' || method === 'newton-dd') {
        const pts = parsePoints($('interp-pts').value);
        state.result = solveInterpolation(method, pts, Number($('interp-x').value));
        state.plotContext = {};
      } else {
        const compiled = compile($('int-expr').value, ['x']);
        state.result = solveIntegration(
          method,
          { f: (x) => compiled.fn(x) },
          Number($('int-a').value),
          Number($('int-b').value),
          Number($('int-n').value)
        );
        state.plotContext = { f: (x) => compiled.fn(x) };
      }
    } else {
      const compiled = compile($('ode-expr').value, ['t', 'y']);
      state.result = solveODE(
        $('ode-method').value,
        { f: (t, y) => compiled.fn(t, y) },
        Number($('ode-y0').value),
        Number($('ode-tend').value),
        Number($('ode-h').value)
      );
      state.plotContext = {};
    }

    state.stepIdx = 0;
    updateKPIs();
    renderTable();
    updateStepView();
  } catch (err) {
    showError(err instanceof Error ? err.message : String(err));
  }
}

function exportCSV() {
  if (!state.lastHeaders.length || !state.lastRows.length) return;
  const csvEscape = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const lines = [
    state.lastHeaders.map(csvEscape).join(','),
    ...state.lastRows.map((row) => row.map(csvEscape).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `eqlab-${state.family}-${state.result?.method || 'results'}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function setFamily(fam) {
  state.family = fam;
  document.querySelectorAll('.family-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.family === fam);
  });
  ['root', 'linear', 'integral', 'ode'].forEach((k) => {
    $(`controls-${k}`).classList.toggle('hidden', k !== fam);
  });
  runCurrent();
}

// Event listeners
document.querySelectorAll('.family-tab').forEach((b) =>
  b.addEventListener('click', () => setFamily(b.dataset.family))
);
document.querySelectorAll('.preset-btn').forEach((b) =>
  b.addEventListener('click', () => {
    const [expr, a, bVal] = b.dataset.preset.split('|');
    $('root-expr').value = expr;
    $('root-a').value = a;
    $('root-b').value = bVal;
    runCurrent();
  })
);
$('solve-root-btn').addEventListener('click', runCurrent);
$('solve-lin-btn').addEventListener('click', runCurrent);
$('solve-int-btn').addEventListener('click', runCurrent);
$('solve-ode-btn').addEventListener('click', runCurrent);
$('root-method').addEventListener('change', runCurrent);
$('int-method').addEventListener('change', runCurrent);
$('lin-method').addEventListener('change', runCurrent);
$('ode-method').addEventListener('change', runCurrent);
$('compare-toggle').addEventListener('change', () =>
  drawConvergencePlot($('conv-canvas'), $('conv-plot-legend'), buildConvergenceSeries())
);
$('ode-h').addEventListener('input', (e) => {
  $('ode-h-val').textContent = e.target.value;
  runCurrent();
});

$('btn-play').addEventListener('click', () => {
  if (!state.result) return;
  if (state.timer) {
    stopPlay();
    return;
  }
  if (state.stepIdx >= state.result.rows.length - 1) state.stepIdx = 0;
  $('btn-play').textContent = '⏸ Pause';
  state.timer = setInterval(() => {
    if (state.stepIdx < state.result.rows.length - 1) {
      state.stepIdx++;
      updateStepView();
    } else {
      stopPlay();
    }
  }, 850);
});
$('btn-prev').addEventListener('click', () => {
  stopPlay();
  state.stepIdx = Math.max(0, state.stepIdx - 1);
  updateStepView();
});
$('btn-next').addEventListener('click', () => {
  if (!state.result) return;
  stopPlay();
  state.stepIdx = Math.min(state.result.rows.length - 1, state.stepIdx + 1);
  updateStepView();
});
$('step-slider').addEventListener('input', (e) => {
  stopPlay();
  state.stepIdx = Number(e.target.value);
  updateStepView();
});
$('btn-export').addEventListener('click', exportCSV);

function toggleTheme() {
  const html = document.documentElement;
  const next = html.dataset.theme === 'dark' ? 'light' : 'dark';
  html.dataset.theme = next;
  const icon = next === 'dark' ? '☀' : '☾';
  const mobileBtn = $('theme-toggle');
  const desktopBtn = $('theme-toggle-desktop');
  if (mobileBtn) mobileBtn.textContent = icon;
  if (desktopBtn) desktopBtn.textContent = icon;
  const metaTheme = $('meta-theme-color');
  if (metaTheme) metaTheme.setAttribute('content', next === 'dark' ? '#0b1120' : '#f4f6fb');
  if (state.result) updateStepView();
}

$('theme-toggle')?.addEventListener('click', toggleTheme);
$('theme-toggle-desktop')?.addEventListener('click', toggleTheme);

let resizeRaf = null;
function redrawPlots() {
  if (!state.result) return;
  if (resizeRaf) cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(() => {
    drawMainPlot($('main-canvas'), state.result, state.stepIdx, state.plotContext);
    drawConvergencePlot($('conv-canvas'), $('conv-plot-legend'), buildConvergenceSeries());
  });
}

window.addEventListener('resize', redrawPlots);
if (typeof ResizeObserver !== 'undefined') {
  const ro = new ResizeObserver(redrawPlots);
  const mainC = $('main-canvas');
  const convC = $('conv-canvas');
  if (mainC) ro.observe(mainC);
  if (convC) ro.observe(convC);
}

// Boot
setFamily('root');
