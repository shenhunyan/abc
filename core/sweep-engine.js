/* sweep-engine.js — ABC-04 形态生成器内核（无 DOM，Node / 浏览器通用）
 *
 * 构造（你提的“三个函数”）：
 *   截面 C(u) = (c1(u), c2(u))      —— 2D 曲线，来自曲线实验室
 *   路径 γ(v) ∈ R³                  —— 空间曲线
 *   扭转 θ(v) 与缩放 s(v)           —— 沿路径的变化律
 *   标架 E1(v), E2(v)               —— 路径法平面内的旋转最小标架（double reflection，不是 Frenet）
 *
 *   S(u,v) = γ(v) + s(v)·[ cos θ(v)·(c1(u)E1(v) + c2(u)E2(v))
 *                        + sin θ(v)·(−c2(u)E1(v) + c1(u)E2(v)) ]
 *
 * 约定：v ∈ [0,1] 沿路径；u ∈ [0,1) 绕截面一周（闭合）；弧度；O(1e-12) 精度。
 * 所有函数对非法输入抛带 code 的 Error。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SweepEngine = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function fail(msg, code) {
    var e = new Error(msg);
    e.code = code || 'SWEEP_ERROR';
    throw e;
  }

  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function mul(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm(a) { return Math.hypot(a[0], a[1], a[2]); }
  function unit(a) { var n = norm(a); if (!(n > 1e-14)) fail('zero vector', 'ZERO_VECTOR'); return [a[0] / n, a[1] / n, a[2] / n]; }

  /* ---------- 路径 ---------- */
  var PATHS = {
    line:   { zh: '直线（→ 拉伸）', fn: function (v) { return [0, 0, v]; } },
    arc:    { zh: '圆弧（→ 旋转体）', fn: function (v) { var t = v * Math.PI; return [Math.cos(t) - 1, 0, Math.sin(t)]; } },
    helix:  { zh: '螺旋线（→ 扭管）', fn: function (v) { var t = v * 2 * Math.PI; return [Math.cos(t), Math.sin(t), 0.5 * t / Math.PI]; } },
    sbow:   { zh: 'S 形曲线', fn: function (v) { var t = v * 2 * Math.PI; return [t / (2 * Math.PI), 0.35 * Math.sin(t), 0.18 * Math.sin(2 * t)]; } },
    knot:   { zh: '三叶结路径', fn: function (v) { var t = v * 2 * Math.PI; var r = 2 + Math.cos(3 * t); return [r * Math.cos(2 * t) / 3, r * Math.sin(2 * t) / 3, Math.sin(3 * t) / 3]; } }
  };

  /* ---------- 截面（闭合 2D 曲线，u ∈ [0,1) 一圈） ---------- */
  var SECTIONS = {
    circle:  { zh: '圆', fn: function (u) { var t = u * 2 * Math.PI; return [Math.cos(t), Math.sin(t)]; } },
    ellipse: { zh: '椭圆', fn: function (u) { var t = u * 2 * Math.PI; return [1.4 * Math.cos(t), 0.7 * Math.sin(t)]; } },
    square:  { zh: '正方形', fn: function (u) {
      /* 逐边匀速：u∈[0,1) 走四边 */
      var k = Math.floor(u * 4) % 4, f = u * 4 - Math.floor(u * 4);
      if (k === 0) return [-1 + 2 * f, 1];
      if (k === 1) return [1, 1 - 2 * f];
      if (k === 2) return [1 - 2 * f, -1];
      return [-1, -1 + 2 * f];
    } },
    star:    { zh: '四角星', fn: function (u) {
      var t = u * 2 * Math.PI, r = 0.62 + 0.38 * Math.cos(4 * t);
      return [r * Math.cos(t), r * Math.sin(t)];
    } },
    teardrop:{ zh: '泪滴形', fn: function (u) {
      var t = u * 2 * Math.PI, r = 1 + 0.45 * Math.cos(t);
      return [r * Math.cos(t), 0.8 * r * Math.sin(t)];
    } }
  };

  /* ---------- 曲线实验室接入（M3） ----------
   * 只接「u ∈ [0,1) 走一圈就闭合」的平面曲线：玫瑰线 / 心形线 / 双纽线 / 超椭圆 / 星形线 / 利萨如（闭合条件）
   * 不接：螺线（不闭合）、悬链线/曳物线/箕舌线（不闭合、无界）、蔓叶线（无界）——它们可当路径（见 CURVE_PATHS） */
  var LAB_SECTIONS = {
    rose3: { zh: '玫瑰线 k=3（曲线实验室）', fn: function (u) { var t = u * 2 * Math.PI, r = Math.cos(3 * t); return [r * Math.cos(t), r * Math.sin(t)]; } },
    rose4: { zh: '玫瑰线 k=4（曲线实验室）', fn: function (u) { var t = u * 2 * Math.PI, r = Math.cos(4 * t); return [r * Math.cos(t), r * Math.sin(t)]; } },
    cardioid: { zh: '心形线（曲线实验室）', fn: function (u) { var t = u * 2 * Math.PI, r = 1 - Math.cos(t); return [r * Math.cos(t), r * Math.sin(t)]; } },
    lemniscate: { zh: '双纽线（曲线实验室）', fn: function (u) { var t = u * 2 * Math.PI, r = Math.sqrt(Math.abs(Math.cos(2 * t))); return [r * Math.cos(t), r * Math.sin(t)]; } },
    astroid: { zh: '星形线（曲线实验室）', fn: function (u) { var t = u * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t); return [Math.sign(c) * Math.pow(Math.abs(c), 3), Math.sign(s) * Math.pow(Math.abs(s), 3)]; } },
    superellipse: { zh: '超椭圆 n=4（曲线实验室）', fn: function (u) { var t = u * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t); return [Math.sign(c) * Math.pow(Math.abs(c), 0.5), Math.sign(s) * Math.pow(Math.abs(s), 0.5)]; } },
    lissajous: { zh: '利萨如 3:2（曲线实验室）', fn: function (u) { var t = u * 2 * Math.PI; return [Math.sin(3 * t), Math.sin(2 * t)]; } }
  };

  /* 曲线实验室的「路径」：把平面曲线抬到 3D（沿 z 线性），或本身是空间曲线的情形 */
  var LAB_PATHS = {
    catenary: { zh: '悬链线（曲线实验室）', fn: function (v) { var x = v * 4 - 2; return [x, Math.cosh(x) - 1, 0]; } },
    cycloid: { zh: '摆线（曲线实验室）', fn: function (v) { var t = v * 2 * Math.PI; return [t - Math.sin(t), 1 - Math.cos(t), 0]; } },
    tractrix: { zh: '曳物线（曲线实验室）', fn: function (v) { var t = 0.2 + v * 2.6; return [t - Math.tanh(t), 1 / Math.cosh(t), 0]; } },
    archspiral: { zh: '阿基米德螺线（曲线实验室）', fn: function (v) { var t = v * 4 * Math.PI; return [0.5 * t * Math.cos(t), 0.5 * t * Math.sin(t), t * 0.15]; } },
    logspiral: { zh: '对数螺线（曲线实验室）', fn: function (v) { var t = v * 2.5 * 2 * Math.PI; var r = 0.12 * Math.exp(0.15 * t); return [r * Math.cos(t), r * Math.sin(t), t * 0.1]; } }
  };

  Object.keys(LAB_SECTIONS).forEach(function (k) { SECTIONS[k] = LAB_SECTIONS[k]; });
  Object.keys(LAB_PATHS).forEach(function (k) { PATHS[k] = LAB_PATHS[k]; });

  /* 路径的数值导数与曲率（中心差分） */
  function deriv(path, v, h) {
    var e = h || 1e-5;
    var a = path(Math.max(0, v - e)), b = path(Math.min(1, v + e));
    var d = Math.max(1e-12, Math.min(1, v + e) - Math.max(0, v - e));
    return [(b[0] - a[0]) / d, (b[1] - a[1]) / d, (b[2] - a[2]) / d];
  }
  function curvatureOf(path, v) {
    var e = 1e-4, h = Math.min(e, 1e-3);
    var d1 = deriv(path, Math.min(1, v + h), h), d0 = deriv(path, Math.max(0, v - h), h);
    var span = Math.max(1e-9, Math.min(1, v + h) - Math.max(0, v - h));
    var d2 = [(d1[0] - d0[0]) / span, (d1[1] - d0[1]) / span, (d1[2] - d0[2]) / span];
    var sp = norm(deriv(path, v));
    var c = norm(cross(deriv(path, v), d2));
    return sp > 1e-12 ? c / (sp * sp * sp) : 0;
  }

  /* ---------- 旋转最小标架（double reflection，Wang et al. 2008） ---------- */
  /* 返回 [{v, p:γ(v), t, e1, e2}]；e1,e2 是法平面内正交单位向量。不是 Frenet：
   * 不会在拐点处突然翻转，扭转只来自路径本身。 */
  /* 标架模式：
   *   'rmf'    旋转最小标架（默认；double reflection，不翻转）
   *   'frenet' Frenet 标架（N = t'，B = t×N；拐点处会翻转——用来对比）
   *   'fixed'  固定参考向量：始终用给定 up 投影到法平面，可能翻转 */
  function frames(path, n, mode, up) {
    mode = mode || 'rmf';
    if (mode === 'frenet') return framesFrenet(path, n);
    if (mode === 'fixed') return framesFixed(path, n, up);
    return framesRMF(path, n);
  }

  function framesRMF(path, n) {
    if (!(n >= 2)) fail('frames: n must be ≥ 2', 'BAD_SAMPLES');
    var out = [], i;
    var v0 = 0, p0 = path(v0), t0 = unit(deriv(path, v0, 1e-4));
    var ref = Math.abs(t0[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    var e1 = unit(sub(ref, mul(t0, dot(ref, t0))));
    var e2 = unit(cross(t0, e1));
    out.push({ v: v0, p: p0, t: t0, e1: e1, e2: e2 });
    for (i = 1; i < n; i++) {
      var v = i / (n - 1), p = path(v), t = unit(deriv(path, v, 1e-4));
      var prev = out[i - 1];
      /* double reflection：用上一帧的 e1 反射两次得到新 e1 */
      var v1 = sub(p, prev.p), c1 = dot(v1, v1);
      if (c1 < 1e-18) { out.push({ v: v, p: p, t: t, e1: prev.e1, e2: prev.e2 }); continue; }
      var rL = sub(prev.e1, mul(v1, 2 * dot(v1, prev.e1) / c1));
      var tL = sub(prev.t, mul(v1, 2 * dot(v1, prev.t) / c1));
      var v2 = sub(t, tL), c2 = dot(v2, v2);
      var e1n = c2 > 1e-18 ? sub(rL, mul(v2, 2 * dot(v2, rL) / c2)) : rL;
      /* 去掉沿切向的分量并归一 */
      e1n = sub(e1n, mul(t, dot(t, e1n)));
      var ln = norm(e1n);
      if (ln < 1e-12) { e1n = prev.e1; } else e1n = mul(e1n, 1 / ln);
      var e2n = unit(cross(t, e1n));
      out.push({ v: v, p: p, t: t, e1: e1n, e2: e2n });
    }
    return out;
  }

  function frameAt(path, v) {
    var p = path(v), t = unit(deriv(path, v, 1e-4));
    return { v: v, p: p, t: t };
  }

  /* Frenet：N = t'(v)/|t'|，B = t×N。拐点（t'=0）处 N 退化 → 沿用上一帧（会「翻转」） */
  function framesFrenet(path, n) {
    if (!(n >= 2)) fail('frames: n must be ≥ 2', 'BAD_SAMPLES');
    var out = [], prevN = null;
    for (var i = 0; i < n; i++) {
      var v = i / (n - 1), f = frameAt(path, v);
      var d1 = deriv(path, Math.min(1, v + 1e-4), 1e-4), d0 = deriv(path, Math.max(0, v - 1e-4), 1e-4);
      var span = Math.max(1e-9, Math.min(1, v + 1e-4) - Math.max(0, v - 1e-4));
      var d2 = [(d1[0] - d0[0]) / span, (d1[1] - d0[1]) / span, (d1[2] - d0[2]) / span];
      var nvec = sub(d2, mul(f.t, dot(d2, f.t)));   /* 去掉切向分量 */
      var ln = norm(nvec);
      var N = ln > 1e-9 ? mul(nvec, 1 / ln) : (prevN || null);
      if (!N) {
        var ref = Math.abs(f.t[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
        N = unit(sub(ref, mul(f.t, dot(ref, f.t))));
      }
      prevN = N;
      var B = unit(cross(f.t, N));
      out.push({ v: v, p: f.p, t: f.t, e1: N, e2: B });
    }
    return out;
  }

  /* 固定参考向量：每帧把 up 投影到法平面 → e1；up 与切向平行时退化，沿用上一帧 */
  function framesFixed(path, n, up) {
    if (!(n >= 2)) fail('frames: n must be ≥ 2', 'BAD_SAMPLES');
    var U = up || [0, 0, 1];
    var out = [], prevE = null;
    for (var i = 0; i < n; i++) {
      var v = i / (n - 1), f = frameAt(path, v);
      var e = sub(U, mul(f.t, dot(U, f.t)));
      var ln = norm(e);
      var e1 = ln > 1e-9 ? mul(e, 1 / ln) : (prevE || null);
      if (!e1) {
        var ref = Math.abs(f.t[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
        e1 = unit(sub(ref, mul(f.t, dot(ref, f.t))));
      }
      prevE = e1;
      var e2 = unit(cross(f.t, e1));
      out.push({ v: v, p: f.p, t: f.t, e1: e1, e2: e2 });
    }
    return out;
  }

  /* ---------- 变化律 ---------- */
  function twistAt(twist, v) {
    if (twist === undefined || twist === null) return 0;
    if (typeof twist === 'number') return twist * v;          /* 总扭转角 × v */
    return twist(v);
  }
  function scaleAt(scale, v) {
    if (scale === undefined || scale === null) return 1;
    if (typeof scale === 'number') return scale;
    if (typeof scale === 'function') return scale(v);
    return 1;
  }

  /* ---------- 曲面采样 ---------- */
  /* cfg: { path, section, twist, scale, nv, nu }
   * 返回 { nu, nv, grid: [v][u] = [x,y,z], frames, pathPts }
   * grid[j][i] = S(u_i, v_j) */
  function sample(cfg) {
    var c = cfg || {};
    var pathFn = typeof c.path === 'function' ? c.path : (PATHS[c.path] && PATHS[c.path].fn);
    var secFn = typeof c.section === 'function' ? c.section : (SECTIONS[c.section] && SECTIONS[c.section].fn);
    if (!pathFn) fail('sample: unknown path', 'BAD_PATH');
    if (!secFn) fail('sample: unknown section', 'BAD_SECTION');
    var nv = c.nv || 48, nu = c.nu || 48;
    if (!(nv >= 2) || !(nu >= 4)) fail('sample: bad sample counts', 'BAD_SAMPLES');
    var fr = frames(pathFn, nv, c.frameMode || 'rmf', c.up);
    var grid = [];
    for (var j = 0; j < nv; j++) {
      var f = fr[j], v = f.v, th = twistAt(c.twist, v), s = scaleAt(c.scale, v);
      var cs = Math.cos(th), sn = Math.sin(th), row = [];
      for (var i = 0; i < nu; i++) {
        var u = i / nu, C = secFn(u);
        /* 平面内先转 θ，再抬到法平面 */
        var a1 = cs * C[0] - sn * C[1];
        var a2 = sn * C[0] + cs * C[1];
        var p = add(f.p, add(mul(f.e1, s * a1), mul(f.e2, s * a2)));
        row.push(p);
      }
      grid.push(row);
    }
    return { nu: nu, nv: nv, grid: grid, frames: fr, pathPts: fr.map(function (f) { return f.p; }), pathFn: pathFn, secFn: secFn };
  }

  /* ---------- 不变量 / 性质 ---------- */
  /* 1) 截面保形：|S(u,v) − γ(v)| = s(v)·|C(u)|（扭转只旋转，不改距离） */
  function shapeInvariant(cfg, sm) {
    var s = sm || sample(cfg), nv = s.nv, nu = s.nu, maxErr = 0;
    for (var j = 0; j < nv; j++) {
      var f = s.frames[j], sc = scaleAt(cfg.scale, f.v);
      for (var i = 0; i < nu; i++) {
        var C = s.secFn(i / nu);
        var want = Math.abs(sc) * Math.hypot(C[0], C[1]);
        var got = norm(sub(s.grid[j][i], f.p));
        maxErr = Math.max(maxErr, Math.abs(want - got));
      }
    }
    return maxErr;
  }

  /* 2) 最小主曲率半径 ρ(v)=1/κ(v) 与缩放 s(v) 的比较：s·κ > 1 → 管道内壁折叠（自交） */
  function foldCheck(cfg, sm) {
    var s = sm || sample(cfg);
    var pathFn = s.pathFn, nv = s.nv, worst = { v: 0, value: 0, kappa: 0, s: 0, folded: false };
    for (var j = 0; j < nv; j++) {
      var v = s.frames[j].v, k = curvatureOf(pathFn, v), sc = Math.abs(scaleAt(cfg.scale, v));
      var val = sc * k;
      if (val > worst.value) worst = { v: v, value: val, kappa: k, s: sc, folded: val > 1 };
    }
    return worst;
  }

  /* 3) 数值自交检查（粗筛）：两个不同参数点距离小于 eps 记为候选重合，排除相邻网格点 */
  function selfIntersections(cfg, sm, opts) {
    var o = opts || {}, eps = o.eps || 0.06;
    var s = sm || sample(cfg), hits = [];
    var nu = s.nv, nv = s.nu; /* 命名保持清晰：grid[j][i] */
    var flat = [];
    for (var j = 0; j < s.nv; j++) for (var i = 0; i < s.nu; i++) flat.push({ j: j, i: i, p: s.grid[j][i] });
    for (var a = 0; a < flat.length; a++) {
      for (var b = a + 1; b < flat.length; b++) {
        var di = Math.min(Math.abs(flat[a].i - flat[b].i), s.nu - Math.abs(flat[a].i - flat[b].i));
        var dj = Math.abs(flat[a].j - flat[b].j);
        if (di <= 1 && dj <= 1) continue;   /* 相邻格子不算 */
        if (dj <= 1) continue;               /* 同一截面的邻点不算 */
        if (norm(sub(flat[a].p, flat[b].p)) < eps) { hits.push({ a: a, b: b }); if (hits.length >= 40) return { count: hits.length, hits: hits, truncated: true }; }
      }
    }
    return { count: hits.length, hits: hits, truncated: false };
  }

  /* 4) 弧长：路径长、截面周长、曲面面积（数值） */
  function arcLength(pts) {
    var L = 0;
    for (var i = 1; i < pts.length; i++) L += norm(sub(pts[i], pts[i - 1]));
    return L;
  }
  function perimeter(secFn, n) {
    var N = n || 96, L = 0, prev = null, first = null;
    for (var i = 0; i <= N; i++) {
      var C = secFn(i / N); var p = [C[0], C[1]];
      if (prev) L += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
      if (!first) first = p;
      prev = p;
    }
    return L;
  }
  /* 曲面面积（双向差分近似）：∂S/∂u × ∂S/∂v 的模之和 × (1/nu)(1/nv) */
  function surfaceArea(sm) {
    var nu = sm.nu, nv = sm.nv, A = 0;
    for (var j = 0; j < nv - 1; j++) {
      for (var i = 0; i < nu; i++) {
        var i2 = (i + 1) % nu;
        var a = sm.grid[j][i], b = sm.grid[j][i2], c = sm.grid[j + 1][i], d = sm.grid[j + 1][i2];
        /* 四边形拆两个三角形 */
        A += 0.5 * norm(cross(sub(b, a), sub(c, a)));
        A += 0.5 * norm(cross(sub(c, b), sub(d, b)));
      }
    }
    return A;
  }

  /* ---------- 标准预设 ---------- */
  var PRESETS = [
    { id: 'cylinder', zh: '圆柱（直线 + 圆）', cfg: { path: 'line', section: 'circle', twist: 0, scale: 1 } },
    { id: 'torus', zh: '圆环（圆弧 + 圆）', cfg: { path: 'arc', section: 'circle', twist: 0, scale: 1 } },
    { id: 'twisted-col', zh: '扭转方柱（直线 + 方 + 扭转）', cfg: { path: 'line', section: 'square', twist: 1.2, scale: 1 } },
    { id: 'taper', zh: '收缩管（直线 + 圆 + 缩放）', cfg: { path: 'line', section: 'circle', twist: 0, scale: function (v) { return 1 - 0.55 * v; } } },
    { id: 'helix-tube', zh: '螺旋管', cfg: { path: 'helix', section: 'circle', twist: 0, scale: 0.35 } },
    { id: 'folded', zh: '折叠管（缩放过大）', cfg: { path: 'arc', section: 'circle', twist: 0, scale: 1.6 } },
    { id: 'star-sweep', zh: '星形弯曲（S 路径 + 星 + 扭转）', cfg: { path: 'sbow', section: 'star', twist: 0.8, scale: 0.45 } },
    { id: 'rose-tube', zh: '玫瑰管（螺线路径 + 玫瑰截面）', cfg: { path: 'archspiral', section: 'rose4', twist: 0, scale: 0.12 } },
    { id: 'heart-tube', zh: '心形管（圆弧路径 + 心形截面）', cfg: { path: 'arc', section: 'cardioid', twist: 0.6, scale: 0.3 } },
    { id: 'cusp-cycloid', zh: '摆线尖点（κ→∞，故意折叠）', cfg: { path: 'cycloid', section: 'circle', twist: 0, scale: 0.12 } },
    { id: 'catenary-sweep', zh: '悬链扫掠（悬链线路径 + 圆截面）', cfg: { path: 'catenary', section: 'circle', twist: 0, scale: 0.18 } }
  ];

  function preset(id) {
    for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].id === id) return PRESETS[i];
    fail('unknown preset: ' + String(id), 'BAD_PRESET');
  }

  return {
    version: '0.1.1',
    PATHS: PATHS,
    SECTIONS: SECTIONS,
    LAB_PATHS: LAB_PATHS,
    LAB_SECTIONS: LAB_SECTIONS,
    PRESETS: PRESETS,
    preset: preset,
    frames: frames,
    curvatureOf: curvatureOf,
    sample: sample,
    shapeInvariant: shapeInvariant,
    foldCheck: foldCheck,
    selfIntersections: selfIntersections,
    arcLength: arcLength,
    perimeter: perimeter,
    surfaceArea: surfaceArea
  };
});
