/**
 * EqLab Safe Math Engine
 * Pure tokenizer -> recursive-descent parser -> AST evaluator + symbolic differentiator.
 * Zero eval() / new Function() usage for security and reliability.
 */

const CONSTANTS = Object.freeze({
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
});

const FUNCTIONS = Object.freeze({
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  exp: Math.exp,
  ln: Math.log,
  log: Math.log10,
  log10: Math.log10,
  log2: Math.log2,
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  floor: Math.floor,
  ceil: Math.ceil,
});

const MAX_EXPR_LENGTH = 400;

function isDigit(ch) {
  return ch >= '0' && ch <= '9';
}

function isAlpha(ch) {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_';
}

export function tokenize(rawInput) {
  if (typeof rawInput !== 'string') {
    throw new Error('Expression must be a string.');
  }
  const input = rawInput.trim();
  if (!input) {
    throw new Error('Expression cannot be empty.');
  }
  if (input.length > MAX_EXPR_LENGTH) {
    throw new Error(`Expression exceeds maximum length (${MAX_EXPR_LENGTH} chars).`);
  }

  const rawTokens = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];

    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      i++;
      continue;
    }

    // Number (supports decimals & scientific notation like 1.5e-3)
    if (isDigit(ch) || (ch === '.' && i + 1 < input.length && isDigit(input[i + 1]))) {
      let start = i;
      let hasDot = false;
      while (i < input.length && (isDigit(input[i]) || (input[i] === '.' && !hasDot))) {
        if (input[i] === '.') hasDot = true;
        i++;
      }
      if (i < input.length && (input[i] === 'e' || input[i] === 'E')) {
        const next = input[i + 1];
        const next2 = input[i + 2];
        if (isDigit(next) || ((next === '+' || next === '-') && isDigit(next2))) {
          i++;
          if (input[i] === '+' || input[i] === '-') i++;
          while (i < input.length && isDigit(input[i])) i++;
        }
      }
      const numStr = input.slice(start, i);
      const val = Number(numStr);
      if (!Number.isFinite(val)) {
        throw new Error(`Invalid number: "${numStr}"`);
      }
      rawTokens.push({ type: 'number', value: val });
      continue;
    }

    // Identifier (function, constant, variable)
    if (isAlpha(ch)) {
      let start = i;
      while (i < input.length && (isAlpha(input[i]) || isDigit(input[i]))) {
        i++;
      }
      rawTokens.push({ type: 'ident', value: input.slice(start, i).toLowerCase() });
      continue;
    }

    // Operators & punctuation
    if ('+-*/^()'.includes(ch)) {
      const type = ch === '(' ? 'lparen' : ch === ')' ? 'rparen' : 'op';
      rawTokens.push({ type, value: ch });
      i++;
      continue;
    }

    // Support unicode minus / multiply / pi / superscripts gracefully
    if (ch === '−') { rawTokens.push({ type: 'op', value: '-' }); i++; continue; }
    if (ch === '×' || ch === '·') { rawTokens.push({ type: 'op', value: '*' }); i++; continue; }
    if (ch === '÷') { rawTokens.push({ type: 'op', value: '/' }); i++; continue; }
    if (ch === 'π') { rawTokens.push({ type: 'ident', value: 'pi' }); i++; continue; }
    if (ch === '²') {
      rawTokens.push({ type: 'op', value: '^' });
      rawTokens.push({ type: 'number', value: 2 });
      i++;
      continue;
    }
    if (ch === '³') {
      rawTokens.push({ type: 'op', value: '^' });
      rawTokens.push({ type: 'number', value: 3 });
      i++;
      continue;
    }

    throw new Error(`Unexpected character "${ch}" at position ${i + 1}.`);
  }

  // Insert implicit multiplication tokens (e.g., 2x, 2sin(x), (x+1)(x-1), x(x+1))
  const tokens = [];
  for (let idx = 0; idx < rawTokens.length; idx++) {
    const tok = rawTokens[idx];
    if (idx > 0) {
      const prev = rawTokens[idx - 1];
      const prevEndsValue =
        prev.type === 'number' ||
        prev.type === 'rparen' ||
        (prev.type === 'ident' && !Object.prototype.hasOwnProperty.call(FUNCTIONS, prev.value));
      const currStartsValue =
        tok.type === 'ident' || tok.type === 'lparen' || tok.type === 'number';

      if (prevEndsValue && currStartsValue) {
        tokens.push({ type: 'op', value: '*' });
      }
    }
    tokens.push(tok);
  }

  return tokens;
}

/**
 * Recursive-descent parser.
 * Grammar:
 *   expr    := term (('+' | '-') term)*
 *   term    := unary (('*' | '/') unary)*
 *   unary   := ('+' | '-') unary | power
 *   power   := primary ('^' unary)?
 *   primary := NUMBER | CONST | VAR | FUNC '(' expr ')' | '(' expr ')'
 */
export function parse(exprStr, allowedVars = ['x']) {
  const tokens = tokenize(exprStr);
  const varSet = new Set(allowedVars.map((v) => v.toLowerCase()));
  let pos = 0;

  function peek() {
    return tokens[pos] || null;
  }

  function consume() {
    return tokens[pos++];
  }

  function parseExpr() {
    let node = parseTerm();
    while (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const right = parseTerm();
      node = { type: 'binary', op, left: node, right };
    }
    return node;
  }

  function parseTerm() {
    let node = parseUnary();
    while (peek() && peek().type === 'op' && (peek().value === '*' || peek().value === '/')) {
      const op = consume().value;
      const right = parseUnary();
      node = { type: 'binary', op, left: node, right };
    }
    return node;
  }

  function parseUnary() {
    if (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const operand = parseUnary();
      if (op === '+') return operand;
      return { type: 'unary', op: '-', operand };
    }
    return parsePower();
  }

  function parsePower() {
    let base = parsePrimary();
    if (peek() && peek().type === 'op' && peek().value === '^') {
      consume();
      const exponent = parseUnary();
      base = { type: 'binary', op: '^', left: base, right: exponent };
    }
    return base;
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) {
      throw new Error('Unexpected end of expression.');
    }

    if (tok.type === 'number') {
      consume();
      return { type: 'number', value: tok.value };
    }

    if (tok.type === 'ident') {
      consume();
      const name = tok.value;

      if (Object.prototype.hasOwnProperty.call(FUNCTIONS, name)) {
        if (!peek() || peek().type !== 'lparen') {
          throw new Error(`Expected "(" after function "${name}".`);
        }
        consume(); // '('
        const arg = parseExpr();
        if (!peek() || peek().type !== 'rparen') {
          throw new Error(`Missing closing ")" for function "${name}".`);
        }
        consume(); // ')'
        return { type: 'call', fn: name, arg };
      }

      if (Object.prototype.hasOwnProperty.call(CONSTANTS, name)) {
        return { type: 'const', name, value: CONSTANTS[name] };
      }

      if (varSet.has(name)) {
        return { type: 'var', name };
      }

      throw new Error(
        `Unknown symbol "${name}". Allowed variables: ${[...varSet].join(', ')}.`
      );
    }

    if (tok.type === 'lparen') {
      consume();
      const inner = parseExpr();
      if (!peek() || peek().type !== 'rparen') {
        throw new Error('Missing closing ")".');
      }
      consume();
      return inner;
    }

    throw new Error(`Unexpected token "${tok.value}".`);
  }

  const ast = parseExpr();
  if (pos < tokens.length) {
    throw new Error(`Unexpected token "${tokens[pos].value}".`);
  }
  return ast;
}

export function evaluateAST(node, vars = {}) {
  switch (node.type) {
    case 'number':
      return node.value;
    case 'const':
      return node.value;
    case 'var': {
      const v = vars[node.name];
      if (v === undefined) {
        throw new Error(`Variable "${node.name}" not provided.`);
      }
      return v;
    }
    case 'unary':
      return -evaluateAST(node.operand, vars);
    case 'binary': {
      const l = evaluateAST(node.left, vars);
      const r = evaluateAST(node.right, vars);
      switch (node.op) {
        case '+': return l + r;
        case '-': return l - r;
        case '*': return l * r;
        case '/': return l / r;
        case '^': return Math.pow(l, r);
        default: throw new Error(`Unknown operator "${node.op}".`);
      }
    }
    case 'call': {
      const arg = evaluateAST(node.arg, vars);
      const fn = FUNCTIONS[node.fn];
      return fn(arg);
    }
    default:
      throw new Error(`Unknown AST node type "${node.type}".`);
  }
}

export function compile(exprStr, allowedVars = ['x']) {
  const ast = parse(exprStr, allowedVars);
  const fn = (...args) => {
    if (args.length === 1 && typeof args[0] === 'object' && args[0] !== null) {
      return evaluateAST(ast, args[0]);
    }
    const vars = {};
    for (let i = 0; i < allowedVars.length; i++) {
      vars[allowedVars[i].toLowerCase()] = args[i];
    }
    return evaluateAST(ast, vars);
  };
  return { ast, fn, expr: exprStr.trim() };
}

/* ==================== Symbolic Differentiation ==================== */

const num = (v) => ({ type: 'number', value: v });
const bin = (op, left, right) => ({ type: 'binary', op, left, right });
const neg = (operand) => ({ type: 'unary', op: '-', operand });
const call = (fn, arg) => ({ type: 'call', fn, arg });

function isZero(n) {
  return n.type === 'number' && n.value === 0;
}

function isOne(n) {
  return n.type === 'number' && n.value === 1;
}

export function simplify(node) {
  if (!node) return node;
  if (node.type === 'number' || node.type === 'const' || node.type === 'var') {
    return node;
  }
  if (node.type === 'unary') {
    const op = simplify(node.operand);
    if (op.type === 'number') return num(-op.value);
    if (op.type === 'unary' && op.op === '-') return op.operand;
    return neg(op);
  }
  if (node.type === 'call') {
    const arg = simplify(node.arg);
    if (arg.type === 'number') {
      const val = FUNCTIONS[node.fn](arg.value);
      if (Number.isFinite(val)) return num(val);
    }
    return call(node.fn, arg);
  }
  if (node.type === 'binary') {
    const l = simplify(node.left);
    const r = simplify(node.right);
    if (l.type === 'number' && r.type === 'number') {
      let res;
      if (node.op === '+') res = l.value + r.value;
      else if (node.op === '-') res = l.value - r.value;
      else if (node.op === '*') res = l.value * r.value;
      else if (node.op === '/' && r.value !== 0) res = l.value / r.value;
      else if (node.op === '^') res = Math.pow(l.value, r.value);
      if (res !== undefined && Number.isFinite(res)) return num(res);
    }

    switch (node.op) {
      case '+':
        if (isZero(l)) return r;
        if (isZero(r)) return l;
        return bin('+', l, r);
      case '-':
        if (isZero(r)) return l;
        if (isZero(l)) return simplify(neg(r));
        return bin('-', l, r);
      case '*':
        if (isZero(l) || isZero(r)) return num(0);
        if (isOne(l)) return r;
        if (isOne(r)) return l;
        if (l.type === 'number' && l.value === -1) return simplify(neg(r));
        if (r.type === 'number' && r.value === -1) return simplify(neg(l));
        return bin('*', l, r);
      case '/':
        if (isZero(l)) return num(0);
        if (isOne(r)) return l;
        return bin('/', l, r);
      case '^':
        if (isZero(r)) return num(1);
        if (isOne(r)) return l;
        if (isZero(l)) return num(0);
        if (isOne(l)) return num(1);
        return bin('^', l, r);
      default:
        return bin(node.op, l, r);
    }
  }
  return node;
}

export function differentiate(node, varName = 'x') {
  const raw = diffRaw(node, varName.toLowerCase());
  return simplify(raw);
}

function diffRaw(node, v) {
  switch (node.type) {
    case 'number':
    case 'const':
      return num(0);
    case 'var':
      return node.name === v ? num(1) : num(0);
    case 'unary':
      return neg(diffRaw(node.operand, v));
    case 'binary': {
      const u = node.left;
      const w = node.right;
      const du = diffRaw(u, v);
      const dw = diffRaw(w, v);
      switch (node.op) {
        case '+': return bin('+', du, dw);
        case '-': return bin('-', du, dw);
        case '*': return bin('+', bin('*', du, w), bin('*', u, dw));
        case '/':
          return bin(
            '/',
            bin('-', bin('*', du, w), bin('*', u, dw)),
            bin('^', w, num(2))
          );
        case '^': {
          const wHasV = containsVar(w, v);
          const uHasV = containsVar(u, v);
          if (!uHasV && !wHasV) return num(0);
          if (!wHasV) {
            return bin('*', bin('*', w, bin('^', u, bin('-', w, num(1)))), du);
          }
          // General f(x)^g(x) = f^g * (g' ln(f) + g * f' / f)
          return bin(
            '*',
            bin('^', u, w),
            bin('+', bin('*', dw, call('ln', u)), bin('/', bin('*', w, du), u))
          );
        }
        default:
          throw new Error(`Cannot differentiate operator "${node.op}".`);
      }
    }
    case 'call': {
      const u = node.arg;
      const du = diffRaw(u, v);
      let outer;
      switch (node.fn) {
        case 'sin': outer = call('cos', u); break;
        case 'cos': outer = neg(call('sin', u)); break;
        case 'tan': outer = bin('/', num(1), bin('^', call('cos', u), num(2))); break;
        case 'exp': outer = call('exp', u); break;
        case 'ln': outer = bin('/', num(1), u); break;
        case 'log':
        case 'log10': outer = bin('/', num(1), bin('*', u, num(Math.LN10))); break;
        case 'log2': outer = bin('/', num(1), bin('*', u, num(Math.LN2))); break;
        case 'sqrt': outer = bin('/', num(1), bin('*', num(2), call('sqrt', u))); break;
        case 'cbrt': outer = bin('/', num(1), bin('*', num(3), bin('^', u, bin('/', num(2), num(3))))); break;
        case 'asin': outer = bin('/', num(1), call('sqrt', bin('-', num(1), bin('^', u, num(2))))); break;
        case 'acos': outer = neg(bin('/', num(1), call('sqrt', bin('-', num(1), bin('^', u, num(2)))))); break;
        case 'atan': outer = bin('/', num(1), bin('+', num(1), bin('^', u, num(2)))); break;
        case 'sinh': outer = call('cosh', u); break;
        case 'cosh': outer = call('sinh', u); break;
        case 'tanh': outer = bin('/', num(1), bin('^', call('cosh', u), num(2))); break;
        case 'abs': outer = bin('/', u, call('abs', u)); break;
        default:
          throw new Error(`Symbolic derivative not supported for "${node.fn}".`);
      }
      return bin('*', outer, du);
    }
    default:
      throw new Error(`Cannot differentiate node type "${node.type}".`);
  }
}

function containsVar(node, v) {
  if (!node) return false;
  if (node.type === 'var') return node.name === v;
  if (node.type === 'unary') return containsVar(node.operand, v);
  if (node.type === 'call') return containsVar(node.arg, v);
  if (node.type === 'binary') return containsVar(node.left, v) || containsVar(node.right, v);
  return false;
}

function precedence(node) {
  if (node.type === 'binary') {
    if (node.op === '+' || node.op === '-') return 1;
    if (node.op === '*' || node.op === '/') return 2;
    if (node.op === '^') return 3;
  }
  if (node.type === 'unary') return 2.5;
  return 4;
}

export function formatAST(node, parentPrec = 0) {
  if (!node) return '';
  if (node.type === 'number') {
    if (Number.isInteger(node.value)) return String(node.value);
    return Number(node.value.toPrecision(5)).toString();
  }
  if (node.type === 'const') return node.name === 'pi' ? 'π' : node.name;
  if (node.type === 'var') return node.name;
  if (node.type === 'unary') {
    const inner = formatAST(node.operand, 3);
    const s = `-${inner}`;
    return parentPrec > 2.5 ? `(${s})` : s;
  }
  if (node.type === 'call') {
    return `${node.fn}(${formatAST(node.arg, 0)})`;
  }
  if (node.type === 'binary') {
    const p = precedence(node);
    const leftStr = formatAST(node.left, p);
    const rightPrec = node.op === '-' || node.op === '/' || node.op === '^' ? p + 0.1 : p;
    const rightStr = formatAST(node.right, rightPrec);
    const opStr = node.op === '*' ? '·' : node.op;
    const s = node.op === '^' ? `${leftStr}^${rightStr}` : `${leftStr} ${opStr} ${rightStr}`;
    return p < parentPrec ? `(${s})` : s;
  }
  return '';
}

export function compileWithDerivative(exprStr, varName = 'x') {
  const ast = parse(exprStr, [varName]);
  const f = (val) => evaluateAST(ast, { [varName.toLowerCase()]: val });

  let df = null;
  let dfText = '';
  let isSymbolic = false;
  try {
    const dAst = differentiate(ast, varName);
    df = (val) => evaluateAST(dAst, { [varName.toLowerCase()]: val });
    dfText = formatAST(dAst);
    isSymbolic = true;
  } catch {
    // Fallback to central finite difference if symbolic derivative unavailable
    const h = 1e-6;
    df = (val) => (f(val + h) - f(val - h)) / (2 * h);
    dfText = `Numerical central difference (h = 1e-6)`;
    isSymbolic = false;
  }

  return { ast, f, df, dfText, isSymbolic, expr: exprStr.trim() };
}
