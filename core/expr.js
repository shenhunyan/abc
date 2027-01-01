/* expr.js — 受限数学表达式解析器（零依赖，无 eval / new Function）
 *
 * 目的：让数学对象 JSON 里的坐标按 "cos(t)", "sin(2*t)", "exp(-t^2)" 这样的字符串安全求值。
 * 做法：纯手写词法 + 递归下降，只接受：
 *   数字、变量（t 以及参数表里出现的名字）、+ - * / ^ ( )、函数 sin cos tan asin acos atan
 *   sinh cosh tanh exp log ln sqrt abs pow sign floor ceil round
 * 常量：pi, e, tau
 * 约定：^ 右结合（2^3^2 = 2^(3^2)），一元负号优先级高于 ^ 的左侧但不高于右侧指数（-t^2 = -(t^2)）。
 * 安全：不执行任何动态代码；未知标识符直接报错。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Expr = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var FUNCS = {
    sin: Math.sin, cos: Math.cos, tan: Math.tan,
    asin: Math.asin, acos: Math.acos, atan: Math.atan,
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
    exp: Math.exp, log: Math.log, ln: Math.log, sqrt: Math.sqrt,
    abs: Math.abs, sign: Math.sign, floor: Math.floor, ceil: Math.ceil, round: Math.round,
    pow: Math.pow, min: Math.min, max: Math.max
  };
  var CONSTS = { pi: Math.PI, e: Math.E, tau: Math.PI * 2 };

  function ExprError(msg) {
    var e = new Error(msg);
    e.name = 'ExprError';
    return e;
  }

  function tokenize(src) {
    var out = [], i = 0, n = src.length;
    while (i < n) {
      var c = src[i];
      if (c === ' ' || c === '\t' || c === '\n' || c === '\r') { i++; continue; }
      if (c >= '0' && c <= '9' || (c === '.' && src[i + 1] >= '0' && src[i + 1] <= '9')) {
        var j = i;
        while (j < n && ((src[j] >= '0' && src[j] <= '9') || src[j] === '.')) j++;
        if (src[j] === 'e' || src[j] === 'E') {
          var k = j + 1;
          if (src[k] === '+' || src[k] === '-') k++;
          if (src[k] >= '0' && src[k] <= '9') {
            while (k < n && src[k] >= '0' && src[k] <= '9') k++;
            j = k;
          }
        }
        out.push({ k: 'num', v: Number(src.slice(i, j)) });
        i = j; continue;
      }
      if (/[A-Za-z_]/.test(c)) {
        var a = i;
        while (a < n && /[A-Za-z0-9_]/.test(src[a])) a++;
        out.push({ k: 'id', v: src.slice(i, a) });
        i = a; continue;
      }
      if ('+-*/^(),'.indexOf(c) >= 0) { out.push({ k: 'op', v: c }); i++; continue; }
      throw ExprError('unexpected character "' + c + '" at ' + i);
    }
    return out;
  }

  var PREC = { '+': 1, '-': 1, '*': 2, '/': 2 };

  /* 递归下降解析为 AST
   * 层级：expr（+ -）→ term（* /）→ unary（一元 ±，作用于 power）→ power（^ 右结合）→ primary
   * 于是 -t^2 = -(t^2)，2^3^2 = 2^(3^2)，(-t)^2 需显式括号。 */
  function parse(src) {
    if (typeof src !== 'string' || !src.trim()) throw ExprError('expression must be a non-empty string');
    var toks = tokenize(src), pos = 0;
    function peek() { return toks[pos]; }
    function take() { return toks[pos++]; }
    function parseExpr(minPrec) {
      var left = parseUnary();
      while (true) {
        var t = peek();
        if (!t || t.k !== 'op') break;
        var op = t.v;
        var p = PREC[op];
        if (p === undefined || p < minPrec) break;
        take();
        var right = parseExpr(p + 1); // + - 与 * / 均左结合
        left = { k: 'bin', op: op, a: left, b: right };
      }
      return left;
    }
    function parseUnary() {
      var t = peek();
      if (t && t.k === 'op' && (t.v === '-' || t.v === '+')) {
        take();
        var operand = parseUnary();
        return t.v === '-' ? { k: 'neg', a: operand } : operand;
      }
      return parsePower();
    }
    function parsePower() {
      var base = parsePrimary();
      var t = peek();
      if (t && t.k === 'op' && t.v === '^') {
        take();
        var exp = parseUnary(); // 右结合，且指数可以是 -x
        return { k: 'bin', op: '^', a: base, b: exp };
      }
      return base;
    }
    function parsePrimary() {
      var t = take();
      if (!t) throw ExprError('unexpected end of expression');
      if (t.k === 'num') return { k: 'num', v: t.v };
      if (t.k === 'id') {
        var nxt = peek();
        if (nxt && nxt.k === 'op' && nxt.v === '(') {
          take();
          var args = [];
          if (!(peek() && peek().k === 'op' && peek().v === ')')) {
            while (true) {
              args.push(parseExpr(0));
              if (peek() && peek().k === 'op' && peek().v === ',') { take(); continue; }
              break;
            }
          }
          var close = take();
          if (!close || close.k !== 'op' || close.v !== ')') throw ExprError('missing ")" after ' + t.v + '(');
          return { k: 'call', name: t.v, args: args };
        }
        return { k: 'var', name: t.v };
      }
      if (t.k === 'op' && t.v === '(') {
        var e = parseExpr(0);
        var close2 = take();
        if (!close2 || close2.k !== 'op' || close2.v !== ')') throw ExprError('missing ")"');
        return e;
      }
      throw ExprError('unexpected token ' + t.v);
    }
    var ast = parseExpr(0);
    if (pos !== toks.length) throw ExprError('unexpected token ' + toks[pos].v);
    return ast;
  }

  function evalNode(node, env) {
    switch (node.k) {
      case 'num': return node.v;
      case 'var':
        if (Object.prototype.hasOwnProperty.call(env, node.name)) return env[node.name];
        if (Object.prototype.hasOwnProperty.call(CONSTS, node.name)) return CONSTS[node.name];
        throw ExprError('unknown variable "' + node.name + '"');
      case 'neg': return -evalNode(node.a, env);
      case 'bin': {
        var a = evalNode(node.a, env), b = evalNode(node.b, env);
        switch (node.op) {
          case '+': return a + b;
          case '-': return a - b;
          case '*': return a * b;
          case '/': return a / b;
          case '^': return Math.pow(a, b);
        }
        throw ExprError('unknown operator ' + node.op);
      }
      case 'call': {
        var f = FUNCS[node.name];
        if (!f) throw ExprError('unknown function "' + node.name + '"');
        var args = node.args.map(function (x) { return evalNode(x, env); });
        return f.apply(null, args);
      }
    }
    throw ExprError('bad AST node');
  }

  /* compile(src) → function(env) 返回数值。编译时即校验语法与未知标识符（通过首次调用前的静态检查）。 */
  function compile(src, knownVars) {
    var ast = parse(src);
    if (knownVars) checkVars(ast, knownVars);
    return function (env) { return evalNode(ast, env || {}); };
  }

  function checkVars(node, allowed) {
    if (node.k === 'var') {
      if (!Object.prototype.hasOwnProperty.call(CONSTS, node.name) && allowed.indexOf(node.name) < 0) {
        throw ExprError('unknown variable "' + node.name + '"');
      }
    } else if (node.k === 'neg') checkVars(node.a, allowed);
    else if (node.k === 'bin') { checkVars(node.a, allowed); checkVars(node.b, allowed); }
    else if (node.k === 'call') {
      if (!FUNCS[node.name]) throw ExprError('unknown function "' + node.name + '"');
      node.args.forEach(function (a) { checkVars(a, allowed); });
    }
  }

  /* 编译一个参数化曲线的坐标数组：coords = ["cos(t)", "sin(t)", ...]，vars 允许的变量名 */
  function compileCurve(coords, vars) {
    if (!Array.isArray(coords) || !coords.length) throw ExprError('coordinates must be a non-empty array');
    var fns = coords.map(function (c) {
      if (typeof c !== 'string') throw ExprError('coordinate must be a string expression');
      return compile(c, vars || ['t']);
    });
    return function (env) {
      var out = new Array(fns.length);
      for (var i = 0; i < fns.length; i++) out[i] = fns[i](env);
      return out;
    };
  }

  return { parse: parse, compile: compile, compileCurve: compileCurve, FUNCS: FUNCS, CONSTS: CONSTS, ExprError: ExprError };
});
