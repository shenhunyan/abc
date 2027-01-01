/* fourier.js — 平面闭合轮廓的实傅里叶分析 + 高维提升（无 DOM，Node / 浏览器通用）
 *
 * 用于 ABC-03 实验 H（D10）：一条平面傅里叶曲线 γ(t)=c0+Σ(a_k cos 2πkt + b_k sin 2πkt)
 * 可以看成高维曲线 Γ(t) = (v_1(t), …, v_K(t)) ∈ R^{2K} 在对角观察平面上的正交投影（乘 √K）。
 * 其中每个谐波 v_k(t) = a_k cos(2πkt) + b_k sin(2πkt) 占自己独立的二维坐标平面。
 *
 * 约定：采样点 [[x,y], …]，均匀覆盖一个周期 [0,1)；角度/相位用圈数 u∈[0,1)；
 * 实级数：x(u) = c0x + Σ (ax_k cos(2πku) + bx_k sin(2πku))，y(u) 同理。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Fourier = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var TAU = Math.PI * 2;

  function fail(msg, code) { var e = new Error(msg); e.code = code || 'FOURIER_ERROR'; throw e; }

  /* ---------- 轮廓形状（参数 u∈[0,1) 沿轮廓一周，均匀参数） ---------- */
  var SQ = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  var TRI = [[0, 1],
    [Math.cos(7 * Math.PI / 6), Math.sin(7 * Math.PI / 6)],
    [Math.cos(11 * Math.PI / 6), Math.sin(11 * Math.PI / 6)]];
  var STAR = (function () {
    var v = [];
    for (var i = 0; i < 5; i++) {
      var a1 = Math.PI / 2 + i * TAU / 5, a2 = a1 + Math.PI / 5;
      v.push([Math.cos(a1), Math.sin(a1)], [0.45 * Math.cos(a2), 0.45 * Math.sin(a2)]);
    }
    return v;
  })();

  function seg(poly, u) {
    var n = poly.length;
    var x = ((u % 1) + 1) % 1 * n;
    var k = Math.floor(x), f = x - k;
    k = ((k % n) + n) % n;
    var a = poly[k], b = poly[(k + 1) % n];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  }

  var SHAPES = {
    circle: function (u) { var a = u * TAU; return [Math.cos(a), Math.sin(a)]; },
    square: function (u) { return seg(SQ, u); },
    triangle: function (u) { return seg(TRI, u); },
    star: function (u) { return seg(STAR, u); },
    heart: function (u) {
      var a = u * TAU, s = Math.sin(a);
      return [16 * s * s * s / 17,
        (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17];
    },
    /* 同一个正方形、另一种参数化：按角度匀速走，坐标在 4 个角处跳变（方波）。
     * 它的谐波按 1/k 衰减（上面的逐边匀速版按 1/k² 衰减）→ 部分和会出现 Gibbs 过冲。 */
    squarejump: function (u) {
      var a = u * TAU;
      return [Math.cos(a) >= 0 ? 1 : -1, Math.sin(a) >= 0 ? 1 : -1];
    }
  };
  var SHAPE_NAMES = ['circle', 'square', 'triangle', 'star', 'heart', 'squarejump'];
  var SHAPE_ZH = { circle: '圆', square: '正方形（逐边匀速）', triangle: '三角形', star: '五角星', heart: '心形', squarejump: '正方形（按角匀速·方波）' };

  function shape(name, N) {
    if (!SHAPES[name]) fail('shape: unknown shape ' + name, 'BAD_SHAPE');
    var n = N || 360;
    if (!(n >= 4) || Math.floor(n) !== n) fail('shape: N must be an integer ≥ 4', 'BAD_SAMPLES');
    // 方波版在 u=0, 1/4, 1/2, 3/4 处坐标有跳变；采样整体错开半步，避免正好落在跳变点上
    var off = name === 'squarejump' ? 0.5 : 0;
    var out = [];
    for (var i = 0; i < n; i++) out.push(SHAPES[name]((i + off) / n));
    return out;
  }

  /* ---------- 实离散傅里叶分析（一个周期 N 个等距采样） ----------
   * 对 k = 1..K（K ≤ floor((N−1)/2)，不含 Nyquist 项）：
   *   a_k = (2/N) Σ p_n cos(2πkn/N)， b_k = (2/N) Σ p_n sin(2πkn/N)
   * energy_k = (|a_k|² + |b_k|²)/2 = 该谐波对 mean|p|² 的贡献；amp = sqrt(energy_k)。
   * 若 N 为偶数，Nyquist 项（k = N/2）未计入，Parseval 会有小于 |c|² 的缺口（本模块 tests 会如实测）。 */
  function analyze(points, maxK) {
    if (!Array.isArray(points) || points.length < 4) fail('analyze: need at least 4 points', 'BAD_POINTS');
    var N = points.length;
    for (var t = 0; t < N; t++) {
      if (!Array.isArray(points[t]) || points[t].length < 2 || !isFinite(points[t][0]) || !isFinite(points[t][1])) {
        fail('analyze: points[' + t + '] must be a finite [x,y]', 'BAD_POINTS');
      }
    }
    var lim = Math.floor((N - 1) / 2);
    var K = maxK === undefined ? Math.min(12, lim) : Math.min(maxK, lim);
    if (!(K >= 1)) fail('analyze: maxK must be ≥ 1', 'BAD_K');
    var c0 = [0, 0];
    for (var n = 0; n < N; n++) { c0[0] += points[n][0] / N; c0[1] += points[n][1] / N; }
    var terms = [];
    for (var k = 1; k <= K; k++) {
      var ax = 0, bx = 0, ay = 0, by = 0;
      for (var j = 0; j < N; j++) {
        var ang = TAU * k * j / N, c = Math.cos(ang), s = Math.sin(ang);
        ax += points[j][0] * c; bx += points[j][0] * s;
        ay += points[j][1] * c; by += points[j][1] * s;
      }
      ax *= 2 / N; bx *= 2 / N; ay *= 2 / N; by *= 2 / N;
      var e = 0.5 * (ax * ax + bx * bx + ay * ay + by * by);
      terms.push({ k: k, a: [ax, ay], b: [bx, by], energy: e, amp: Math.sqrt(e) });
    }
    return { N: N, maxK: K, c0: c0, terms: terms };
  }

  /* 选取参与重建的谐波：mode='energy' 取能量最大的 K 项；mode='order' 取 k=1..K。返回按 k 升序的副本 */
  function select(analysis, K, mode) {
    var list = analysis.terms.slice();
    if (mode !== 'order') {
      list.sort(function (p, q) { return q.energy - p.energy; });
      list = list.slice(0, Math.max(0, Math.min(K, list.length)));
    } else {
      list = list.filter(function (t) { return t.k <= K; });
    }
    list.sort(function (p, q) { return p.k - q.k; });
    return list;
  }

  /* 部分和 γ_K(u)，u∈[0,1) → [x,y] */
  function evaluate(analysis, terms, u) {
    var x = analysis.c0[0], y = analysis.c0[1];
    for (var i = 0; i < terms.length; i++) {
      var tm = terms[i], ang = TAU * tm.k * u, c = Math.cos(ang), s = Math.sin(ang);
      x += tm.a[0] * c + tm.b[0] * s;
      y += tm.a[1] * c + tm.b[1] * s;
    }
    return [x, y];
  }

  /* 高维来源 Γ(u) = (v_1(u), …, v_K(u)) ∈ R^{2K}：每个谐波向量占自己独立的二维坐标平面 */
  function lift(analysis, terms, u) {
    var out = new Array(2 * terms.length);
    for (var i = 0; i < terms.length; i++) {
      var tm = terms[i], ang = TAU * tm.k * u, c = Math.cos(ang), s = Math.sin(ang);
      out[2 * i] = tm.a[0] * c + tm.b[0] * s;
      out[2 * i + 1] = tm.a[1] * c + tm.b[1] * s;
    }
    return out;
  }

  /* 对角观察平面的标准正交基：b1=(1,0,1,0,…)/√K，b2=(0,1,0,1,…)/√K */
  function diagonalBasis(K) {
    if (!(K >= 1) || Math.floor(K) !== K) fail('diagonalBasis: K must be a positive integer', 'BAD_K');
    var s = 1 / Math.sqrt(K), b1 = new Array(2 * K), b2 = new Array(2 * K);
    for (var j = 0; j < K; j++) {
      b1[2 * j] = s; b1[2 * j + 1] = 0;
      b2[2 * j] = 0; b2[2 * j + 1] = s;
    }
    return [b1, b2];
  }

  function meanSquare(points) {
    var s = 0;
    for (var i = 0; i < points.length; i++) s += points[i][0] * points[i][0] + points[i][1] * points[i][1];
    return s / points.length;
  }

  /* 点到闭合折线的最短距离（点到线段，不是到最近采样点） */
  function polylineDistance(p, closedPts) {
    var m = Infinity, n = closedPts.length;
    for (var i = 0; i < n; i++) {
      var a = closedPts[i], b = closedPts[(i + 1) % n];
      var vx = b[0] - a[0], vy = b[1] - a[1];
      var wx = p[0] - a[0], wy = p[1] - a[1];
      var vv = vx * vx + vy * vy;
      var t = vv > 0 ? Math.max(0, Math.min(1, (wx * vx + wy * vy) / vv)) : 0;
      var dx = wx - t * vx, dy = wy - t * vy;
      var d = dx * dx + dy * dy;
      if (d < m) m = d;
    }
    return Math.sqrt(m);
  }

  /* 一组点（部分和）到目标闭合折线的最大偏差 */
  function maxDeviation(pts, targetClosed) {
    var mx = 0;
    for (var i = 0; i < pts.length; i++) {
      var d = polylineDistance(pts[i], targetClosed);
      if (d > mx) mx = d;
    }
    return mx;
  }

  function energyOf(terms) {
    var s = 0;
    for (var i = 0; i < terms.length; i++) s += terms[i].energy;
    return s;
  }

  return {
    version: '0.1.0',
    shapeNames: SHAPE_NAMES,
    shapeZh: SHAPE_ZH,
    shape: shape,
    analyze: analyze,
    select: select,
    evaluate: evaluate,
    lift: lift,
    diagonalBasis: diagonalBasis,
    meanSquare: meanSquare,
    polylineDistance: polylineDistance,
    maxDeviation: maxDeviation,
    energyOf: energyOf
  };
});
