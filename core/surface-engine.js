/* surface-engine.js — ABC-04 曲面实验室内核（无 DOM，Node / 浏览器通用）
 *
 * 只做“曲面对象”的数学：分类、截面、线框采样、公式文本。不碰界面。
 * 约定：三维坐标 [x, y, z]；参数对象见下；弧度；所有函数对非法输入抛带 code 的 Error。
 *
 * 曲面用“残差函数” F(x,y,z)=0 定义（隐式），线框采样点必须满足 |F| < 1e-9。
 *
 * 四族：
 *   quadric  二次曲面（对角型）  s1·x²/a² + s2·y²/b² + s3·z²/c² = λ   （参数 a,b,c,s=[s1,s2,s3],lambda）
 *   cyl      椭圆柱面            x²/a² + y²/b² = 1,  z ∈ [-H, H]      （参数 a,b,H）
 *   parab    椭圆抛物面（高度场） z = x²/a² + y²/b²                     （参数 a,b）
 *   saddle   双曲抛物面（高度场） z = x²/a² − y²/b²                     （参数 a,b）
 *   gauss    二维正态密度（高度场）z = A·exp(−x²/(2σx²) − y²/(2σy²))     （参数 A,sx,sy）
 *
 * 分类：只看 (p, q, λ) —— p = 正惯性指数、q = 负惯性指数（Sylvester 惯性定理）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SurfaceEngine = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var EPS = 1e-12;

  function fail(msg, code) {
    var e = new Error(msg);
    e.code = code || 'SURFACE_ERROR';
    throw e;
  }

  function signs(p) {
    if (!p || !Array.isArray(p.s) || p.s.length !== 3) fail('quadric: s must be [s1,s2,s3]', 'BAD_PARAMS');
    for (var i = 0; i < 3; i++) if (p.s[i] !== 1 && p.s[i] !== -1) fail('quadric: s[i] must be +1 or −1', 'BAD_PARAMS');
    return p.s;
  }

  function posNum(v, name) {
    if (typeof v !== 'number' || !(v > 0) || !isFinite(v)) fail((name || 'param') + ' must be a positive finite number', 'BAD_PARAMS');
    return v;
  }

  /* 参数校验 + 补默认值，返回新对象（不修改入参） */
  function normalize(p) {
    if (!p || typeof p !== 'object') fail('params must be an object', 'BAD_PARAMS');
    var f = p.family;
    var o;
    if (f === 'quadric') {
      o = {
        family: 'quadric', a: posNum(p.a), b: posNum(p.b), c: posNum(p.c),
        s: signs(p).slice(), lambda: typeof p.lambda === 'number' && isFinite(p.lambda) ? p.lambda : 0
      };
    } else if (f === 'cyl') {
      o = { family: 'cyl', a: posNum(p.a), b: posNum(p.b), H: posNum(p.H === undefined ? 1.2 : p.H, 'H') };
    } else if (f === 'parab') {
      o = { family: 'parab', a: posNum(p.a), b: posNum(p.b), Z: posNum(p.Z === undefined ? 1.6 : p.Z, 'Z') };
    } else if (f === 'saddle') {
      o = { family: 'saddle', a: posNum(p.a), b: posNum(p.b), X: posNum(p.X === undefined ? 1.5 : p.X, 'X') };
    } else if (f === 'gauss') {
      o = {
        family: 'gauss', A: posNum(p.A),
        sx: posNum(p.sx, 'sx'), sy: posNum(p.sy, 'sy'),
        span: posNum(p.span === undefined ? 3 : p.span, 'span')
      };
    } else {
      fail('unknown family: ' + String(f), 'BAD_FAMILY');
    }
    return o;
  }

  /* ---------- 残差函数：曲面上的点满足 F ≈ 0 ---------- */
  function evaluate(p, x, y, z) {
    var q = normalize(p);
    if (q.family === 'quadric') {
      return q.s[0] * x * x / (q.a * q.a) + q.s[1] * y * y / (q.b * q.b) + q.s[2] * z * z / (q.c * q.c) - q.lambda;
    }
    if (q.family === 'cyl') return x * x / (q.a * q.a) + y * y / (q.b * q.b) - 1;
    if (q.family === 'parab') return z - (x * x / (q.a * q.a) + y * y / (q.b * q.b));
    if (q.family === 'saddle') return z - (x * x / (q.a * q.a) - y * y / (q.b * q.b));
    /* gauss */
    return z - q.A * Math.exp(-(x * x) / (2 * q.sx * q.sx) - (y * y) / (2 * q.sy * q.sy));
  }

  /* ---------- 分类 ---------- */
  /* 二次曲面对角型：只看惯性指数与 λ 的符号。
   * λ≠0 时整体乘 −1 不改变点集，先把 λ 化到正：λ<0 就交换 p、q 并把 λ 取绝对值。 */
  function classifyQuadric(s, lambda) {
    var p = 0, q = 0;
    for (var i = 0; i < 3; i++) { if (s[i] > 0) p++; else q++; }
    var pos = lambda > 0 ? p : q, neg = lambda > 0 ? q : p, L = Math.abs(lambda);
    if (L < EPS) {
      if (pos > 0 && neg > 0) return { kind: 'cone', zh: '二次锥面', p: p, q: q, degenerate: false };
      return { kind: 'point', zh: '一个点（退化）', p: p, q: q, degenerate: true };
    }
    if (pos === 3) return { kind: 'ellipsoid', zh: '椭球面', p: p, q: q, degenerate: false };
    if (pos === 2 && neg === 1) return { kind: 'one-sheet', zh: '单叶双曲面', p: p, q: q, degenerate: false };
    if (pos === 1 && neg === 2) return { kind: 'two-sheet', zh: '双叶双曲面', p: p, q: q, degenerate: false };
    return { kind: 'empty', zh: '空集（无实点）', p: p, q: q, degenerate: true };
  }

  function classify(p) {
    var q = normalize(p);
    if (q.family === 'quadric') return classifyQuadric(q.s, q.lambda);
    if (q.family === 'cyl') return { kind: 'elliptic-cylinder', zh: '椭圆柱面', p: 2, q: 0, degenerate: false };
    if (q.family === 'parab') return { kind: 'elliptic-paraboloid', zh: '椭圆抛物面', p: 0, q: 0, degenerate: false };
    if (q.family === 'saddle') return { kind: 'hyperbolic-paraboloid', zh: '双曲抛物面（马鞍面）', p: 0, q: 0, degenerate: false };
    return { kind: 'gaussian', zh: '二维正态密度曲面', p: 0, q: 0, degenerate: false };
  }

  /* ---------- 水平截面 z = h ---------- */
  /* 返回 { kind, a, b, value, text }：
   *   ellipse  → 半轴 a、b（沿 x、y）；value = 右端常数
   *   hyperbola→ 半轴 a、b；along = 'x' | 'y'（实轴方向）；value = |右端|
   *   lines    → 两条相交直线（退化双曲线）；
   *   point    → 一个点；empty → 空集
   */
  function slice(p, h) {
    var q = normalize(p);
    var hh = typeof h === 'number' && isFinite(h) ? h : fail('slice: h must be a finite number', 'BAD_H');
    if (q.family === 'quadric') {
      var R = q.lambda - q.s[2] * hh * hh / (q.c * q.c);
      if (q.s[0] === q.s[1]) {
        var W = q.s[0] * R;
        if (W > EPS) return { kind: 'ellipse', a: q.a * Math.sqrt(W), b: q.b * Math.sqrt(W), value: W };
        if (W < -EPS) return { kind: 'empty', value: W };
        return { kind: 'point', value: 0 };
      }
      /* s1 = −s2：双曲线 x²/a² − y²/b² = ±R；a = 实半轴、b = 虚半轴 */
      var Q = q.s[0] * R;
      if (Math.abs(Q) < EPS) return { kind: 'lines', value: 0 };
      if (Q > 0) return { kind: 'hyperbola', along: 'x', a: q.a * Math.sqrt(Q), b: q.b * Math.sqrt(Q), value: Q };
      return { kind: 'hyperbola', along: 'y', a: q.b * Math.sqrt(-Q), b: q.a * Math.sqrt(-Q), value: -Q };
    }
    if (q.family === 'cyl') {
      if (hh < -q.H - EPS || hh > q.H + EPS) return { kind: 'empty', value: 0 };
      return { kind: 'ellipse', a: q.a, b: q.b, value: 1 };
    }
    if (q.family === 'parab') {
      if (hh > EPS) return { kind: 'ellipse', a: q.a * Math.sqrt(hh), b: q.b * Math.sqrt(hh), value: hh };
      if (hh < -EPS) return { kind: 'empty', value: hh };
      return { kind: 'point', value: 0 };
    }
    if (q.family === 'saddle') {
      if (Math.abs(hh) < EPS) return { kind: 'lines', value: 0 };
      if (hh > 0) return { kind: 'hyperbola', along: 'x', a: q.a * Math.sqrt(hh), b: q.b * Math.sqrt(hh), value: hh };
      return { kind: 'hyperbola', along: 'y', a: q.b * Math.sqrt(-hh), b: q.a * Math.sqrt(-hh), value: -hh };
    }
    /* gauss：等密度线 (x/σx)² + (y/σy)² = 2 ln(A/h) */
    if (hh >= q.A - EPS) {
      if (Math.abs(hh - q.A) < EPS) return { kind: 'point', value: 0 };
      return { kind: 'empty', value: hh };
    }
    if (hh <= EPS) return { kind: 'empty', value: hh };
    var t = 2 * Math.log(q.A / hh);
    return { kind: 'ellipse', a: q.sx * Math.sqrt(t), b: q.sy * Math.sqrt(t), value: hh };
  }

  /* 截面 → 二维采样点（给 2D 画布用）：ellipse 闭合环；hyperbola 两支折线；lines 两条直线；point 单点 */
  function slicePoints(p, h, opts) {
    var o = opts || {};
    var n = o.samples || 96, ext = o.extent || 2.2;
    var sl = slice(p, h), out = { kind: sl.kind, lines: [], a: sl.a, b: sl.b, value: sl.value, along: sl.along };
    if (sl.kind === 'ellipse') {
      var ring = [];
      for (var i = 0; i <= n; i++) {
        var t = i / n * Math.PI * 2;
        ring.push([sl.a * Math.cos(t), sl.b * Math.sin(t)]);
      }
      out.lines.push(ring);
    } else if (sl.kind === 'hyperbola') {
      var T = o.tMax || 1.8;
      for (var sgn = -1; sgn <= 1; sgn += 2) {
        var br = [];
        for (var k = 0; k <= n / 2; k++) {
          var u = -T + 2 * T * k / (n / 2);
          var tr = sgn * sl.a * Math.cosh(u), kn = sl.b * Math.sinh(u);
          br.push(sl.along === 'x' ? [tr, kn] : [kn, tr]);
        }
        out.lines.push(br);
      }
    } else if (sl.kind === 'lines') {
      out.lines.push([[-ext, -ext], [ext, ext]]);
      out.lines.push([[-ext, ext], [ext, -ext]]);
    } else if (sl.kind === 'point') {
      out.lines.push([[0, 0]]);
    }
    return out;
  }

  /* ---------- 线框采样 ---------- */
  /* 返回 { rings: [折线…], meridians: [折线…], sliceRing: [折线…|null], lines: [全部折线…] }
   * 每条折线 = [[x,y,z], …]。二次曲面按 z 切片出椭圆环 + 经线；高度场按 (x,y) 网格出经纬线。 */

  /* W(z) = 椭圆环半径平方因子：s1=s2 时环存在 ⇔ W(z) ≥ 0；z 的可行区间由 α + β z² ≥ 0 解出 */
  function ringSegments(q, Zmax) {
    if (q.family === 'cyl') return [[-q.H, q.H]];
    if (q.family !== 'quadric') return [];
    var alpha = q.s[0] * q.lambda;
    var beta = -q.s[0] * q.s[2] / (q.c * q.c);
    if (Math.abs(beta) < EPS) return alpha >= 0 ? [[-Zmax, Zmax]] : [];
    if (beta > 0) {
      if (alpha >= 0) return [[-Zmax, Zmax]];
      var z0 = Math.sqrt(-alpha / beta);
      if (z0 >= Zmax) return [];
      return [[-Zmax, -z0], [z0, Zmax]];
    }
    if (alpha <= 0) return [];
    var th = Math.sqrt(-alpha / beta);
    return [[-th, th]];
  }

  function ringRadius(q, z) {
    if (q.family === 'cyl') return [q.a, q.b];
    var W = q.s[0] * (q.lambda - q.s[2] * z * z / (q.c * q.c));
    if (W < 0) W = 0;
    return [q.a * Math.sqrt(W), q.b * Math.sqrt(W)];
  }

  function wireframe(p, opts) {
    var q = normalize(p), o = opts || {};
    var NR = o.rings || 13, NM = o.meridians || 12, NS = o.segments || 48;
    var rings = [], meridians = [], sliceRing = null;

    if (q.family === 'quadric' || q.family === 'cyl') {
      var Zmax;
      if (q.family === 'cyl') Zmax = q.H;
      else Zmax = (o.Zmax || 1.6) * Math.max(q.a, q.b, q.c, Math.sqrt(Math.abs(q.lambda)), 1);
      /* 椭圆环型（s1 = s2）：按 z 区间取环 */
      if (q.family === 'cyl' || q.s[0] === q.s[1]) {
        var segs = ringSegments(q, Zmax);
        segs.forEach(function (seg) {
          var z0 = seg[0], z1 = seg[1], m = Math.max(1, Math.round(NR * (z1 - z0) / (2 * Zmax)) + 1);
          for (var i = 0; i <= m; i++) {
            var z = z0 + (z1 - z0) * i / m, r = ringRadius(q, z), ring = [];
            for (var k = 0; k <= NS; k++) {
              var t = k / NS * Math.PI * 2;
              ring.push([r[0] * Math.cos(t), r[1] * Math.sin(t), z]);
            }
            rings.push(ring);
          }
          for (var j = 0; j < NM; j++) {
            var th = j / NM * Math.PI * 2, mer = [];
            for (var i2 = 0; i2 <= 24; i2++) {
              var zz = z0 + (z1 - z0) * i2 / 24, rr = ringRadius(q, zz);
              mer.push([rr[0] * Math.cos(th), rr[1] * Math.sin(th), zz]);
            }
            meridians.push(mer);
          }
        });
      } else {
        /* 双曲切片型（s1 = −s2）：先按 z 取双曲线（x/a)²−(y/b)² = s1·R(z) */
        var zs = q.s[2] === -1 ? -Zmax : -Zmax;
        var nz = 13;
        for (var iz = 0; iz <= nz; iz++) {
          var zz2 = -Zmax + 2 * Zmax * iz / nz;
          var QQ = q.s[0] * (q.lambda - q.s[2] * zz2 * zz2 / (q.c * q.c));
          if (Math.abs(QQ) < 1e-9) continue;
          for (var sg = -1; sg <= 1; sg += 2) {
            var hline = [];
            for (var kk = 0; kk <= 24; kk++) {
              var uu = -1.6 + 3.2 * kk / 24;
              if (QQ > 0) hline.push([sg * q.a * Math.sqrt(QQ) * Math.cosh(uu), q.b * Math.sqrt(QQ) * Math.sinh(uu), zz2]);
              else hline.push([q.a * Math.sqrt(-QQ) * Math.sinh(uu), sg * q.b * Math.sqrt(-QQ) * Math.cosh(uu), zz2]);
            }
            rings.push(hline);
          }
        }
        for (var jj = 0; jj < 12; jj++) {
          var u2 = -1.6 + 3.2 * jj / 11, mer2 = [];
          for (var iz2 = 0; iz2 <= 32; iz2++) {
            var z3 = -Zmax + 2 * Zmax * iz2 / 32;
            var Q3 = q.s[0] * (q.lambda - q.s[2] * z3 * z3 / (q.c * q.c));
            if (Math.abs(Q3) < 1e-9) continue;
            if (Q3 > 0) mer2.push([q.a * Math.sqrt(Q3) * Math.cosh(u2), q.b * Math.sqrt(Q3) * Math.sinh(u2), z3]);
            else mer2.push([q.a * Math.sqrt(-Q3) * Math.sinh(u2), q.b * Math.sqrt(-Q3) * Math.cosh(u2), z3]);
          }
          if (mer2.length > 1) meridians.push(mer2);
        }
        /* 双曲型的不画高亮截面环（截面是双曲线，由 2D 面板展示） */
      }
      /* 高亮截面：椭圆型才有闭合环 */
      var sl = slice(q, o.h === undefined ? 0 : o.h);
      if (sl.kind === 'ellipse') {
        var hz = o.h === undefined ? 0 : o.h, sr = [];
        for (var i3 = 0; i3 <= NS; i3++) {
          var t3 = i3 / NS * Math.PI * 2;
          sr.push([sl.a * Math.cos(t3), sl.b * Math.sin(t3), hz]);
        }
        sliceRing = sr;
      }
    } else {
      /* 高度场：parab / saddle / gauss —— 在 (x,y) 平面取网格 */
      var X = q.family === 'gauss' ? q.span * q.sx : q.family === 'saddle' ? q.X : 1.5 * q.a;
      var Y = q.family === 'gauss' ? q.span * q.sy : q.family === 'saddle' ? q.X : 1.5 * q.b;
      var fz = function (x, y) {
        if (q.family === 'parab') return x * x / (q.a * q.a) + y * y / (q.b * q.b);
        if (q.family === 'saddle') return x * x / (q.a * q.a) - y * y / (q.b * q.b);
        return q.A * Math.exp(-(x * x) / (2 * q.sx * q.sx) - (y * y) / (2 * q.sy * q.sy));
      };
      for (var ix = 0; ix <= NR; ix++) {
        var x0 = -X + 2 * X * ix / NR, lnx = [];
        for (var iy = 0; iy <= NS; iy++) { var y0 = -Y + 2 * Y * iy / NS; lnx.push([x0, y0, fz(x0, y0)]); }
        rings.push(lnx);
      }
      for (var iy2 = 0; iy2 <= NM; iy2++) {
        var y1 = -Y + 2 * Y * iy2 / NM, lny = [];
        for (var ix2 = 0; ix2 <= NS; ix2++) { var x1 = -X + 2 * X * ix2 / NS; lny.push([x1, y1, fz(x1, y1)]); }
        meridians.push(lny);
      }
    }

    var lines = rings.concat(meridians);
    if (sliceRing) lines.push(sliceRing);
    return { rings: rings, meridians: meridians, sliceRing: sliceRing, lines: lines, kind: classify(q).kind };
  }

  /* ---------- 公式文本（LaTeX，交给 MathFmt 转 MathML） ---------- */
  function frac(axis, denom) { return '\\frac{' + axis + '^2}{' + denom + '^2}'; }

  function latexQuadric(q) {
    function term(sign, str, first) {
      if (sign > 0) return (first ? '' : '+') + str;
      return '-' + str;
    }
    return term(q.s[0], frac('x', 'a'), true) + term(q.s[1], frac('y', 'b'), false) +
      term(q.s[2], frac('z', 'c'), false) + '=\\lambda';
  }

  function latex(p) {
    var q = normalize(p);
    if (q.family === 'quadric') return latexQuadric(q);
    if (q.family === 'cyl') return frac('x', 'a') + '+' + frac('y', 'b') + '=1';
    if (q.family === 'parab') return 'z=' + frac('x', 'a') + '+' + frac('y', 'b');
    if (q.family === 'saddle') return 'z=' + frac('x', 'a') + '-' + frac('y', 'b');
    return 'z=A\\exp(-\\frac{x^2}{2\\sigma_x^2}-\\frac{y^2}{2\\sigma_y^2})';
  }

  /* 截面方程文本：给定 h 返回一条 LaTeX（如 \frac{x^2}{1.2^2}+\frac{y^2}{1.2^2}=0.75） */
  function sliceLatex(p, h) {
    var sl = slice(p, h);
    if (sl.kind === 'empty') return '\\emptyset';
    if (sl.kind === 'point') return 'x^2+y^2=0\\ \\ (\\text{一点})';
    function num(v) { return (Math.round(v * 1000) / 1000).toString(); }
    if (sl.kind === 'ellipse') {
      return '\\frac{x^2}{(' + num(sl.a) + ')^2}+\\frac{y^2}{(' + num(sl.b) + ')^2}=1';
    }
    if (sl.kind === 'hyperbola') {
      return sl.along === 'x'
        ? '\\frac{x^2}{(' + num(sl.a) + ')^2}-\\frac{y^2}{(' + num(sl.b) + ')^2}=1'
        : '\\frac{y^2}{(' + num(sl.a) + ')^2}-\\frac{x^2}{(' + num(sl.b) + ')^2}=1';
    }
    if (sl.kind === 'lines') return '\\frac{x^2}{a^2}-\\frac{y^2}{b^2}=0\\ \\ (\\text{两条直线})';
    return '';
  }


  /* 生成器三种写法（参数曲面 / 隐式 / 高度场）之间的关系文本。
   * 构造：S(u,v) = (a sin u cos v, b sin u sin v, c cos u) —— 球一个半圈旋转出的椭球。
   * 代入隐式 F = x²/a² + y²/b² + z²/c² − 1 恒为 0（u∈[0,π], v∈[0,2π]）；高度场 z = c·sqrt(1 − x²/a² − y²/b²) 只覆盖上半。 */

  /* 参数化曲面（椭球型）：S(u,v) —— 仅椭球族（s=(1,1,1), λ=1）；其它族返回 null */
  function paramSurface(p, u, v) {
    var q = normalize(p);
    if (q.family !== 'quadric') return null;
    if (q.s[0] !== 1 || q.s[1] !== 1 || q.s[2] !== 1 || Math.abs(q.lambda - 1) > 1e-12) return null;
    var su = Math.sin(u), cu = Math.cos(u);
    return [q.a * su * Math.cos(v), q.b * su * Math.sin(v), q.c * cu];
  }

  /* 椭球族的高度场：z = c·sqrt(max(0, 1 − x²/a² − y²/b²))（上半）；下半取负。
   * 定义域是椭圆盘 x²/a² + y²/b² ≤ 1。返回 { z, inside } */
  function upperGraph(p, x, y) {
    var q = normalize(p);
    if (q.family !== 'quadric') return null;
    var t = q.lambda - q.s[0] * x * x / (q.a * q.a) - q.s[1] * y * y / (q.b * q.b);
    if (q.s[2] > 0) {
      if (t < 0) return { z: null, inside: false };
      return { z: q.c * Math.sqrt(t / q.s[2]), inside: true };
    }
    /* z² 系数为负：z 由 x,y 唯一确定（双曲面不是高度场）→ 返回 null 表示不适用 */
    return null;
  }

  /* 代入残差：把参数式 S(u,v) 代入隐式 F 的值（应为 0）。写成一个“表达同构”校验函数。 */
  function substitutionResidual(p, u, v, eps) {
    var S = paramSurface(p, u, v);
    if (!S) return null;
    var q = normalize(p);
    return Math.abs(q.s[0] * S[0] * S[0] / (q.a * q.a) + q.s[1] * S[1] * S[1] / (q.b * q.b) + q.s[2] * S[2] * S[2] / (q.c * q.c) - q.lambda);
  }

  /* 表达方式清单：当前参数对象支持哪几种写法，以及“一一对应”的边界说明 */
  function representations(p) {
    var q = normalize(p);
    var out = [];
    out.push({ id: 'implicit', zh: '隐式 F(x,y,z)=0', ok: true });
    if (q.family === 'quadric' || q.family === 'cyl') {
      var isEll = q.family === 'cyl' || (q.s[0] === q.s[1]);
      out.push({ id: 'param', zh: '参数曲面 S(u,v)', ok: !!paramSurface(q) || q.family === 'cyl' });
      if (q.family === 'cyl') out.push({ id: 'graph', zh: '高度场 z=f(x,y)', ok: false, note: '柱面不是函数的图像（z 不出现）' });
      else if (q.s[2] > 0) out.push({ id: 'graph', zh: '高度场 z=f(x,y)', ok: isEll, note: isEll ? '只覆盖上半（下半对称）；一般双曲面需两片' : '双曲面不是单值函数' });
      else out.push({ id: 'graph', zh: '高度场 z=f(x,y)', ok: false, note: 'z² 系数为负：不是单值高度场' });
    } else {
      out.push({ id: 'param', zh: '参数曲面 S(u,v)', ok: true, note: 'z=f(x,y) 天然就是参数式 (x, y, f(x,y))' });
      out.push({ id: 'graph', zh: '高度场 z=f(x,y)', ok: true });
    }
    return out;
  }

  /* ---------- 标准预设 ---------- */
  var PRESETS = [
    { id: 'sphere', zh: '球面', params: { family: 'quadric', a: 1, b: 1, c: 1, s: [1, 1, 1], lambda: 1 }, h: 0.3 },
    { id: 'ellipsoid', zh: '椭球面', params: { family: 'quadric', a: 1.7, b: 1.1, c: 0.8, s: [1, 1, 1], lambda: 1 }, h: 0.3 },
    { id: 'one', zh: '单叶双曲面', params: { family: 'quadric', a: 1, b: 1, c: 1, s: [1, 1, -1], lambda: 0.5 }, h: 0 },
    { id: 'cone', zh: '双锥面', params: { family: 'quadric', a: 1, b: 1, c: 1, s: [1, 1, -1], lambda: 0 }, h: 0.5 },
    { id: 'two', zh: '双叶双曲面', params: { family: 'quadric', a: 1, b: 1, c: 1, s: [1, 1, -1], lambda: -0.5 }, h: 1 },
    { id: 'cyl', zh: '椭圆柱面', params: { family: 'cyl', a: 1, b: 0.7, H: 1.2 }, h: 0 },
    { id: 'parab', zh: '椭圆抛物面', params: { family: 'parab', a: 1, b: 1.4 }, h: 0.6 },
    { id: 'saddle', zh: '双曲抛物面（马鞍面）', params: { family: 'saddle', a: 1, b: 1 }, h: 0.4 },
    { id: 'gauss', zh: '二维正态密度曲面', params: { family: 'gauss', A: 0.8, sx: 1, sy: 0.7 }, h: 0.4 }
  ];


  /* ---------- 曲率（解析式，不依赖采样；仅对“高度场”族给主曲率与高斯曲率） ---------- */
  /* 高度场 z=f(x,y) 的偏导：返回 { fx, fy, fxx, fxy, fyy }；其它族返回 null */
  function partials(p, x, y) {
    var q = normalize(p);
    if (q.family === 'parab') {
      return { fx: 2 * x / (q.a * q.a), fy: 2 * y / (q.b * q.b), fxx: 2 / (q.a * q.a), fxy: 0, fyy: 2 / (q.b * q.b) };
    }
    if (q.family === 'saddle') {
      return { fx: 2 * x / (q.a * q.a), fy: -2 * y / (q.b * q.b), fxx: 2 / (q.a * q.a), fxy: 0, fyy: -2 / (q.b * q.b) };
    }
    if (q.family === 'gauss') {
      var ex = Math.exp(-(x * x) / (2 * q.sx * q.sx) - (y * y) / (2 * q.sy * q.sy)), z = q.A * ex;
      var gx = -x / (q.sx * q.sx), gy = -y / (q.sy * q.sy);
      return {
        fx: z * gx, fy: z * gy,
        fxx: z * (gx * gx - 1 / (q.sx * q.sx)),
        fxy: z * gx * gy,
        fyy: z * (gy * gy - 1 / (q.sy * q.sy))
      };
    }
    return null;
  }

  /* 高度场在 (x,y) 处的高斯曲率 K 与两主曲率 κ1, κ2（平均曲率 H）：
   * K = (fxx fyy − fxy²) / (1 + fx² + fy²)²；对高度场 fxy=0 时 K 的符号 =
   *   fxx·fyy 的符号：椭圆抛物面 K>0、马鞍面 K<0、高斯 K 可正可负（鞍点处为负）。 */
  function curvature(p, x, y) {
    var q = normalize(p);
    var d = partials(q, x, y);
    if (!d) return null;
    var g = 1 + d.fx * d.fx + d.fy * d.fy;
    var K = (d.fxx * d.fyy - d.fxy * d.fxy) / (g * g);
    var H = ((1 + d.fy * d.fy) * d.fxx - 2 * d.fx * d.fy * d.fxy + (1 + d.fx * d.fx) * d.fyy) / (2 * Math.pow(g, 1.5));
    var disc = Math.max(0, H * H - K);
    var sq = Math.sqrt(disc);
    return { K: K, H: H, k1: H + sq, k2: H - sq, fx: d.fx, fy: d.fy, normal: normalizeVec([-d.fx, -d.fy, 1]) };
  }

  function normalizeVec(v) {
    var n = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / n, v[1] / n, v[2] / n];
  }

  /* ---------- 对象文档（ABC 标准协议 v0.1） ---------- */
  /* 导出可存储、可交换的曲面对象：族、参数、拓扑性质、表达方式、来源预设。
   * 字段名对齐 schema/math-object.schema.json 的 spirit（id/type/name/space/domain/parameters/coordinates 已有），
   * 这里给的是“运行时对象”，用于导出/导入与回链 MathMap。 */
  function toObject(p, opts) {
    var q = normalize(p), o = opts || {};
    var cls = classify(q);
    var topo = {
      closed: !(q.family === 'parab' || q.family === 'saddle' || q.family === 'gauss'),
      smooth: cls.kind !== 'cone',
      regular: cls.kind !== 'cone' && cls.kind !== 'point' && cls.kind !== 'empty'
    };
    return {
      schemaVersion: '0.1.0',
      id: o.id || ('surface.' + cls.kind + '.3d.001'),
      type: 'implicit-surface',
      name: { zh: cls.zh, en: o.en || cls.kind },
      space: { ambientDimension: 3, intrinsicDimension: 2, parameterDimension: Object.keys(q).length - 1, metric: 'euclidean' },
      domain: { parameter: 'x,y,z', min: '-1', max: '1', periodic: false },
      family: q.family,
      parameters: q,
      classification: { kind: cls.kind, p: cls.p, q: cls.q, degenerate: cls.degenerate },
      topology: topo
    };
  }

  /* ---------- 变换：一阶近似（切平面）与法向 ---------- */
  /* 曲面在点处的隐式法向：∇F（仅当残差定义可微，用中心差分近似——不假设解析式） */
  function gradient(p, x, y, z, eps) {
    var e = eps === undefined ? 1e-6 : eps;
    var f = function (a, b, c) { return evaluate(p, a, b, c); };
    return [
      (f(x + e, y, z) - f(x - e, y, z)) / (2 * e),
      (f(x, y + e, z) - f(x, y - e, z)) / (2 * e),
      (f(x, y, z + e) - f(x, y, z - e)) / (2 * e)
    ];
  }

  /* 到曲面的符号距离的近似：|F| / |∇F|（一阶牛顿步长）。用来把“偏差”从残差换成真正的距离。 */
  function distanceEstimate(p, x, y, z) {
    var f = evaluate(p, x, y, z), g = gradient(p, x, y, z);
    var n = Math.hypot(g[0], g[1], g[2]);
    if (!(n > 1e-12)) return { value: Math.abs(f), gx: g[0], gy: g[1], gz: g[2], degenerate: true };
    return { value: Math.abs(f) / n, gx: g[0], gy: g[1], gz: g[2], degenerate: false };
  }

  function preset(id) {
    for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].id === id) return JSON.parse(JSON.stringify(PRESETS[i]));
    fail('unknown preset: ' + String(id), 'BAD_PRESET');
  }

  return {
    version: '0.1.1',
    normalize: normalize,
    evaluate: evaluate,
    classify: classify,
    slice: slice,
    slicePoints: slicePoints,
    wireframe: wireframe,
    latex: latex,
    sliceLatex: sliceLatex,
    partials: partials,
    curvature: curvature,
    toObject: toObject,
    gradient: gradient,
    distanceEstimate: distanceEstimate,
    paramSurface: paramSurface,
    upperGraph: upperGraph,
    substitutionResidual: substitutionResidual,
    representations: representations,
    presets: PRESETS,
    preset: preset
  };
});
