/* expr-curve.js — "任意曲线"的可执行表达式（无 DOM，Node / 浏览器通用）
 *
 * 目的：把用户在曲线实验室里能写的式子（参数方程）直接当扫掠的截面或路径。
 * 语法：与 core/expr.js 完全一致（字母变量、pi e tau、+ - * / ^、sin cos tan exp log sqrt abs ...），
 *       变量名由调用方给定（默认 u 或 v，也可写成 t）。
 * 不新造解析器：直接用 core/expr.js 的 parse / compile。
 *
 * "任意"的边界（必须写明，不说大话）：
 *   - 只能写这些函数（没有 Gamma、Bessel、Lambert W、分段 if、复数）；
 *   - 不保证光滑/不自交，这是使用者的责任，不是引擎的保证。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./expr.js'));
  else root.ExprCurve = factory(root.Expr);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Expr) {
  'use strict';

  function fail(msg, code) { var e = new Error(msg); e.code = code || 'EXPR_CURVE_ERROR'; throw e; }

  /* 截面：两坐标，变量 u（归一到 [0,1)，表达式里 u∈[0,1] 或请自行用 2*pi*u） */
  function section(coords, varName) {
    if (!Array.isArray(coords) || coords.length !== 2) fail('section: need [x(u), y(u)]', 'BAD_COORDS');
    var v = varName || 'u';
    var f = Expr.compileCurve(coords, [v, 't']);
    return function (u) {
      var env = {}; env[v] = u; env.t = u;
      var p = f(env);
      if (!isFinite(p[0]) || !isFinite(p[1])) fail('section expression produced non-finite value at u=' + u, 'NON_FINITE');
      return [p[0], p[1]];
    };
  }

  /* 路径：三坐标，变量 v（v∈[0,1]） */
  function path(coords, varName) {
    if (!Array.isArray(coords) || coords.length !== 3) fail('path: need [x(v), y(v), z(v)]', 'BAD_COORDS');
    var v = varName || 'v';
    var f = Expr.compileCurve(coords, [v, 't']);
    return function (s) {
      var env = {}; env[v] = s; env.t = s;
      var p = f(env);
      if (!isFinite(p[0]) || !isFinite(p[1]) || !isFinite(p[2])) fail('path expression produced non-finite value at v=' + s, 'NON_FINITE');
      return [p[0], p[1], p[2]];
    };
  }

  /* 标量变化律：如扭转 θ(v) 或缩放 s(v) */
  function scalar(src, varName) {
    var v = varName || 'v';
    var f = Expr.compile(src, [v, 't']);
    return function (s) { var env = {}; env[v] = s; env.t = s; return f(env); };
  }

  return { version: '0.1.0', section: section, path: path, scalar: scalar };
});
