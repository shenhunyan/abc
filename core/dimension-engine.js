/* dimension-engine.js — N 维线性代数与投影内核（无 DOM，Node / 浏览器通用）
 *
 * ABC-03 维度实验室的地基。只做“向量与矩阵”的数学，不碰界面。
 * 约定：向量 = number[]；矩阵 = 行主序 number[][]；角度一律弧度。
 *
 * 用法：
 *   浏览器直接引本文件（HTML 里一个 script 标签）→ globalThis.DimEngine
 *   Node    const DE = require('./core/dimension-engine.js')
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DimEngine = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var EPS = 1e-12;

  function fail(msg, code) {
    var e = new Error(msg);
    e.code = code || 'DIM_ENGINE_ERROR';
    throw e;
  }

  /* ---------- 基本校验 ---------- */
  function checkVector(v, label) {
    if (!Array.isArray(v)) fail((label || 'vector') + ' must be an array', 'BAD_VECTOR');
    for (var i = 0; i < v.length; i++) {
      if (typeof v[i] !== 'number' || !isFinite(v[i])) {
        fail((label || 'vector') + '[' + i + '] must be a finite number', 'BAD_VECTOR');
      }
    }
    return v.length;
  }

  function sameLength(a, b, label) {
    if (a.length !== b.length) {
      fail((label || 'dimension mismatch') + ': ' + a.length + ' vs ' + b.length, 'DIM_MISMATCH');
    }
  }

  function checkMatrix(M, label) {
    if (!Array.isArray(M) || !M.length) fail((label || 'matrix') + ' must be a non-empty 2-D array', 'BAD_MATRIX');
    var cols = checkVector(M[0], (label || 'matrix') + '[0]');
    for (var r = 1; r < M.length; r++) {
      if (checkVector(M[r], (label || 'matrix') + '[' + r + ']') !== cols) {
        fail((label || 'matrix') + ' rows have unequal length', 'BAD_MATRIX');
      }
    }
    return { rows: M.length, cols: cols };
  }

  /* ---------- 向量 ---------- */
  function createVector(n, fill) {
    if (!(n >= 0) || Math.floor(n) !== n) fail('createVector: n must be a non-negative integer', 'BAD_DIM');
    var v = new Array(n);
    var f = fill === undefined ? 0 : fill;
    for (var i = 0; i < n; i++) v[i] = typeof f === 'function' ? f(i) : f;
    return v;
  }

  function dot(a, b) {
    sameLength(a, b, 'dot');
    checkVector(a, 'dot.a');
    var s = 0;
    for (var i = 0; i < a.length; i++) s += a[i] * b[i];
    return s;
  }

  function norm(v) {
    checkVector(v, 'norm');
    var s = 0;
    for (var i = 0; i < v.length; i++) s += v[i] * v[i];
    return Math.sqrt(s);
  }

  function normalize(v) {
    var n = norm(v);
    if (n < EPS) fail('normalize: zero vector cannot be normalized', 'ZERO_VECTOR');
    return v.map(function (x) { return x / n; });
  }

  function scale(v, k) {
    checkVector(v, 'scale');
    return v.map(function (x) { return x * k; });
  }

  function add(a, b) {
    sameLength(a, b, 'add');
    return a.map(function (x, i) { return x + b[i]; });
  }

  function sub(a, b) {
    sameLength(a, b, 'sub');
    return a.map(function (x, i) { return x - b[i]; });
  }

  function distance(a, b) {
    return norm(sub(a, b));
  }

  /* ---------- 矩阵 ---------- */
  function identity(n) {
    if (!(n >= 1) || Math.floor(n) !== n) fail('identity: n must be a positive integer', 'BAD_DIM');
    var M = createVector(n, function () { return createVector(n, 0); });
    for (var i = 0; i < n; i++) M[i][i] = 1;
    return M;
  }

  function transpose(A) {
    var d = checkMatrix(A, 'transpose');
    var T = createVector(d.cols, function () { return createVector(d.rows, 0); });
    for (var i = 0; i < d.rows; i++) for (var j = 0; j < d.cols; j++) T[j][i] = A[i][j];
    return T;
  }

  function multiplyMatrix(A, B) {
    var a = checkMatrix(A, 'multiplyMatrix.A'), b = checkMatrix(B, 'multiplyMatrix.B');
    if (a.cols !== b.rows) fail('multiplyMatrix: inner dimensions ' + a.cols + ' vs ' + b.rows, 'DIM_MISMATCH');
    var out = createVector(a.rows, function () { return createVector(b.cols, 0); });
    for (var i = 0; i < a.rows; i++) {
      for (var j = 0; j < b.cols; j++) {
        var s = 0;
        for (var k = 0; k < a.cols; k++) s += A[i][k] * B[k][j];
        out[i][j] = s;
      }
    }
    return out;
  }

  /* 矩阵 × 向量：M 为 m×n，v 为 n → 结果 m */
  function multiplyVector(M, v) {
    var d = checkMatrix(M, 'multiplyVector.M');
    var n = checkVector(v, 'multiplyVector.v');
    if (d.cols !== n) fail('multiplyVector: cols ' + d.cols + ' vs vector ' + n, 'DIM_MISMATCH');
    var out = new Array(d.rows);
    for (var i = 0; i < d.rows; i++) {
      var s = 0;
      for (var j = 0; j < n; j++) s += M[i][j] * v[j];
      out[i] = s;
    }
    return out;
  }

  /* 把矩阵的每一行当基向量，作用到一个向量上：rows · v → 结果长度 = 行数（观察/投影用） */
  function applyBasis(basis, v) {
    return multiplyVector(basis, v);
  }

  /* ---------- 旋转：Givens 平面旋转 ----------
   * createRotation(n, i, j, theta) 返回 n×n 正交矩阵，只在 (i,j) 平面转 theta。
   * 约定：active rotation，作用在列向量上；R^T R = I，det = 1。
   * 第 i 行：cos·x_i - sin·x_j；第 j 行：sin·x_i + cos·x_j。
   */
  function createRotation(n, i, j, theta) {
    if (!(n >= 2) || Math.floor(n) !== n) fail('createRotation: n must be an integer ≥ 2', 'BAD_DIM');
    if (i === j) fail('createRotation: plane axes must differ', 'BAD_AXES');
    if (i < 0 || j < 0 || i >= n || j >= n) fail('createRotation: axis index out of range', 'BAD_AXES');
    if (typeof theta !== 'number' || !isFinite(theta)) fail('createRotation: theta must be finite radians', 'BAD_ANGLE');
    var R = identity(n), c = Math.cos(theta), s = Math.sin(theta);
    R[i][i] = c; R[i][j] = -s;
    R[j][i] = s; R[j][j] = c;
    return R;
  }

  function rotatePlane(v, i, j, theta) {
    var n = checkVector(v, 'rotatePlane.v');
    if (i === j) fail('rotatePlane: plane axes must differ', 'BAD_AXES');
    if (i < 0 || j < 0 || i >= n || j >= n) fail('rotatePlane: axis index out of range', 'BAD_AXES');
    if (typeof theta !== 'number' || !isFinite(theta)) fail('rotatePlane: theta must be finite radians', 'BAD_ANGLE');
    var out = v.slice(), c = Math.cos(theta), s = Math.sin(theta);
    out[i] = c * v[i] - s * v[j];
    out[j] = s * v[i] + c * v[j];
    return out;
  }

  /* 依次在多个平面旋转：moves = [{i,j,theta}, ...]。后做的在前（等价于 R_k ... R_1 v） */
  function rotatePlanes(v, moves) {
    var out = v.slice();
    for (var k = 0; k < (moves || []).length; k++) {
      out = rotatePlane(out, moves[k].i, moves[k].j, moves[k].theta);
    }
    return out;
  }

  /* ---------- 正交化：Gram-Schmidt，给任意一组向量做标准正交化 ---------- */
  function gramSchmidt(vectors) {
    if (!Array.isArray(vectors) || !vectors.length) fail('gramSchmidt: need at least one vector', 'BAD_VECTOR');
    var basis = [];
    for (var k = 0; k < vectors.length; k++) {
      var u = vectors[k].slice();
      if (checkVector(u, 'gramSchmidt[' + k + ']') === 0) fail('gramSchmidt: empty vector', 'BAD_VECTOR');
      for (var b = 0; b < basis.length; b++) {
        var proj = dot(u, basis[b]);
        for (var i = 0; i < u.length; i++) u[i] -= proj * basis[b][i];
      }
      var n = norm(u);
      if (n < 1e-9) fail('gramSchmidt: vectors are linearly dependent at #' + k, 'DEPENDENT_BASIS');
      basis.push(u.map(function (x) { return x / n; }));
    }
    return basis;
  }

  function isOrthonormal(basis, tol) {
    var t = tol === undefined ? 1e-9 : tol;
    try {
      for (var a = 0; a < basis.length; a++) {
        for (var b = 0; b < basis.length; b++) {
          var d = dot(basis[a], basis[b]);
          var want = a === b ? 1 : 0;
          if (Math.abs(d - want) > t) return false;
        }
      }
      return true;
    } catch (e) { return false; }
  }

  /* ---------- 投影 ---------- */

  /* 正交投影：basis 是 k 个正交归一的观察向量（k ≤ n），v ∈ R^n → 结果 ∈ R^k
   * 等价于把 v 在这组标准正交基上取坐标。若 basis 不是正交归一，抛 DEPENDENT/NOT_ORTHONORMAL。 */
  function projectOrthographic(v, basis, opts) {
    var n = checkVector(v, 'projectOrthographic.v');
    if (!Array.isArray(basis) || !basis.length) fail('projectOrthographic: basis must be a non-empty array', 'BAD_BASIS');
    var k = basis.length;
    for (var b = 0; b < k; b++) {
      if (checkVector(basis[b], 'projectOrthographic.basis[' + b + ']') !== n) {
        fail('projectOrthographic: basis[' + b + '] length must equal vector length ' + n, 'DIM_MISMATCH');
      }
    }
    if (k > n) fail('projectOrthographic: basis size ' + k + ' exceeds ambient dimension ' + n, 'BAD_BASIS');
    if (!isOrthonormal(basis, (opts && opts.tol) || 1e-8)) {
      fail('projectOrthographic: basis must be orthonormal (use gramSchmidt first)', 'NOT_ORTHONORMAL');
    }
    return multiplyVector(basis, v);
  }

  /* 一般线性映射：y = M x + b。M 为 k×n，x ∈ R^n，b 可选（长度 k）。 */
  function projectLinear(v, matrix, bias) {
    var n = checkVector(v, 'projectLinear.v');
    var d = checkMatrix(matrix, 'projectLinear.matrix');
    if (d.cols !== n) fail('projectLinear: matrix cols ' + d.cols + ' vs vector ' + n, 'DIM_MISMATCH');
    var y = multiplyVector(matrix, v);
    if (bias) {
      if (bias.length !== d.rows) fail('projectLinear: bias length must match output rows', 'DIM_MISMATCH');
      y = add(y, bias);
    }
    return y;
  }

  /* 透视投影：把 N 维点（至少 3 维）经相机坐标变换后做透视除法。
   * options: {
   *   eye:     相机位置，长度 n
   *   target:  注视点，长度 n
   *   up:      上方向参考向量，长度 n
   *   fov:     垂直视场角（弧度），默认 PI/3
   *   near:    近平面距离，默认 0.1
   *   aspect:  宽高比，默认 1
   * }
   * 返回 { x, y, depth, visible }：x,y 在视平面（y 向上为正），depth 为沿视线距离。
   * 规则：depth < near（点在相机后/太近）→ visible=false，x/y 置 null，不返回 NaN。
   * 适用于 n ≥ 2 的任意维：只取前三个独立方向（eye→target 方向、up 正交化方向、第三方向）。
   */
  function projectPerspective(v, options) {
    var o = options || {};
    var n = checkVector(v, 'projectPerspective.v');
    var eye = o.eye || createVector(n, 0).map(function (_, i) { return i === n - 1 ? 1 : 0; }); // 默认站在最后一轴上看向原点
    if (eye.length !== n) fail('projectPerspective: eye length ' + eye.length + ' vs ' + n, 'DIM_MISMATCH');
    var target = o.target || createVector(n, 0);
    if (target.length !== n) fail('projectPerspective: target length must equal ' + n, 'DIM_MISMATCH');
    var forward = sub(target, eye);
    var fLen = norm(forward);
    if (fLen < EPS) fail('projectPerspective: eye and target coincide', 'BAD_CAMERA');
    forward = forward.map(function (x) { return x / fLen; });

    var up = o.up || (function () { var u = createVector(n, 0); u[Math.min(1, n - 1)] = 1; return u; })();
    if (up.length !== n) fail('projectPerspective: up length must equal ' + n, 'DIM_MISMATCH');
    /* 上方向：把 up 对 forward 正交化 */
    var upPerp = sub(up, scale(forward, dot(up, forward)));
    var uLen = norm(upPerp);
    if (uLen < 1e-9) fail('projectPerspective: up is parallel to view direction', 'BAD_CAMERA');
    var upUnit = upPerp.map(function (x) { return x / uLen; });
    /* 右方向：3D 用 forward × up（右手系、屏幕 x 向右）；
     * 其余维度取标准基中与 forward、upUnit 线性无关的第一个方向做 Gram-Schmidt。 */
    var rightUnit;
    if (n === 3) {
      var c = [
        forward[1] * upUnit[2] - forward[2] * upUnit[1],
        forward[2] * upUnit[0] - forward[0] * upUnit[2],
        forward[0] * upUnit[1] - forward[1] * upUnit[0]
      ];
      var cLen = norm(c);
      if (cLen < 1e-9) fail('projectPerspective: forward parallel to up', 'BAD_CAMERA');
      rightUnit = c.map(function (x) { return x / cLen; });
    } else {
      rightUnit = null;
      for (var k = 0; k < n && !rightUnit; k++) {
        var cand = createVector(n, 0); cand[k] = 1;
        var w = sub(cand, scale(forward, dot(cand, forward)));
        w = sub(w, scale(upUnit, dot(w, upUnit)));
        var wLen = norm(w);
        if (wLen > 1e-6) rightUnit = w.map(function (x) { return x / wLen; });
      }
      if (!rightUnit) fail('projectPerspective: cannot find a third camera axis', 'BAD_CAMERA');
    }

    var p = sub(v, eye);
    var z = dot(p, forward);            // 沿视线的深度（正 = 在前方）
    var xc = dot(p, rightUnit);         // 相机右方向坐标
    var yc = dot(p, upUnit);            // 相机上方向坐标

    var near = typeof o.near === 'number' ? o.near : 0.1;
    if (z < near) return { x: null, y: null, depth: z, visible: false };

    var fov = typeof o.fov === 'number' ? o.fov : Math.PI / 3;
    if (!(fov > 0) || fov >= Math.PI) fail('projectPerspective: fov must be in (0, PI)', 'BAD_FOV');
    var f = 1 / Math.tan(fov / 2);
    var aspect = typeof o.aspect === 'number' && o.aspect > 0 ? o.aspect : 1;
    return {
      x: (f / aspect) * (xc / z),
      y: f * (yc / z),
      depth: z,
      visible: true
    };
  }

  /* ---------- 曲线采样与几何辅助 ---------- */

  /* sampleCurve(curve, options)
   * curve: { eval(t) -> number[] } 或直接是 function(t) -> number[]
   * options: { tMin, tMax, samples, closed }，默认 tMin=0, tMax=2π, samples=241
   * 返回 { ts: number[], points: number[][] }。任何 NaN/Infinity 点会被跳过但保留 ts 对齐（用 null 占位），
   * 这样投影时可以逐点对齐而不丢索引。 */
  function sampleCurve(curve, options) {
    var o = options || {};
    var fn = typeof curve === 'function' ? curve : (curve && curve.eval);
    if (typeof fn !== 'function') fail('sampleCurve: curve must be a function or {eval(t)}', 'BAD_CURVE');
    var tMin = typeof o.tMin === 'number' ? o.tMin : 0;
    var tMax = typeof o.tMax === 'number' ? o.tMax : Math.PI * 2;
    var samples = o.samples === undefined ? 241 : o.samples;
    if (!(samples >= 2) || Math.floor(samples) !== samples) fail('sampleCurve: samples must be an integer ≥ 2', 'BAD_SAMPLES');
    var ts = new Array(samples), points = new Array(samples);
    for (var k = 0; k < samples; k++) {
      var t = tMin + (tMax - tMin) * (k / (samples - 1));
      ts[k] = t;
      var p = fn(t);
      if (!Array.isArray(p) || !p.length) { points[k] = null; continue; }
      var ok = true;
      for (var i = 0; i < p.length; i++) if (typeof p[i] !== 'number' || !isFinite(p[i])) { ok = false; break; }
      points[k] = ok ? p.slice() : null;
    }
    return { ts: ts, points: points };
  }

  /* 给一组采样点，用给定投影函数得到同长度的结果（null 透传）。 */
  function projectSamples(points, fn) {
    return points.map(function (p) { return p ? fn(p) : null; });
  }

  /* 多边形（投影后闭合曲线）有向面积，用于检查投影退化等性质 */
  function pathArea(points) {
    var pts = points.filter(function (p) { return p && p.length >= 2 && isFinite(p[0]) && isFinite(p[1]); });
    if (pts.length < 3) return 0;
    var s = 0;
    for (var i = 0; i < pts.length; i++) {
      var a = pts[i], b = pts[(i + 1) % pts.length];
      s += a[0] * b[1] - b[0] * a[1];
    }
    return s / 2;
  }

  return {
    version: '0.1.0',
    // 向量
    createVector: createVector, dot: dot, norm: norm, normalize: normalize,
    scale: scale, add: add, sub: sub, distance: distance,
    // 矩阵
    identity: identity, transpose: transpose, multiplyMatrix: multiplyMatrix, multiplyVector: multiplyVector,
    // 旋转
    createRotation: createRotation, rotatePlane: rotatePlane, rotatePlanes: rotatePlanes,
    // 正交化
    gramSchmidt: gramSchmidt, isOrthonormal: isOrthonormal,
    // 投影
    projectOrthographic: projectOrthographic, projectLinear: projectLinear, projectPerspective: projectPerspective,
    // 曲线
    sampleCurve: sampleCurve, projectSamples: projectSamples, pathArea: pathArea
  };
});
