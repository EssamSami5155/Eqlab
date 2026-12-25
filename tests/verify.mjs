import assert from 'node:assert/strict';
import { compile, compileWithDerivative } from '../js/math-engine.js';
import {
  solveRoot,
  solveLinear2D,
  solveIntegration,
  solveInterpolation,
  solveODE,
} from '../js/solvers.js';

// 1. Math engine & symbolic derivative
const cubic = compileWithDerivative('x^3 - x - 2', 'x');
assert.ok(Math.abs(cubic.f(2) - 4) < 1e-12, 'f(2) should equal 4');
assert.ok(Math.abs(cubic.df(2) - 11) < 1e-12, "f'(2) should equal 11");
assert.equal(cubic.isSymbolic, true, 'cubic derivative should be symbolic');
assert.equal(compile('2x + 3', ['x']).fn(4), 11, 'implicit multiplication should work');

// 2. Root-finding methods
const expectedRoot = 1.5213797068;
for (const method of ['bisection', 'regula', 'newton', 'secant']) {
  const res = solveRoot(method, cubic, 1, 2, 0.0001, 50);
  assert.ok(res.converged, `${method} should converge`);
  assert.ok(Math.abs(res.answer - expectedRoot) < 1e-4, `${method} root mismatch: ${res.answer}`);
}
const fpRes = solveRoot('fixed-point', cubic, 1.5, 0, 0.0001, 50, compile('(x + 2)^(1/3)', ['x']));
assert.ok(fpRes.converged && Math.abs(fpRes.answer - expectedRoot) < 1e-4, 'fixed-point should converge');
assert.throws(() => solveRoot('bisection', cubic, 3, 4), 'invalid bracket should throw');

// 3. Linear systems (4x + y = 9, x + 3y = 5 -> x = 2, y = 1)
const A = [[4, 1], [1, 3]];
const b = [9, 5];
for (const method of ['gaussian', 'lu', 'jacobi', 'gauss-seidel']) {
  const res = solveLinear2D(method, A, b, 30, 0.001);
  assert.ok(
    Math.abs(res.answer[0] - 2) < 1e-3 && Math.abs(res.answer[1] - 1) < 1e-3,
    `${method} failed: ${res.answer}`
  );
}
assert.throws(() => solveLinear2D('gaussian', [[1, 2], [2, 4]], [3, 6]), 'singular matrix should throw');

// 4. Numerical integration (integral of x^2 from 0 to 3 is 9)
const square = { f: (x) => x * x };
for (const method of ['trapezoidal', 'simpson13', 'simpson38']) {
  const res = solveIntegration(method, square, 0, 3, 6);
  const tol = method === 'trapezoidal' ? 0.2 : 1e-6;
  assert.ok(Math.abs(res.answer - 9) < tol, `${method} integral mismatch: ${res.answer}`);
}

// 5. Interpolation (y = x^2 + 1 -> at x = 1.5 should be 3.25)
const pts = [
  { x: 0, y: 1 },
  { x: 1, y: 2 },
  { x: 2, y: 5 },
  { x: 3, y: 10 },
];
for (const method of ['lagrange', 'newton-dd']) {
  const res = solveInterpolation(method, pts, 1.5);
  assert.ok(Math.abs(res.answer - 3.25) < 1e-9, `${method} interpolation mismatch: ${res.answer}`);
}

// 6. ODEs (dy/dt = y, y(0) = 1 -> y(1) = e)
const expOde = { f: (_t, y) => y };
const rk4 = solveODE('rk4', expOde, 1, 1, 0.25);
assert.ok(Math.abs(rk4.answer - Math.E) < 1e-4, `RK4 mismatch: ${rk4.answer}`);

console.log('All EqLab math-engine and solver tests passed!');
