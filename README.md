# EqLab — Interactive Numerical Methods Dashboard

> Built for the **Computational Science Challenge 2026** (Global Innovation League)

EqLab is a zero-dependency interactive web dashboard that helps students, engineers, and researchers **solve mathematical equations step by step** using classical **Numerical Methods** — complete with **iteration tables**, **approximate answers**, **live HiDPI visualizations**, **log-scale error convergence charts**, and an **interactive algorithm flowchart** synchronized with every iteration.

---

## Problem & Motivation
Most equation calculators return only a final number, hiding *how* numerical algorithms actually converge, why some methods outperform others, or where failure modes (like zero derivatives, bad brackets, or non-diagonally-dominant matrices) occur. Students learning Numerical Methods often jump between textbooks, spreadsheets, and static scripts just to visualize one iteration.

## Solution
EqLab unifies **four core pillars of Numerical Methods** into a single interactive dashboard:

1. **Root-Finding ($f(x) = 0$)**
   - Bisection Method
   - False Position (*Regula Falsi*)
   - Newton-Raphson Method *(with automatic symbolic differentiation $f'(x)$)*
   - Secant Method
   - Fixed-Point Iteration ($x = g(x)$)
   - Side-by-side **log-scale error convergence comparison** across methods
2. **Linear Systems ($Ax = b$)**
   - Gaussian Elimination with Partial Pivoting
   - LU Decomposition ($A = LU$)
   - Jacobi Iteration
   - Gauss-Seidel Iteration *(with diagonal dominance diagnostics & 2D intersection graph)*
3. **Numerical Integration & Interpolation**
   - Trapezoidal Rule, Simpson's 1/3 Rule, and Simpson's 3/8 Rule *(with shaded quadrature panels)*
   - Lagrange Interpolating Polynomial
   - Newton's Divided Differences
4. **Ordinary Differential Equations (IVPs)**
   - Euler's Method
   - Heun's Method (Improved Euler / RK2)
   - Classical 4th-Order Runge-Kutta (RK4)
   - Side-by-side trajectory comparison with adjustable step size `h`

### Interactive Dashboard Features
- **Step Playback & Row Sync:** Play/Pause/Prev/Next/Scrub or click any iteration table row to jump the graph, calculation card, and flowchart to that exact step.
- **Live Interactive Flowchart:** SVG algorithm flowchart highlights the active execution phase and decision branch.
- **CSV Export:** Download any iteration table directly for lab reports or further analysis.
- **Dark / Light Theme:** Built-in scientific workstation theme toggle.

---

## Security & Engineering Highlights
- **Zero `eval()` / `new Function()`:** Expressions are evaluated by a custom recursive-descent tokenizer, parser, AST evaluator, and symbolic differentiator in [`js/math-engine.js`](./js/math-engine.js).
- **Safe DOM rendering:** User-supplied text is rendered via `textContent` and strict HTML escaping (XSS-safe).
- **Zero external runtime dependencies:** No CDN supply-chain risks, instant loading, offline-capable, and ready for static hosting + **ArgosX** security scans.

---

## Technologies Used
- **Languages:** HTML5, CSS3, ES6 JavaScript Modules
- **Rendering:** Native HTML5 Canvas (HiDPI-aware scientific plots) & Inline SVG (interactive flowcharts)
- **Math Engine:** Custom recursive-descent AST parser & symbolic differentiator
- **Testing:** Node.js ES module verification script

---

## Running Locally & Deploying
Because EqLab uses pure static ES modules with zero build step:
- **Local:** Serve the folder with any static server (e.g., `npx serve .` or VS Code Live Server) and open in a browser.
- **Deploy:** Push this repository to GitHub and enable **GitHub Pages**, or connect directly to **Netlify** / **Vercel** / **Cloudflare Pages** (no build command needed, publish directory `.`).

---

## Challenges & Accomplishments
- Designing a **safe, zero-`eval()` expression engine** supporting implicit multiplication (`2x`, `2sin(x)`), unicode math symbols (`π`, `²`, `−`), and **automatic symbolic derivatives** for Newton-Raphson.
- Synchronizing **four independent views** (Canvas plot, log-scale error chart, clickable iteration table, and SVG algorithm flowchart) to a single playback state across four very different mathematical families.
- Handling numerical edge cases gracefully (invalid brackets, zero derivatives, singular matrices, non-diagonally-dominant systems, odd panel counts for Simpson's 1/3, and step-size remainders in ODEs).

---

## Credits
- Numerical method formulations follow standard university references (Chapra & Canale, *Numerical Methods for Engineers*; Burden & Faires, *Numerical Analysis*).
- Original implementation created for the Computational Science Challenge 2026.
