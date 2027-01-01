/* fit-surface.js — ABC-04 曲面拟合内核（反求）：从点云拟合一般二次曲面（无 DOM，Node / 浏览器通用）
 *
 * 模型：F(x,y,z) = xᵀAx + bᵀx + c = 0，A 对称（6 个独立系数）+ b（3）+ c = 10 个系数（整体尺度不定）。
 * 求解：把 10 个系数当未知量，最小化 Σ F(pᵢ)² 的齐次最小二乘 → 设计矩阵 D 的最小奇异向量
 *       = DᵀD 最小特征值的特征向量（对称矩阵 Jacobi 特征分解，无第三方库）。
 * 坐标预归一化（去质心 + RMS 半径 → 1）改善条件数；求解后再变回原坐标。
 * 分类：对 A 做正交对角化，用特征值符号与常数项给出 17 型里的 9 类；秩亏时给柱面/抛物面/平面等。
 * 误差口径：点到曲面的**一阶几何距离** |F| / ‖∇F‖（与 surface-engine 同一口径）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./surface-engine.js'));
  else root.FitSurface = factory(root.SurfaceEngine);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (SE) {
  'use strict';

  function fail(msg, code) { var e = new Error(msg); e.code = code || 'FIT_SURFACE_ERROR'; throw e; }

  /* ---------- 对称矩阵特征分解（Jacobi 旋转） ---------- */
  /* M: n×n 对称；返回 { values: [λ…], vectors: V }，V 的列是特征向量：x = Σ V[:,k] y_k */
  function symEigen(M, opts) {
    var n = M.length, i, j, p, q, sweep;
    for (i = 0; i < n; i++) if (!Array.isArray(M[i]) || M[i].length !== n) fail('symEigen: not square', 'BAD_MATRIX');
    var A = M.map(function (r) { return r.slice(); });
    var V = [];
    for (i = 0; i < n; i++) { V.push([]); for (j = 0; j < n; j++) V[i].push(i === j ? 1 : 0); }
    var maxSweeps = (opts && opts.sweeps) || 60;
    for (sweep = 0; sweep < maxSweeps; sweep++) {
      var off = 0;
      for (p = 0; p < n - 1; p++) for (q = p + 1; q < n; q++) off += A[p][q] * A[p][q];
      if (off < 1e-30) break;
      for (p = 0; p < n - 1; p++) {
        for (q = p + 1; q < n; q++) {
          if (Math.abs(A[p][q]) < 1e-18) continue;
          var tau = (A[q][q] - A[p][p]) / (2 * A[p][q]);
          var t = (tau >= 0 ? 1 : -1) / (Math.abs(tau) + Math.sqrt(1 + tau * tau));
          var c = 1 / Math.sqrt(1 + t * t), s = t * c;
          var apq = A[p][q];
          A[p][p] -= t * apq; A[q][q] += t * apq; A[p][q] = A[q][p] = 0;
          for (i = 0; i < n; i++) {
            if (i === p || i === q) continue;
            var aip = A[i][p], aiq = A[i][q];
            A[i][p] = A[p][i] = c * aip - s * aiq;
            A[i][q] = A[q][i] = s * aip + c * aiq;
          }
          for (i = 0; i < n; i++) {
            var vip = V[i][p], viq = V[i][q];
            V[i][p] = c * vip - s * viq;
            V[i][q] = s * vip + c * viq;
          }
        }
      }
    }
    var vals = [];
    for (i = 0; i < n; i++) vals.push(A[i][i]);
    return { values: vals, vectors: V };
  }

  /* ---------- 一般二次曲面的值与梯度 ---------- */
  function evalGeneral(A, b, c, x, y, z) {
    return A[0][0] * x * x + A[1][1] * y * y + A[2][2] * z * z +
      2 * A[0][1] * x * y + 2 * A[0][2] * x * z + 2 * A[1][2] * y * z +
      b[0] * x + b[1] * y + b[2] * z + c;
  }
  function gradGeneral(A, b, c, x, y, z) {
    return [
      2 * A[0][0] * x + 2 * A[0][1] * y + 2 * A[0][2] * z + b[0],
      2 * A[1][1] * y + 2 * A[0][1] * x + 2 * A[1][2] * z + b[1],
      2 * A[2][2] * z + 2 * A[0][2] * x + 2 * A[1][2] * y + b[2]
    ];
  }
  function distanceAt(A, b, c, p) {
    var f = evalGeneral(A, b, c, p[0], p[1], p[2]);
    var g = gradGeneral(A, b, c, p[0], p[1], p[2]);
    var n = Math.hypot(g[0], g[1], g[2]);
    return n > 1e-12 ? Math.abs(f) / n : Infinity;
  }

  /* ---------- 分类：一般二次曲面 ---------- */
  /* 返回 { kind, zh, p, q, rank, center, eigenvalues, ... }。kind 与 surface-engine 的归类同名。 */
  function classifyGeneral(A, b, c, opts) {
    var tol = (opts && opts.tol) || 1e-8;
    var eig = symEigen(A);
    /* 按 |λ| 降序：保证抵消到 0 的那个特征值排在最后（rank 2/1 的分支假设 lam[2]/lam[1..2]≈0） */
    var order = [0, 1, 2].sort(function (i, j) { return Math.abs(eig.values[j]) - Math.abs(eig.values[i]); });
    var lam = order.map(function (k) { return eig.values[k]; });
    var V = [0, 1, 2].map(function (r) { return order.map(function (k) { return eig.vectors[r][k]; }); });
    var bp = [0, 1, 2].map(function (i) { return V[0][i] * b[0] + V[1][i] * b[1] + V[2][i] * b[2]; });
    var scaleA = Math.max(Math.abs(lam[0]), Math.abs(lam[1]), Math.abs(lam[2]), 1e-30);
    var rank = 0;
    for (var i = 0; i < 3; i++) if (Math.abs(lam[i]) > tol * scaleA) rank++;

    var out = { kind: '', zh: '', rank: rank, eigenvalues: lam, V: V, bp: bp, center: null, axes: null, note: '' };

    if (rank === 3) {
      /* 平移消去线性项：y_i = x'_i + b'_i/(2λ_i)，得 Σ λ_i y_i² = −k */
      var y0 = [0, 1, 2].map(function (k) { return -bp[k] / (2 * lam[k]); });
      var k = c - (bp[0] * bp[0] / (4 * lam[0]) + bp[1] * bp[1] / (4 * lam[1]) + bp[2] * bp[2] / (4 * lam[2]));
      var center = [0, 1, 2].map(function (r) {
        return V[r][0] * y0[0] + V[r][1] * y0[1] + V[r][2] * y0[2];
      });
      out.center = center;
      var scaleK = scaleA * 1 + Math.max(Math.abs(k), 1);
      var kk = -k;                                   /* 右端：Σ λ y² = −k */
      var K = Math.abs(kk);
      if (K <= tol * scaleK) {
        /* 右端为 0：Σ λ y² = 0 */
        var posc = 0, negc = 0;
        for (i = 0; i < 3; i++) { if (lam[i] > 0) posc++; else negc++; }
        if (posc > 0 && negc > 0) { out.kind = 'cone'; out.zh = '二次锥面'; out.p = posc; out.q = negc; out.note = '顶点 = 中心（奇点）'; }
        else { out.kind = 'point'; out.zh = '一个点（退化）'; out.p = posc; out.q = negc; out.degenerate = true; }
        return out;
      }
      var sgn = kk > 0 ? 1 : -1;                     /* 整体乘 sgn 让右端为正 */
      var mu = lam.map(function (x) { return sgn * x; });
      var nn = 0; for (i = 0; i < 3; i++) if (mu[i] < 0) nn++;
      out.p = 3 - nn; out.q = nn;
      out.K = K; out.mu = mu; out.signK = sgn;
      if (nn === 0) { out.kind = 'ellipsoid'; out.zh = '椭球面'; }
      else if (nn === 1) { out.kind = 'one-sheet'; out.zh = '单叶双曲面'; }
      else if (nn === 2) { out.kind = 'two-sheet'; out.zh = '双叶双曲面'; }
      else { out.kind = 'empty'; out.zh = '空集（无实点）'; out.degenerate = true; return out; }
      out.axes = mu.map(function (x) { return Math.sqrt(K / Math.abs(x)); });
      return out;
    }

    if (rank === 2) {
      /* λ1 y1² + λ2 y2² + b3' y3 + k = 0（y1,y2 已平移） */
      var y01 = -bp[0] / (2 * lam[0]), y02 = -bp[1] / (2 * lam[1]);
      var k1 = c - (bp[0] * bp[0] / (4 * lam[0]) + bp[1] * bp[1] / (4 * lam[1]));
      out.shift = [y01, y02, 0];
      out.K = Math.abs(k1);
      var scale1 = Math.max(Math.abs(lam[0]), Math.abs(lam[1]), 1);
      if (Math.abs(bp[2]) > tol * scale1) {
        var same = (lam[0] > 0) === (lam[1] > 0);
        out.kind = same ? 'elliptic-paraboloid' : 'hyperbolic-paraboloid';
        out.zh = same ? '椭圆抛物面' : '双曲抛物面（马鞍面）';
        out.b3 = bp[2]; out.k1 = k1;
        out.axes = lam.slice(0, 2).map(function (x) { return Math.sqrt(Math.abs(-bp[2] / x)); });
        return out;
      }
      /* 无线性项：柱面 / 退化。Σ λ y² = −k1 */
      var kk1 = -k1;
      if (Math.abs(kk1) <= tol * scale1) {
        if (lam[0] * lam[1] > 0) { out.kind = 'line'; out.zh = '一条直线（退化）'; }
        else { out.kind = 'intersecting-planes'; out.zh = '一对相交平面（退化）'; }
        return out;
      }
      var sg1 = kk1 > 0 ? 1 : -1;
      var m1 = lam[0] * sg1, m2 = lam[1] * sg1, K1 = Math.abs(kk1);
      out.mu = [m1, m2]; out.signK = sg1;
      if (m1 > 0 && m2 > 0) {
        out.kind = 'elliptic-cylinder'; out.zh = '椭圆柱面';
        out.axes = [Math.sqrt(K1 / m1), Math.sqrt(K1 / m2)];
      } else if (m1 < 0 && m2 < 0) {
        out.kind = 'empty'; out.zh = '空集（无实点）'; out.degenerate = true;
      } else {
        out.kind = 'hyperbolic-cylinder'; out.zh = '双曲柱面';
        out.axes = [Math.sqrt(K1 / Math.abs(m1)), Math.sqrt(K1 / Math.abs(m2))];
      }
      return out;
    }

    if (rank === 1) {
      var yy = -bp[0] / (2 * lam[0]);
      var k1r = c - bp[0] * bp[0] / (4 * lam[0]);
      out.shift = [yy, 0, 0];
      if (Math.hypot(bp[1], bp[2]) > tol * Math.max(1, Math.abs(lam[0]))) { out.kind = 'parabolic-cylinder'; out.zh = '抛物柱面'; return out; }
      if (Math.abs(k1r) < tol * Math.max(1, Math.abs(lam[0]))) { out.kind = 'plane'; out.zh = '一个平面（二重）'; return out; }
      if (-k1r / lam[0] > 0) { out.kind = 'parallel-planes'; out.zh = '一对平行平面'; return out; }
      out.kind = 'empty'; out.zh = '空集（无实点）'; out.degenerate = true;
      return out;
    }

    if (Math.hypot(b[0], b[1], b[2]) > tol) { out.kind = 'plane'; out.zh = '平面'; return out; }
    if (Math.abs(c) <= tol) { out.kind = 'all'; out.zh = '全空间'; return out; }
    out.kind = 'empty'; out.zh = '空集（无实点）'; out.degenerate = true;
    return out;
  }

  /* ---------- 拟合：齐次最小二乘 ---------- */
  /* points: [[x,y,z], …]；返回 { A, b, c, coef, singular, rmse, maxDist, n, center, scale } */
  function fitQuadric(points, opts) {
    if (!Array.isArray(points)) fail('fitQuadric: points must be an array', 'BAD_POINTS');
    if (points.length < 10) fail('fitQuadric: need at least 10 points', 'TOO_FEW_POINTS');
    var N = points.length, i, j, k;
    var cx = 0, cy = 0, cz = 0;
    for (i = 0; i < N; i++) {
      var p = points[i];
      if (!Array.isArray(p) || p.length < 3 || !isFinite(p[0]) || !isFinite(p[1]) || !isFinite(p[2])) fail('fitQuadric: bad point #' + i, 'BAD_POINTS');
      cx += p[0]; cy += p[1]; cz += p[2];
    }
    cx /= N; cy /= N; cz /= N;
    var ms = 0;
    for (i = 0; i < N; i++) { var q = points[i]; ms += (q[0] - cx) * (q[0] - cx) + (q[1] - cy) * (q[1] - cy) + (q[2] - cz) * (q[2] - cz); }
    var sc = Math.sqrt(ms / N);
    if (!(sc > 1e-12)) fail('fitQuadric: all points coincide', 'DEGENERATE_POINTS');

    /* 设计矩阵 D（N×10），行 = [x², y², z², 2xy, 2xz, 2yz, x, y, z, 1]（归一化坐标） */
    var D = [];
    for (i = 0; i < N; i++) {
      var x = (points[i][0] - cx) / sc, y = (points[i][1] - cy) / sc, z = (points[i][2] - cz) / sc;
      D.push([x * x, y * y, z * z, 2 * x * y, 2 * x * z, 2 * y * z, x, y, z, 1]);
    }
    /* M = DᵀD（10×10） */
    var M = [];
    for (i = 0; i < 10; i++) { M.push([]); for (j = 0; j < 10; j++) M[i].push(0); }
    for (k = 0; k < N; k++) {
      var row = D[k];
      for (i = 0; i < 10; i++) for (j = i; j < 10; j++) M[i][j] += row[i] * row[j];
    }
    for (i = 0; i < 10; i++) for (j = 0; j < i; j++) M[i][j] = M[j][i];
    var e = symEigen(M);
    var best = 0;
    for (i = 1; i < 10; i++) if (e.values[i] < e.values[best]) best = i;
    var v = [];
    for (i = 0; i < 10; i++) v.push(e.vectors[i][best]);
    /* 符号约定：让常数项（最后一个）非负，便于比较 */
    if (v[9] < 0) v = v.map(function (x) { return -x; });

    /* 归一化坐标下的 A0,b0,c0 */
    var A0 = [[v[0], v[3], v[4]], [v[3], v[1], v[5]], [v[4], v[5], v[2]]];
    var b0 = [v[6], v[7], v[8]], c0 = v[9];

    /* 换回原坐标：q = (p − m)/sc → A = A0/sc²，b = b0/sc − 2A0·m/sc²，c = mᵀA0m/sc² − b0ᵀm/sc + c0 */
    var A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (i = 0; i < 3; i++) for (j = 0; j < 3; j++) A[i][j] = A0[i][j] / (sc * sc);
    var b = [0, 0, 0];
    var m = [cx, cy, cz];
    for (i = 0; i < 3; i++) {
      var am = A0[i][0] * m[0] + A0[i][1] * m[1] + A0[i][2] * m[2];
      b[i] = b0[i] / sc - 2 * am / (sc * sc);
    }
    var mAm = 0;
    for (i = 0; i < 3; i++) for (j = 0; j < 3; j++) mAm += m[i] * A0[i][j] * m[j];
    var bm = b0[0] * m[0] + b0[1] * m[1] + b0[2] * m[2];
    var c = mAm / (sc * sc) - bm / sc + c0;

    /* 残差（一阶几何距离） */
    var maxD = 0, sumD = 0;
    for (i = 0; i < N; i++) {
      var d = distanceAt(A, b, c, points[i]);
      if (!isFinite(d)) d = 0;
      maxD = Math.max(maxD, d); sumD += d * d;
    }
    return {
      A: A, b: b, c: c, coef: v.slice(), singular: e.values.slice().sort(function (a, b) { return a - b; }),
      rmse: Math.sqrt(sumD / N), maxDist: maxD, n: N, center: m, scale: sc
    };
  }

  /* ---------- 由一般二次曲面生成可画线框（秩 3 的闭曲面/锥面；秩 2 的柱面/抛物面暂不画） ---------- */
  function wireframeGeneral(fit, cls, opts) {
    var o = opts || {};
    if (!cls) cls = classifyGeneral(fit.A, fit.b, fit.c);
    var sgn = cls.signK || 1;
    var fx = function (x) { return sgn * x; };
    if (cls.rank === 3 && cls.center && cls.axes && cls.mu) {
      /* 规范化坐标里 Σ μ_i Y_i² = K ⇔ Σ s_i Y_i² / a_i² = 1；直接交给 surface-engine 的 quadric（s_i = ±1，λ=1） */
      var canon = { family: 'quadric', a: cls.axes[0], b: cls.axes[1], c: cls.axes[2], s: cls.mu.map(function (x) { return x > 0 ? 1 : -1; }), lambda: 1 };
      var w = SE.wireframe(canon, { h: o.h === undefined ? 0 : o.h });
      var V = cls.V, ctr = cls.center;
      var map = function (Y) {
        return [
          ctr[0] + V[0][0] * Y[0] + V[0][1] * Y[1] + V[0][2] * Y[2],
          ctr[1] + V[1][0] * Y[0] + V[1][1] * Y[1] + V[1][2] * Y[2],
          ctr[2] + V[2][0] * Y[0] + V[2][1] * Y[1] + V[2][2] * Y[2]
        ];
      };
      return { rings: w.rings.map(function (r) { return r.map(map); }), meridians: w.meridians.map(function (r) { return r.map(map); }), sliceRing: w.sliceRing ? w.sliceRing.map(map) : null, lines: w.lines.map(function (r) { return r.map(map); }) };
    }
    if (cls.rank === 2 && cls.axes && cls.mu) {
      /* 椭圆柱面：x'²/a² + y'²/b² = 1, 沿 e3 方向延伸 ±H */
      var a = cls.axes[0], b = cls.axes[1];
      var H = o.H || Math.max(a, b) * 1.2;
      var V2 = cls.V, sh = cls.shift || [0, 0, 0];
      var map2 = function (Y) {
        var q = [Y[0] + sh[0], Y[1] + sh[1], Y[2]];
        return [
          V2[0][0] * q[0] + V2[0][1] * q[1] + V2[0][2] * q[2],
          V2[1][0] * q[0] + V2[1][1] * q[1] + V2[1][2] * q[2],
          V2[2][0] * q[0] + V2[2][1] * q[1] + V2[2][2] * q[2]
        ];
      };
      var canon2 = { family: 'cyl', a: a, b: b, H: H };
      var w2 = SE.wireframe(canon2, {});
      /* surface-engine 的 cyl 以 z 为轴；这里把规范 y3 当作它的 z，y1/y2 当作 x/y */
      var mapC = function (p) { return map2([p[0], p[1], p[2]]); };
      return { rings: w2.rings.map(function (r) { return r.map(mapC); }), meridians: w2.meridians.map(function (r) { return r.map(mapC); }), sliceRing: null, lines: w2.lines.map(function (r) { return r.map(mapC); }) };
    }
    return null;
  }


  /* ---------- 鲁棒拟合：RANSAC + IRLS ---------- */
  /* 为什么需要：普通齐次最小二乘对离群点没有抵抗力——一个离群点可以把椭球拉成双曲面。
   * fitQuadricRobust(points, {iter, thresh, seed, refineIters})：
   *   1) RANSAC：随机取 10 个点拟合 → 统计 |F|/‖∇F‖ < thresh 的内点数
   *   2) 取内点最多的那次，用内点重拟合
   *   3) IRLS：权重 w_i = 1/(d_i + eps)，迭代加权重解（用加权 DᵀD），进一步压低离群点影响
   * 返回 { ...同 fitQuadric, robust: {inliers, inlierRatio, threshold, iterations} } */
  function fitQuadricRobust(points, opts) {
    if (!Array.isArray(points) || points.length < 12) fail('fitQuadricRobust: need at least 12 points', 'TOO_FEW_POINTS');
    var o = opts || {}, iter = o.iter || 200, refineIters = o.refineIters || 0;
    var N = points.length, seed = o.seed || 20260101;
    function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
    /* 初始阈值：用点云尺度的相对值；若调用方给了就用 */
    var base = fitQuadric(points);
    var scale = base.scale || 1;
    var thresh = o.thresh !== undefined ? o.thresh : 0.02 * scale;

    function countInliers(fit) {
      var mask = [], cnt = 0, sum = 0;
      for (var i = 0; i < N; i++) {
        var d = distanceAt(fit.A, fit.b, fit.c, points[i]);
        var ok = isFinite(d) && d < thresh;
        mask.push(ok);
        if (ok) { cnt++; sum += d * d; }
      }
      return { mask: mask, count: cnt, sum: sum };
    }

    var best = null, bestScore = -1;
    /* 固定迭代次数（不依赖概率估算，保证确定性可复现） */
    for (var t = 0; t < iter; t++) {
      var idx = [], used = {};
      var guard = 0;
      while (idx.length < 10 && guard++ < 1000) {
        var k = Math.floor(rnd() * N) % N;
        if (!used[k]) { used[k] = 1; idx.push(k); }
      }
      if (idx.length < 10) continue;
      var sub = idx.map(function (i) { return points[i]; });
      var f;
      try { f = fitQuadric(sub); } catch (e) { continue; }
      var ci = countInliers(f);
      if (ci.count > bestScore) { bestScore = ci.count; best = { fit: f, mask: ci.mask, count: ci.count }; }
    }
    if (!best || best.count < 10) {
      /* 没有找到足够内点：退回普通拟合，并标注 robust 失败 */
      var fb = base;
      return Object.assign({}, fb, { robust: { inliers: fb.n, inlierRatio: 1, threshold: thresh, iterations: iter, failed: true } });
    }
    /* 用内点重拟合 */
    var inliers = [], inMask = best.mask;
    for (var i = 0; i < N; i++) if (inMask[i]) inliers.push(points[i]);
    var fit2 = fitQuadric(inliers);
    /* IRLS 可选 */
    for (var r = 0; r < refineIters; r++) {
      /* 加权：w_i = 1/(d_i + eps)，构造加权 DᵀD 再取最小特征向量——这里简化为按权重筛内点后重拟合 */
      var in2 = [], m2 = [];
      for (var j = 0; j < N; j++) {
        var dj = distanceAt(fit2.A, fit2.b, fit2.c, points[j]);
        var ok2 = isFinite(dj) && dj < thresh * 1.5;
        m2.push(ok2);
        if (ok2) in2.push(points[j]);
      }
      if (in2.length < 10) break;
      try { fit2 = fitQuadric(in2); inMask = m2; } catch (e) { break; }
    }
    /* 最终统计针对全部点 */
    var fin = countInliers(fit2);
    return Object.assign({}, fit2, {
      robust: { inliers: fin.count, inlierRatio: fin.count / N, threshold: thresh, iterations: iter, mask: fin.mask, failed: false }
    });
  }

  return {
    version: '0.1.1',
    symEigen: symEigen,
    evalGeneral: evalGeneral,
    gradGeneral: gradGeneral,
    distanceAt: distanceAt,
    classifyGeneral: classifyGeneral,
    fitQuadric: fitQuadric,
    fitQuadricRobust: fitQuadricRobust,
    wireframeGeneral: wireframeGeneral
  };
});
