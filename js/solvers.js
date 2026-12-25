/**
 * EqLab Numerical Methods Solvers
 * Pure algorithmic implementations returning full step-by-step history,
 * error metrics, convergence flags, and branch diagnostics.
 */

export function formatNum(v, d = 6) {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  if (Math.abs(v) !== 0 && (Math.abs(v) < 1e-4 || Math.abs(v) >= 1e6)) {
    return v.toExponential(3);
  }
  return Number(v.toFixed(d)).toString();
}

/* ==================== 1. ROOT-FINDING METHODS ==================== */

export function solveRoot(method, compiled, a, b, tolPct = 0.01, maxIter = 50, gCompiled = null) {
  const f = compiled.f;
  const df = compiled.df;
  const rows = [];
  let status = 'Max iterations reached';
  let converged = false;

  if (!Number.isFinite(a) || !Number.isFinite(tolPct) || tolPct <= 0) {
    throw new Error('Please provide valid numeric parameters and a positive tolerance.');
  }

  if (method === 'bisection' || method === 'regula') {
    if (!Number.isFinite(b) || a === b) {
      throw new Error('Provide two distinct bracket endpoints [a, b].');
    }
    let xl = Math.min(a, b);
    let xu = Math.max(a, b);
    let fl = f(xl);
    let fu = f(xu);
    if (!Number.isFinite(fl) || !Number.isFinite(fu)) {
      throw new Error('Function evaluates to a non-finite value at bracket endpoints.');
    }
    if (fl * fu > 0) {
      throw new Error(
        `Invalid bracket: f(${formatNum(xl, 3)}) = ${formatNum(fl, 4)} and f(${formatNum(xu, 3)}) = ${formatNum(fu, 4)} must have opposite signs.`
      );
    }
    let prev = null;
    for (let i = 1; i <= maxIter; i++) {
      let xr;
      if (method === 'bisection') {
        xr = (xl + xu) / 2;
      } else {
        if (Math.abs(fl - fu) < 1e-14) throw new Error('Division by zero in False Position.');
        xr = xu - (fu * (xl - xu)) / (fl - fu);
      }
      const fr = f(xr);
      if (!Number.isFinite(fr)) throw new Error(`Non-finite f(x) at x = ${formatNum(xr, 4)}.`);
      const ea = prev !== null && xr !== 0 ? Math.abs((xr - prev) / xr) * 100 : null;
      const prod = fl * fr;
      const branch = prod < 0 ? 'left' : prod > 0 ? 'right' : 'exact';
      rows.push({ iter: i, xl, xu, xr, fl, fu, fr, ea, branch });
      if (Math.abs(fr) < 1e-12 || (ea !== null && ea < tolPct)) {
        status = 'Converged';
        converged = true;
        break;
      }
      if (prod < 0) {
        xu = xr;
        fu = fr;
      } else {
        xl = xr;
        fl = fr;
      }
      prev = xr;
    }
  } else if (method === 'newton') {
    let x = a;
    for (let i = 1; i <= maxIter; i++) {
      const fx = f(x);
      const dfx = df(x);
      if (!Number.isFinite(fx) || !Number.isFinite(dfx)) {
        throw new Error(`Non-finite value encountered at x = ${formatNum(x, 4)}.`);
      }
      if (Math.abs(dfx) < 1e-12) {
        throw new Error(`Derivative f'(x) ≈ 0 at x = ${formatNum(x, 4)}. Try a different initial guess.`);
      }
      const xNext = x - fx / dfx;
      if (!Number.isFinite(xNext)) throw new Error('Method diverged (non-finite iterate).');
      const ea = xNext !== 0 ? Math.abs((xNext - x) / xNext) * 100 : Math.abs(xNext - x) * 100;
      const fr = f(xNext);
      rows.push({ iter: i, x, fx, dfx, xr: xNext, fr, ea, branch: ea < tolPct ? 'done' : 'loop' });
      if (Math.abs(fr) < 1e-12 || ea < tolPct) {
        status = 'Converged';
        converged = true;
        break;
      }
      x = xNext;
    }
  } else if (method === 'secant') {
    if (!Number.isFinite(b) || a === b) {
      throw new Error('Provide two distinct initial guesses x₀ and x₁.');
    }
    let x0 = a;
    let x1 = b;
    for (let i = 1; i <= maxIter; i++) {
      const f0 = f(x0);
      const f1 = f(x1);
      if (!Number.isFinite(f0) || !Number.isFinite(f1)) {
        throw new Error('Function evaluated to a non-finite value.');
      }
      if (Math.abs(f1 - f0) < 1e-14) {
        throw new Error('Division by zero in Secant slope (f(x₁) ≈ f(x₀)).');
      }
      const x2 = x1 - (f1 * (x0 - x1)) / (f0 - f1);
      if (!Number.isFinite(x2)) throw new Error('Method diverged (non-finite iterate).');
      const ea = x2 !== 0 ? Math.abs((x2 - x1) / x2) * 100 : Math.abs(x2 - x1) * 100;
      const fr = f(x2);
      rows.push({ iter: i, x0, x1, f0, f1, xr: x2, fr, ea, branch: ea < tolPct ? 'done' : 'loop' });
      if (Math.abs(fr) < 1e-12 || ea < tolPct) {
        status = 'Converged';
        converged = true;
        break;
      }
      x0 = x1;
      x1 = x2;
    }
  } else if (method === 'fixed-point') {
    const g = gCompiled ? (gCompiled.f || gCompiled.fn) : (x) => x - 0.1 * f(x);
    let x = a;
    for (let i = 1; i <= maxIter; i++) {
      const gx = g(x);
      if (!Number.isFinite(gx) || Math.abs(gx) > 1e12) {
        throw new Error('Fixed-point iteration diverged. Try a different g(x) or starting guess.');
      }
      const ea = gx !== 0 ? Math.abs((gx - x) / gx) * 100 : Math.abs(gx - x) * 100;
      const fr = f(gx);
      rows.push({ iter: i, x, gx, xr: gx, fr, ea, branch: ea < tolPct ? 'done' : 'loop' });
      if (Math.abs(fr) < 1e-12 || ea < tolPct) {
        status = 'Converged';
        converged = true;
        break;
      }
      x = gx;
    }
  } else {
    throw new Error(`Unknown root-finding method: "${method}"`);
  }

  const last = rows[rows.length - 1];
  return {
    family: 'root',
    method,
    rows,
    answer: last ? last.xr : NaN,
    error: last ? last.ea : null,
    status,
    converged,
    dfText: compiled.dfText,
    isSymbolic: compiled.isSymbolic,
  };
}

/* ==================== 2. LINEAR SYSTEMS (Ax = b) ==================== */

export function solveLinear2D(method, A, b, maxIter = 20, tolPct = 0.01) {
  const [[a11, a12], [a21, a22]] = A;
  const [b1, b2] = b;
  const det = a11 * a22 - a12 * a21;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) {
    throw new Error('Matrix is singular or nearly singular (det ≈ 0). No unique solution.');
  }
  const exactX = (b1 * a22 - b2 * a12) / det;
  const exactY = (a11 * b2 - a21 * b1) / det;
  const diagDominant = Math.abs(a11) > Math.abs(a12) && Math.abs(a22) > Math.abs(a21);

  if (method === 'gaussian') {
    let r1 = [a11, a12, b1];
    let r2 = [a21, a22, b2];
    const rows = [];
    rows.push({
      iter: 1,
      stage: 'Initial Augmented Matrix',
      op: 'Setup [A | b]',
      detail: `[ ${formatNum(r1[0], 3)}  ${formatNum(r1[1], 3)} | ${formatNum(r1[2], 3)} ]  ;  [ ${formatNum(r2[0], 3)}  ${formatNum(r2[1], 3)} | ${formatNum(r2[2], 3)} ]`,
      x: null,
      y: null,
      ea: null,
    });
    if (Math.abs(r2[0]) > Math.abs(r1[0])) {
      [r1, r2] = [r2, r1];
      rows.push({
        iter: 2,
        stage: 'Partial Pivoting',
        op: 'Swap R1 ↔ R2',
        detail: `Largest pivot selected: ${formatNum(r1[0], 3)}`,
        x: null,
        y: null,
        ea: null,
      });
    }
    const factor = r2[0] / r1[0];
    const u22 = r2[1] - factor * r1[1];
    const nb2 = r2[2] - factor * r1[2];
    rows.push({
      iter: rows.length + 1,
      stage: 'Forward Elimination',
      op: `R2 ← R2 − (${formatNum(factor, 4)})·R1`,
      detail: `[ 0  ${formatNum(u22, 4)} | ${formatNum(nb2, 4)} ]`,
      x: null,
      y: nb2 / u22,
      ea: null,
    });
    rows.push({
      iter: rows.length + 1,
      stage: 'Back-Substitution',
      op: 'Solve y, then x',
      detail: `x = ${formatNum(exactX, 6)},  y = ${formatNum(exactY, 6)}`,
      x: exactX,
      y: exactY,
      ea: 0,
    });
    return {
      family: 'linear',
      method,
      rows,
      answer: [exactX, exactY],
      exact: [exactX, exactY],
      det,
      diagDominant,
      error: 0,
      status: 'Exact (Direct)',
      converged: true,
      A,
      b,
    };
  }

  if (method === 'lu') {
    const l21 = a21 / a11;
    const u22 = a22 - l21 * a12;
    const z1 = b1;
    const z2 = b2 - l21 * z1;
    const rows = [
      {
        iter: 1,
        stage: 'Factor A = L · U',
        op: `l₂₁ = ${formatNum(a21, 3)} / ${formatNum(a11, 3)} = ${formatNum(l21, 4)}`,
        detail: `U₂₂ = ${formatNum(u22, 4)}`,
        x: null,
        y: null,
        ea: null,
      },
      {
        iter: 2,
        stage: 'Forward Sub (Lz = b)',
        op: `z₁ = ${formatNum(z1, 4)}, z₂ = ${formatNum(z2, 4)}`,
        detail: `Solved lower triangular system`,
        x: null,
        y: null,
        ea: null,
      },
      {
        iter: 3,
        stage: 'Back Sub (Ux = z)',
        op: `x = ${formatNum(exactX, 6)}, y = ${formatNum(exactY, 6)}`,
        detail: `Solved upper triangular system`,
        x: exactX,
        y: exactY,
        ea: 0,
      },
    ];
    return {
      family: 'linear',
      method,
      rows,
      answer: [exactX, exactY],
      exact: [exactX, exactY],
      det,
      diagDominant,
      error: 0,
      status: 'Exact (LU)',
      converged: true,
      A,
      b,
    };
  }

  if (Math.abs(a11) < 1e-12 || Math.abs(a22) < 1e-12) {
    throw new Error('Zero diagonal element detected. Reorder equations before using Jacobi or Gauss-Seidel.');
  }

  let x = 0;
  let y = 0;
  const rows = [];
  let converged = false;
  for (let i = 1; i <= maxIter; i++) {
    const nx = (b1 - a12 * y) / a11;
    const ny = method === 'gauss-seidel' ? (b2 - a21 * nx) / a22 : (b2 - a21 * x) / a22;
    if (!Number.isFinite(nx) || !Number.isFinite(ny) || Math.abs(nx) > 1e12 || Math.abs(ny) > 1e12) {
      throw new Error('Iterative method diverged! Ensure diagonal dominance (|aᵢᵢ| > |aᵢⱼ|).');
    }
    const ex = nx !== 0 ? Math.abs((nx - x) / nx) : Math.abs(nx - x);
    const ey = ny !== 0 ? Math.abs((ny - y) / ny) : Math.abs(ny - y);
    const ea = Math.max(ex, ey) * 100;
    const errTrue = Math.hypot(nx - exactX, ny - exactY);
    rows.push({ iter: i, x: nx, y: ny, ea, errTrue, prevX: x, prevY: y });
    x = nx;
    y = ny;
    if (ea < tolPct) {
      converged = true;
      break;
    }
  }
  const last = rows[rows.length - 1];
  return {
    family: 'linear',
    method,
    rows,
    answer: [last.x, last.y],
    exact: [exactX, exactY],
    det,
    diagDominant,
    error: last.ea,
    status: converged ? 'Converged' : 'Max iterations',
    converged,
    A,
    b,
  };
}

/* ==================== 3. INTEGRATION & INTERPOLATION ==================== */

export function solveIntegration(method, compiled, a, b, nIn) {
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) {
    throw new Error('Upper limit b must be greater than lower limit a.');
  }
  let n = Math.max(2, Math.min(200, Math.round(nIn || 6)));
  if (method === 'simpson13' && n % 2 !== 0) n += 1;
  if (method === 'simpson38' && n % 3 !== 0) n += 3 - (n % 3);

  const f = compiled.f;
  const h = (b - a) / n;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const x = a + i * h;
    const y = f(x);
    if (!Number.isFinite(y)) throw new Error(`Integrand non-finite at x = ${formatNum(x, 4)}.`);
    pts.push({ i, x, y });
  }

  // Reference integral via fine Simpson 1/3 (n=600)
  const refN = 600;
  const refH = (b - a) / refN;
  let ref = f(a) + f(b);
  for (let i = 1; i < refN; i++) {
    ref += (i % 2 === 0 ? 2 : 4) * f(a + i * refH);
  }
  ref *= refH / 3;

  let cum = 0;
  const scale = method === 'trapezoidal' ? h / 2 : method === 'simpson13' ? h / 3 : (3 * h) / 8;
  const rows = pts.map((p, idx) => {
    let w = 1;
    if (idx > 0 && idx < n) {
      if (method === 'trapezoidal') w = 2;
      else if (method === 'simpson13') w = idx % 2 === 0 ? 2 : 4;
      else w = idx % 3 === 0 ? 2 : 3;
    }
    const contrib = scale * w * p.y;
    cum += contrib;
    return { iter: idx + 1, i: idx, x: p.x, fx: p.y, w, contrib, cum };
  });

  const ea = ref !== 0 ? Math.abs((ref - cum) / ref) * 100 : Math.abs(ref - cum);
  return {
    family: 'integral',
    method,
    rows,
    pts,
    h,
    a,
    b,
    n,
    answer: cum,
    ref,
    error: ea,
    status: 'Computed',
    converged: true,
  };
}

export function solveInterpolation(method, points, xEval) {
  if (!Array.isArray(points) || points.length < 2) {
    throw new Error('Provide at least 2 (x, y) data points.');
  }
  const n = points.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (Math.abs(points[i].x - points[j].x) < 1e-12) {
        throw new Error(`Duplicate x value (${points[i].x}) detected.`);
      }
    }
  }

  // Build divided differences table (used for both Newton display & evaluation)
  const dd = Array.from({ length: n }, (_, i) => [points[i].y]);
  for (let j = 1; j < n; j++) {
    for (let i = 0; i < n - j; i++) {
      dd[i][j] = (dd[i + 1][j - 1] - dd[i][j - 1]) / (points[i + j].x - points[i].x);
    }
  }

  const evalPoly = (x) => {
    let sum = 0;
    for (let i = 0; i < n; i++) {
      let li = 1;
      for (let j = 0; j < n; j++) {
        if (i !== j) li *= (x - points[j].x) / (points[i].x - points[j].x);
      }
      sum += points[i].y * li;
    }
    return sum;
  };

  let rows = [];
  let cum = 0;
  if (method === 'lagrange') {
    rows = points.map((p, i) => {
      let li = 1;
      for (let j = 0; j < n; j++) {
        if (i !== j) li *= (xEval - points[j].x) / (p.x - points[j].x);
      }
      const term = p.y * li;
      cum += term;
      return { iter: i + 1, i, x: p.x, y: p.y, basis: li, term, cum };
    });
  } else {
    let prod = 1;
    for (let j = 0; j < n; j++) {
      if (j > 0) prod *= xEval - points[j - 1].x;
      const coeff = dd[0][j];
      const term = coeff * prod;
      cum += term;
      rows.push({ iter: j + 1, order: j, coeff, prod, term, cum });
    }
  }

  return {
    family: 'integral',
    method,
    isInterpolation: true,
    points,
    xEval,
    evalPoly,
    dd,
    rows,
    answer: cum,
    error: 0,
    status: 'Interpolated',
    converged: true,
  };
}

/* ==================== 4. ODE SOLVERS (IVPs) ==================== */

export function solveODE(method, compiled, y0, tEnd, h) {
  if (!Number.isFinite(tEnd) || tEnd <= 0) {
    throw new Error('End time t_end must be greater than 0.');
  }
  if (!Number.isFinite(h) || h <= 0) {
    throw new Error('Step size h must be greater than 0.');
  }
  const f = compiled.f;

  const runMethod = (m) => {
    const rows = [];
    let t = 0;
    let y = y0;
    let iter = 1;
    const k0 = f(t, y);
    rows.push({ iter: iter++, t, y, k1: k0, k2: null, k3: null, k4: null, slope: k0 });
    while (t < tEnd - 1e-9 && iter <= 200) {
      const dt = Math.min(h, tEnd - t);
      const k1 = f(t, y);
      let yNext;
      let k2 = null;
      let k3 = null;
      let k4 = null;
      let slope = k1;
      if (m === 'euler') {
        yNext = y + dt * k1;
      } else if (m === 'heun') {
        k2 = f(t + dt, y + dt * k1);
        slope = (k1 + k2) / 2;
        yNext = y + dt * slope;
      } else {
        k2 = f(t + dt / 2, y + (dt * k1) / 2);
        k3 = f(t + dt / 2, y + (dt * k2) / 2);
        k4 = f(t + dt, y + dt * k3);
        slope = (k1 + 2 * k2 + 2 * k3 + k4) / 6;
        yNext = y + dt * slope;
      }
      if (!Number.isFinite(yNext)) throw new Error('ODE solution diverged (non-finite value).');
      t = Number((t + dt).toFixed(6));
      y = yNext;
      rows.push({ iter: iter++, t, y, k1, k2, k3, k4, slope });
    }
    return rows;
  };

  const euler = runMethod('euler');
  const heun = runMethod('heun');
  const rk4 = runMethod('rk4');
  const rows = method === 'euler' ? euler : method === 'heun' ? heun : rk4;

  // Fine RK4 reference
  const fineH = h / 16;
  let tf = 0;
  let yf = y0;
  while (tf < tEnd - 1e-9) {
    const dt = Math.min(fineH, tEnd - tf);
    const k1 = f(tf, yf);
    const k2 = f(tf + dt / 2, yf + (dt * k1) / 2);
    const k3 = f(tf + dt / 2, yf + (dt * k2) / 2);
    const k4 = f(tf + dt, yf + dt * k3);
    yf += (dt * (k1 + 2 * k2 + 2 * k3 + k4)) / 6;
    tf += dt;
  }

  const last = rows[rows.length - 1];
  const ea = yf !== 0 ? Math.abs((yf - last.y) / yf) * 100 : Math.abs(yf - last.y);

  return {
    family: 'ode',
    method,
    rows,
    series: { euler, heun, rk4 },
    refEnd: yf,
    answer: last.y,
    error: ea,
    status: 'Solved',
    converged: true,
    h,
    tEnd,
  };
}
