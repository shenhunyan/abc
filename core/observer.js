/* observer.js — 观察方向搜索：在角度参数空间里对「目标函数」做网格扫描 + 局部细化（无 DOM）
 *
 * 用于 ABC-03 实验 I（D12）：自动寻找最有信息量的观察方向。
 * 「信息量」没有唯一定义——这里不发明唯一答案，而是把目标函数交给使用者选：
 *   area      投影面积（|有向面积|，卷绕数会被重复计入）
 *   variance  投影点云的方差（对中心化的均方距离）
 *   sep       分离度：相隔至少 GAP 个采样的两个点，投影后距离的最小值
 *   crossings 投影折线的自交点数
 *
 * 对象（都用 360 个等距采样、不含重复端点）：
 *   harmonic4d : Γ(t) = (cos t, sin t, cos 2t, sin 2t) ∈ R⁴；观察基 b₁=(cosα,0,sinα,0)，b₂=(0,cosβ,0,sinβ)
 *   trefoil    : 三叶结 ∈ R³；观察方向 d=(cos el cos az, cos el sin az, sin el)，投影到 d⊥ 的正交归一基
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./dimension-engine.js'));
  else root.Observer = factory(root.DimEngine);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (DE) {
  'use strict';
  var TAU = Math.PI * 2, DEG = Math.PI / 180;
  var N = 360, GAP = 12;

  function fail(msg, code) { var e = new Error(msg); e.code = code || 'OBSERVER_ERROR'; throw e; }
  function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }

  /* ---------- 对象采样 ---------- */
  function harmonic4d(n) {
    var m = n || N, out = [];
    for (var i = 0; i < m; i++) {
      var t = i / m * TAU;
      out.push([Math.cos(t), Math.sin(t), Math.cos(2 * t), Math.sin(2 * t)]);
    }
    return out;
  }
  function trefoil(n) {
    var m = n || N, out = [];
    for (var i = 0; i < m; i++) {
      var t = i / m * TAU, r = (2 + Math.cos(3 * t)) / 3;
      out.push([r * Math.cos(2 * t), r * Math.sin(2 * t), Math.sin(3 * t) / 3]);
    }
    return out;
  }
  var POINT_CACHE = {};
  function points(obj, n) {
    var m = n || N, k = obj + ':' + m;
    if (!POINT_CACHE[k]) {
      if (obj === 'harmonic4d') POINT_CACHE[k] = harmonic4d(m);
      else if (obj === 'trefoil') POINT_CACHE[k] = trefoil(m);
      else fail('points: unknown object ' + obj, 'BAD_OBJECT');
    }
    return POINT_CACHE[k];
  }

  /* ---------- 观察参数 ---------- */
  function normParams(obj, p) {
    p = p || {};
    if (obj === 'harmonic4d') return { alpha: num(p.alpha, 0), beta: num(p.beta, 0) };
    if (obj === 'trefoil') return { az: num(p.az, 0), el: num(p.el, 0) };
    fail('normParams: unknown object ' + obj, 'BAD_OBJECT');
  }

  /* 三维观察方向 d 张成的一维视线；返回 d⊥ 的正交归一基 [b1, b2]（可直接交给 projectOrthographic） */
  function planeBasis3(az, el) {
    var ce = Math.cos(el);
    var d = [ce * Math.cos(az), ce * Math.sin(az), Math.sin(el)];
    var up = Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    var b1 = DE.normalize([
      up[1] * d[2] - up[2] * d[1],
      up[2] * d[0] - up[0] * d[2],
      up[0] * d[1] - up[1] * d[0]
    ]);
    var b2 = DE.normalize([
      d[1] * b1[2] - d[2] * b1[1],
      d[2] * b1[0] - d[0] * b1[2],
      d[0] * b1[1] - d[1] * b1[0]
    ]);
    return [b1, b2];
  }

  /* 把采样点按观察参数投影到二维（pts 可省略 → 用标准采样） */
  function project(obj, params, pts) {
    var p = normParams(obj, params);
    var q = pts || points(obj);
    if (obj === 'harmonic4d') {
      var ca = Math.cos(p.alpha), sa = Math.sin(p.alpha), cb = Math.cos(p.beta), sb = Math.sin(p.beta);
      return q.map(function (v) { return [ca * v[0] + sa * v[2], cb * v[1] + sb * v[3]]; });
    }
    if (obj === 'trefoil') {
      var B = planeBasis3(p.az, p.el);
      return q.map(function (v) { return [DE.dot(v, B[0]), DE.dot(v, B[1])]; });
    }
    fail('project: unknown object ' + obj, 'BAD_OBJECT');
  }

  /* ---------- 目标函数 ---------- */
  function area(pts2) { return Math.abs(DE.pathArea(pts2)); }

  function variance(pts2) {
    var n = pts2.length, mx = 0, my = 0, i;
    for (i = 0; i < n; i++) { mx += pts2[i][0]; my += pts2[i][1]; }
    mx /= n; my /= n;
    var s = 0;
    for (i = 0; i < n; i++) { var dx = pts2[i][0] - mx, dy = pts2[i][1] - my; s += dx * dx + dy * dy; }
    return s / n;
  }

  var PAIR_CACHE = {};
  function pairList(n, gap) {
    var k = n + ':' + gap;
    if (!PAIR_CACHE[k]) {
      var flat = [];
      for (var i = 0; i < n; i++) {
        for (var j = i + 1; j < n; j++) {
          var d = j - i;
          if (Math.min(d, n - d) >= gap) { flat.push(i, j); }
        }
      }
      PAIR_CACHE[k] = flat;
    }
    return PAIR_CACHE[k];
  }

  /* 分离度：相隔至少 gap 个采样的点对，投影后欧氏距离的最小值（同时返回碰撞对数 eps 内） */
  function separationInfo(pts2, gap, eps) {
    var n = pts2.length, g = gap || GAP, e2 = (eps === undefined ? 0.05 : eps) * (eps === undefined ? 0.05 : eps);
    var pairs = pairList(n, g), min = Infinity, coll = 0;
    for (var k = 0; k < pairs.length; k += 2) {
      var a = pts2[pairs[k]], b = pts2[pairs[k + 1]];
      var dx = a[0] - b[0], dy = a[1] - b[1], d2 = dx * dx + dy * dy;
      if (d2 < min) min = d2;
      if (d2 < e2) coll++;
    }
    return { sep: Math.sqrt(min), collisions: coll };
  }
  function separation(pts2, gap) { return separationInfo(pts2, gap, 0.05).sep; }

  /* 投影折线（闭合）的严格自交点数：非相邻线段在内部相交 */
  function crossings(pts2) {
    var n = pts2.length, c = 0;
    for (var i = 0; i < n; i++) {
      var a = pts2[i], b = pts2[(i + 1) % n];
      for (var j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;
        var c2 = pts2[j], d2 = pts2[(j + 1) % n];
        var rx = b[0] - a[0], ry = b[1] - a[1], sx = d2[0] - c2[0], sy = d2[1] - c2[1];
        var den = rx * sy - ry * sx;
        if (Math.abs(den) < 1e-14) continue;
        var t = ((c2[0] - a[0]) * sy - (c2[1] - a[1]) * sx) / den;
        var u = ((c2[0] - a[0]) * ry - (c2[1] - a[1]) * rx) / den;
        if (t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6) c++;
      }
    }
    return c;
  }

  var METRICS = ['area', 'variance', 'sep', 'crossings'];

  /* 一次算全（UI 面板用；search 里只算所选指标） */
  function measure(obj, params, pts) {
    var pts2 = project(obj, params, pts);
    var si = separationInfo(pts2, GAP, 0.05);
    return {
      area: area(pts2), variance: variance(pts2), sep: si.sep, collisions: si.collisions,
      crossings: crossings(pts2), points: pts2
    };
  }

  function metricValue(obj, metric, params) {
    var pts2 = project(obj, params);
    if (metric === 'area') return area(pts2);
    if (metric === 'variance') return variance(pts2);
    if (metric === 'sep') return separation(pts2, GAP);
    if (metric === 'crossings') return crossings(pts2);
    fail('metricValue: unknown metric ' + metric, 'BAD_METRIC');
  }

  /* ---------- 搜索：网格扫描 + 局部细化 ---------- */
  function gridSpec(obj) {
    if (obj === 'harmonic4d') {
      return { keys: ['alpha', 'beta'], min: [0, 0], max: [180 * DEG, 180 * DEG], nx: 36, ny: 36, step: 5 * DEG };
    }
    if (obj === 'trefoil') {
      return { keys: ['az', 'el'], min: [-180 * DEG, -90 * DEG], max: [180 * DEG, 90 * DEG], nx: 36, ny: 19, step: 10 * DEG };
    }
    fail('gridSpec: unknown object ' + obj, 'BAD_OBJECT');
  }

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function refine(obj, metric, spec, start, step) {
    var keyX = spec.keys[0], keyY = spec.keys[1];
    var cur = {}; cur[keyX] = start[keyX]; cur[keyY] = start[keyY];
    var cv = metricValue(obj, metric, cur);
    var s = step, rounds = 8;
    for (var r = 0; r < rounds; r++) {
      var guard = 0;
      while (guard++ < 40) {
        var improved = false;
        var cands = [
          [s, 0], [-s, 0], [0, s], [0, -s]
        ];
        for (var c = 0; c < cands.length; c++) {
          var np = {}; np[keyX] = clamp(cur[keyX] + cands[c][0], spec.min[0], spec.max[0]);
          np[keyY] = clamp(cur[keyY] + cands[c][1], spec.min[1], spec.max[1]);
          var v = metricValue(obj, metric, np);
          if (v > cv + 1e-12) { cur = np; cv = v; improved = true; }
        }
        if (!improved) break;
      }
      s *= 0.5;
    }
    return { params: cur, value: cv };
  }

  /* search(obj, metric) → { obj, metric, keys, grid:{ xs, ys, values[ny][nx] }, best:{ params, value }, gridBest:{ params, value } } */
  function search(obj, metric) {
    if (METRICS.indexOf(metric) < 0) fail('search: unknown metric ' + metric, 'BAD_METRIC');
    var spec = gridSpec(obj);
    var keyX = spec.keys[0], keyY = spec.keys[1];
    var xs = [], ys = [], iy, ix;
    for (ix = 0; ix < spec.nx; ix++) xs.push(spec.min[0] + (spec.max[0] - spec.min[0]) * ix / spec.nx);
    for (iy = 0; iy < spec.ny; iy++) ys.push(spec.min[1] + (spec.max[1] - spec.min[1]) * iy / (spec.ny - 1));
    var values = [], best = { value: -Infinity, params: null };
    for (iy = 0; iy < spec.ny; iy++) {
      var row = [];
      for (ix = 0; ix < spec.nx; ix++) {
        var p = {}; p[keyX] = xs[ix]; p[keyY] = ys[iy];
        var v = metricValue(obj, metric, p);
        row.push(v);
        if (v > best.value) best = { value: v, params: p };
      }
      values.push(row);
    }
    var gridBest = { params: best.params, value: best.value };
    var ref = refine(obj, metric, spec, gridBest.params, Math.max(spec.step / 2, 1e-4));
    return {
      obj: obj, metric: metric, keys: spec.keys,
      grid: { xs: xs, ys: ys, values: values },
      gridBest: gridBest,
      best: ref
    };
  }

  return {
    version: '0.1.0',
    N: N, GAP: GAP, METRICS: METRICS,
    objects: ['harmonic4d', 'trefoil'],
    points: points,
    normParams: normParams,
    planeBasis3: planeBasis3,
    project: project,
    area: area, variance: variance, separation: separation, separationInfo: separationInfo,
    crossings: crossings, measure: measure, metricValue: metricValue,
    gridSpec: gridSpec, search: search
  };
});
