/* app.js — ABC-03 维度实验室界面（九个实验 A–I）
 * 依赖：DimEngine（core/dimension-engine.js）、Expr（core/expr.js）、
 *       Fourier（core/fourier.js）、Observer（core/observer.js）
 * 无第三方库；Canvas 2D；所有绘制函数在调用前定义。
 */
(function () {
  'use strict';
  var DE = window.DimEngine;
  var Fou = window.Fourier;
  var Ob = window.Observer;
  var MF = window.MathFmt;
  var TAU = Math.PI * 2;
  var DEG = Math.PI / 180;

  function el(id) { return document.getElementById(id); }
  function on(e, ev, fn) { if (e) e.addEventListener(ev, fn); }
  function cssVar(name, fb) {
    var v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fb;
  }
  var COL = {};
  function readColors() {
    COL.bg = cssVar('--abc-bg', '#faf9f6');
    COL.ink = cssVar('--abc-ink', '#1c1b19');
    COL.mute = cssVar('--abc-mute', '#6a6155');
    COL.line = cssVar('--abc-line', '#e4e0d6');
    COL.acc = cssVar('--abc-acc', '#b3541e');
    COL.blue = cssVar('--abc-blue', '#2b4f81');
    COL.soft = cssVar('--abc-soft', '#f1ede4');
  }

  /* ================= 画布工具 ================= */
  var DEG = Math.PI / 180;
  function setupCanvas(cv) {
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    var W = cv.clientWidth || 480, H = cv.clientHeight || 320;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
    }
    var g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    return { g: g, W: W, H: H };
  }

  /* 自动适配视图：给定点集（二维/三维）与边距，返回映射函数（世界坐标 → 画布像素，y 轴向上） */
  function makeView(points, W, H, pad) {
    var p = pad === undefined ? 28 : pad;
    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    points.forEach(function (q) {
      if (!q) return;
      minX = Math.min(minX, q[0]); maxX = Math.max(maxX, q[0]);
      minY = Math.min(minY, q[1]); maxY = Math.max(maxY, q[1]);
    });
    if (!isFinite(minX)) { minX = -1; maxX = 1; minY = -1; maxY = 1; }
    var spanX = Math.max(maxX - minX, 1e-6), spanY = Math.max(maxY - minY, 1e-6);
    var span = Math.max(spanX, spanY);
    var scale = Math.min((W - 2 * p) / span, (H - 2 * p) / span);
    var cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    return {
      scale: scale,
      toPx: function (x, y) { return [W / 2 + (x - cx) * scale, H / 2 - (y - cy) * scale]; },
      toWorld: function (px, py) { return [cx + (px - W / 2) / scale, cy - (py - H / 2) / scale]; }
    };
  }

  function drawGrid(g, W, H, view) {
    g.save();
    g.strokeStyle = COL.line; g.lineWidth = 1;
    var o = view.toPx(0, 0);
    g.beginPath(); g.moveTo(0, o[1]); g.lineTo(W, o[1]); g.moveTo(o[0], 0); g.lineTo(o[0], H); g.stroke();
    g.restore();
  }

  function drawPolyline(g, pts, view, color, width) {
    g.save();
    g.strokeStyle = color; g.lineWidth = width || 2; g.lineJoin = 'round'; g.lineCap = 'round';
    g.beginPath();
    var started = false;
    pts.forEach(function (p) {
      if (!p || !isFinite(p[0]) || !isFinite(p[1])) { started = false; return; }
      var q = view.toPx(p[0], p[1]);
      if (!started) { g.moveTo(q[0], q[1]); started = true; } else g.lineTo(q[0], q[1]);
    });
    g.stroke();
    g.restore();
  }

  function label(g, text, x, y, color, align, size) {
    g.save();
    g.fillStyle = color || COL.mute;
    g.font = (size || 12) + 'px "Segoe UI", system-ui, sans-serif';
    g.textAlign = align || 'left'; g.textBaseline = 'middle';
    g.fillText(text, x, y);
    g.restore();
  }

  function fmt(x, n) {
    if (typeof x !== 'number' || !isFinite(x)) return '—';
    if (Math.abs(x) < 1e-12) return '0';
    var s = x.toFixed(n === undefined ? 4 : n);
    return s.replace(/\.?0+$/, '');
  }
  function vecStr(v, n) { return '(' + v.map(function (x) { return fmt(x, n === undefined ? 3 : n); }).join(', ') + ')'; }

  /* ================= 状态 ================= */
  var S = {
    exp: 'A',
    playing: false,
    t: 0,
    hoverT: null,
    A: { th: 30 * DEG, ph: 0 },          // 绕 X 轴（YZ 平面）、绕 Y 轴（XZ 平面）
    B: { pitch: 0.35, turns: 2, viewTh: 0.9 },
    C: { planes: { xy: 0, xz: 0, xw: 0, yz: 0, yw: 0, zw: 0 }, alpha: 0, beta: 0 },
    D: { planes: { xy: 0, xz: 0, xw: 0.6, yz: 0, yw: 0, zw: 0 }, yaw: 0.55, pitch: 0.35 },
    E: { tilt: 30 * DEG },
    F: { h: 0, dim: 4 },          // 高维球切片：维度 n=3|4|5，切片位置 h∈[-1,1]
    G: { src: 'circle', lift: 'arch', amp: 0.5, twist: 30 }, // 逆问题：同一二维轮廓的多个三维来源
    H: { shape: 'square', K: 4, mode: 'energy' },             // 傅里叶曲线的高维来源
    I: { obj: 'harmonic4d', metric: 'area', alpha: 0, beta: 0, az: 0, el: 60 * DEG }, // 自动寻找观察方向
    persp: true,
    view3: { yaw: 0.6, pitch: 0.35 },
    samples: 361
  };

  var PLANE_KEYS = [
    ['xy', 0, 1], ['xz', 0, 2], ['xw', 0, 3],
    ['yz', 1, 2], ['yw', 1, 3], ['zw', 2, 3]
  ];
  var PLANE_NAMES = { xy: 'XY', xz: 'XZ', xw: 'XW', yz: 'YZ', yw: 'YW', zw: 'ZW' };

  /* ================= 采样 ================= */
  function sample4Harmonic() {
    var p = S.C.planes;
    var pts = [];
    for (var k = 0; k < S.samples; k++) {
      var t = k / (S.samples - 1) * TAU;
      var v = [Math.cos(t), Math.sin(t), Math.cos(2 * t), Math.sin(2 * t)];
      v = DE.rotatePlanes(v, [
        { i: 0, j: 1, theta: p.xy }, { i: 0, j: 2, theta: p.xz }, { i: 0, j: 3, theta: p.xw },
        { i: 1, j: 2, theta: p.yz }, { i: 1, j: 3, theta: p.yw }, { i: 2, j: 3, theta: p.zw }
      ]);
      pts.push({ t: t, v: v });
    }
    return pts;
  }

  /* 四维双频的观察基：b1 = (cosα, 0, sinα, 0)，b2 = (0, cosβ, 0, sinβ)；b3 = (0, -sinβ? ...) 用于三维视窗 */
  function obsBasis() {
    var a = S.C.alpha, b = S.C.beta;
    var b1 = [Math.cos(a), 0, Math.sin(a), 0];
    var b2 = [0, Math.cos(b), 0, Math.sin(b)];
    return [b1, b2];
  }

  /* ================= 实验 A：三维圆 → 椭圆 ================= */
  function stateA() {
    var pts = [];
    for (var k = 0; k < S.samples; k++) {
      var t = k / (S.samples - 1) * TAU;
      var v = [Math.cos(t), Math.sin(t), 0];
      v = DE.rotatePlane(v, 0, 2, S.A.ph);
      v = DE.rotatePlane(v, 1, 2, S.A.th);
      pts.push({ t: t, v: v });
    }
    var basis = [[1, 0, 0], [0, 1, 0]];
    return {
      type: 'curve', ambient: 3, intrinsic: 1, param: 1,
      pts: pts,
      proj2: pts.map(function (o) { return DE.projectOrthographic(o.v, basis); }),
      proj3: pts.map(function (o) { return o.v.slice(); }),
      basis: basis,
      eqTex: '\\Gamma(t)=(\\cos t,\\ \\sin t,\\ 0)\\ \\xrightarrow{\\ \\varphi,\\theta\\ }\\ (x,y)',
      question: '把 θ 从 0° 拖到 90°，投影的短半轴会怎么变？到 90° 时图形还剩什么？',
      answer: '短半轴 = |cos θ|。0° 时是半径 1 的圆；45° 时短半轴 ≈ 0.707；90° 时短半轴 = 0，圆被压成 x ∈ [−1, 1] 的线段——信息丢了一整个方向。',
      inv: function () {
        var s = Math.abs(Math.cos(S.A.th) * Math.cos(S.A.ph));
        return {
          '长半轴 a': '1',
          '短半轴 b': fmt(s, 4),
          '面积': fmt(Math.PI * s, 4),
          '退化': s < 1e-6 ? '是（压成线段）' : '否'
        };
      }
    };
  }

  /* ================= 实验 B：螺旋线三视图 ================= */
  function stateB() {
    var total = TAU * S.B.turns;
    var pts = [];
    for (var k = 0; k < S.samples; k++) {
      var t = total * k / (S.samples - 1);
      pts.push({ t: t, v: [Math.cos(t), Math.sin(t), S.B.pitch * t] });
    }
    // 观察旋转：绕 X 轴转 viewTh（YZ 平面）。0° 时看到 XY 圆；90° 时 y = −a·t，圆被拉开成正弦漂移。
    var view = pts.map(function (o) { return { t: o.t, v: DE.rotatePlane(o.v, 1, 2, S.B.viewTh) }; });
    var basis = [[1, 0, 0], [0, 1, 0]];
    return {
      type: 'curve', ambient: 3, intrinsic: 1, param: 1,
      pts: pts,
      viewPts: view,
      proj2: view.map(function (o) { return DE.projectOrthographic(o.v, basis); }),
      proj3: pts.map(function (o) { return o.v.slice(); }),
      mini: {
        XY: pts.map(function (o) { return [o.v[0], o.v[1]]; }),
        XZ: pts.map(function (o) { return [o.v[0], o.v[2]]; }),
        YZ: pts.map(function (o) { return [o.v[1], o.v[2]]; })
      },
      basis: basis,
      eqTex: '\\Gamma(t)=(\\cos t,\\ \\sin t,\\ a\\,t),\\quad t\\in[0,2\\pi\\cdot ' + S.B.turns + '],\\quad a=' + fmt(S.B.pitch, 3),
      question: '为什么同一条空间螺旋线，从侧面看是正弦波，从上方看却是圆？',
      answer: '螺旋线是 (cos t, sin t, a t)：投到 XY 丢掉了高度 a t，只剩圆周运动；投到 XZ 丢掉了 y，x = cos t 而 z = a t，于是 z 与 cos(t) 成正比——正弦曲线。三个视图各丢掉了不同的坐标。',
      inv: function () {
        return {
          '螺距 a': fmt(S.B.pitch, 3),
          '圈数 n': String(S.B.turns),
          '总高': fmt(S.B.pitch * TAU * S.B.turns, 3),
          'XY 投影': '单位圆（半径 1）',
          'XZ / YZ 投影': '正弦曲线，振幅 1，周期 2π/a'
        };
      }
    };
  }

  /* ================= 实验 C：四维双频曲线 ================= */
  function stateC() {
    var pts = sample4Harmonic();
    var basis = obsBasis();
    var proj2 = pts.map(function (o) { return DE.projectOrthographic(o.v, basis); });
    // 三维视窗：取前三个坐标（投影到 span(e1,e2,e3)）
    var b3 = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0]];
    var proj3 = pts.map(function (o) { return DE.projectOrthographic(o.v, b3); });
    return {
      type: 'curve', ambient: 4, intrinsic: 1, param: 1,
      pts: pts, proj2: proj2, proj3: proj3, basis: basis,
      eqTex: '\\Gamma(t)=(\\cos t,\\ \\sin t,\\ \\cos 2t,\\ \\sin 2t)\\n\\mathbf{b}_1=(\\cos\\alpha,0,\\sin\\alpha,0)\\n\\mathbf{b}_2=(0,\\cos\\beta,0,\\sin\\beta)',
      question: '这一条四维曲线一直在变，有什么量从头到尾没变过？投影后还保得住吗？',
      answer: '原空间范数 ‖Γ(t)‖ = √2 恒成立（cos²+sin² 各一对）。投影后范数 ≤ √2：α = 0, β = 90° 时两个分量来自 x 与 w，投影点会绕两遍——同一个平面点可以有两个不同的 t 对应（多对一）。',
      inv: function () {
        var p = pts;
        var nrm = p.map(function (o) { return DE.norm(o.v); });
        var mn = Math.min.apply(null, nrm), mx = Math.max.apply(null, nrm);
        return {
          '原空间范数 ‖Γ(t)‖': '[' + fmt(mn, 6) + ', ' + fmt(mx, 6) + ']（理论 √2 ≈ 1.414214）',
          '内在维度 / 参数维度': '1 / 1（环境维度 4）',
          'α, β': fmt(S.C.alpha / DEG, 1) + '°, ' + fmt(S.C.beta / DEG, 1) + '°',
          '投影面积': fmt(DE.pathArea(proj2), 4)
        };
      }
    };
  }

  /* ================= 实验 E：三叶结的二维投影（D09） ================= */
  function trefoil(t) {
    return [(2 + Math.cos(3 * t)) * Math.cos(2 * t) / 3,
            (2 + Math.cos(3 * t)) * Math.sin(2 * t) / 3,
            Math.sin(3 * t) / 3];
  }
  /* 统计投影折线（闭合，首尾同点）的自交点数量：非相邻线段严格相交 */
  function crossingPoints(pts) {
    var n = pts.length, out = [];
    if (n < 4) return out;
    for (var i = 0; i < n - 1; i++) {
      var a = pts[i], b = pts[i + 1];
      for (var j = i + 2; j < n - 1; j++) {
        if (i === 0 && j === n - 2) continue;
        var c = pts[j], d = pts[j + 1];
        var rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1];
        var den = rx * sy - ry * sx;
        if (Math.abs(den) < 1e-14) continue;
        var t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den;
        var u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den;
        if (t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6) {
          out.push([a[0] + t * rx, a[1] + t * ry]);
        }
      }
    }
    return out;
  }
  function stateE() {
    var a = S.E.tilt;
    var pts = [];
    for (var k = 0; k < S.samples; k++) {
      var t = k / (S.samples - 1) * TAU;
      var v = trefoil(t);
      v = DE.rotatePlane(v, 1, 2, a); // 绕 X 轴倾斜 α，再沿 Z 方向正交投影到 XY
      pts.push({ t: t, v: v });
    }
    var proj2 = pts.map(function (o) { return [o.v[0], o.v[1]]; });
    var cr = crossingPoints(proj2);
    var proj3 = pts.map(function (o) { return o.v.slice(); });
    return {
      type: 'curve', ambient: 3, intrinsic: 1, param: 1,
      pts: pts, proj2: proj2, proj3: proj3,
      basis: [[1, 0, 0], [0, 1, 0]],
      crossings: cr,
      eqTex: '\\Gamma(t)=\\frac{1}{3}\\big((2+\\cos 3t)\\cos 2t,\\ (2+\\cos 3t)\\sin 2t,\\ \\sin 3t\\big)\\n t\\in[0,2\\pi]',
      question: '同一条三叶结，换一个观察角度，平面上看到的交叉数会变吗？它会变成“没有打结”的曲线吗？',
      answer: '会变。α = 0° 时投影没有自交（0 个交叉），看起来像一条普通闭曲线；α = 30° 得到 3 个交叉（三叶结的标准交叉数）；α = 60° 变成 4 个，α = 90° 只剩 2 个。交叉数不是曲线本身的不变量，而是“曲线 + 观察方向”共同决定的——所以拓扑里要研究的是交叉数的下界（最小交叉数），不是某个投影里的碰巧数量。',
      inv: function () {
        return {
          '投影交叉数': String(cr.length),
          '倾斜角 α': fmt(S.E.tilt / DEG, 1) + '°',
          '原空间曲线': '三叶结（环境维度 3，内在维度 1）',
          '提示': cr.length === 3 ? '标准三叶结投影（3 个交叉）' : (cr.length === 0 ? '投影把结“藏”起来了' : '换角度会变')
        };
      }
    };
  }

  /* ================= 实验 G：由二维轮廓构造多个三维来源（D11） ================= */
  /* 二维轮廓 γ(s) = (x(s), y(s))，s∈[0,2π]。俯视（沿 Z 投影到 XY）时：
   *   任何三维曲线 Γ(s) = (x(s), y(s), z(s)) 都投影成同一条 γ；z 是“隐藏自由度”。
   * 本实验给出几个不同的 z(s)：拱形 / 波纹 / 折线帐篷；并让用户调振幅和扭转。 */
  function contour2D(kind) {
    var pts = [];
    for (var k = 0; k < S.samples; k++) {
      var t = k / (S.samples - 1) * TAU;
      if (kind === 'circle') pts.push([Math.cos(t), Math.sin(t)]);
      else if (kind === 'eight') pts.push([Math.sin(t), Math.sin(2 * t) / 1.5]);
      else pts.push([Math.cos(t) * (2 + Math.cos(2 * t)) / 3, Math.sin(t) * (2 + Math.cos(2 * t)) / 3]);
    }
    return pts;
  }
  function zLift(kind, t, amp, twist) {
    // 参数按弧长角度 t 做，t∈[0,2π]
    if (kind === 'arch') return amp * Math.sin(t);                 // 拱形：一个波
    if (kind === 'wave') return amp * Math.sin(2 * t);             // 波纹：两个波
    return amp * (2 * Math.abs((t / TAU) * 2 - 1) - 1);           // 帐篷：尖折
  }
  function stateG() {
    var c2 = contour2D(S.G.src);
    var amp = S.G.amp, tw = S.G.twist * DEG;
    var pts = [];
    for (var k = 0; k < c2.length; k++) {
      var t = k / (c2.length - 1) * TAU;
      var x = c2[k][0], y = c2[k][1];
      var z = zLift(S.G.lift, t, amp, tw);
      // 扭转：只把正交分量 (x,y) 绕径向旋转（在垂直于 z 的平面内转），z 不变。
      // 这样「三维来源的 XY 投影」仍然严格等于二维轮廓 γ —— 扭转改变的是来源的“摆向”，不是投影。
      var vx = x, vy = y;
      if (tw !== 0) {
        var r = Math.hypot(x, y) || 1;
        var ux = x / r, uy = y / r;
        vx = x * Math.cos(tw) - (uy * z) * Math.sin(tw);
        vy = y * Math.cos(tw) + (ux * z) * Math.sin(tw);
      }
      pts.push({ t: t, v: [vx, vy, z] });
    }
    var proj2 = pts.map(function (o) { return [o.v[0], o.v[1]]; });
    // 3D 视窗显示“未扭转”的来源 Γ=(x,y,z)：它的俯视(投影到 XY)就是 γ；扭转后的 (vx,vy) 是另一条摆向不同的立体
    var proj3 = pts.map(function (o) { return [o.v[0], o.v[1], o.v[2]]; });
    return {
      type: 'curve', ambient: 3, intrinsic: 1, param: 1,
      pts: pts, proj2: proj2, proj3: proj3,
      basis: [[1, 0, 0], [0, 1, 0]],
      eqTex: '\\gamma(s)=' + (S.G.src === 'circle' ? '(\\cos s,\\ \\sin s)' : S.G.src === 'eight' ? '(\\sin s,\\ \\tfrac{2}{3}\\sin 2s)' : '\\tfrac{1}{3}((2+\\cos 2s)\\cos s,\\ (2+\\cos 2s)\\sin s)') + ',\\quad \\Gamma(s)=(x(s),y(s),z(s))',
      question: '同一条平面轮廓，可以同时是「拱形」「波纹」「帐篷」三条不同三维曲线的投影吗？只看投影，我们能区分它们吗？',
      answer: '三条不同的三维曲线 Γ₁=(x,y,z₁)、Γ₂=(x,y,z₂)、Γ₃=(x,y,z₃)，沿 Z 的正交投影完全相同，都是 γ=(x,y)。投影丢掉了整个 z 自由度，所以逆问题不唯一：一个二维轮廓对应无穷多种三维来源。只有额外信息（阴影、多视角、梯度/法向、先验“来源是拱形”）才能把其中最可能的一个择出来。这就是逆问题的“不唯一性”，不是数值误差。',
      inv: function () {
        var zs = pts.map(function (o) { return o.v[2]; });
        var zmin = Math.min.apply(null, zs), zmax = Math.max.apply(null, zs);
        return {
          '三维来源数量': '3 个（拱形 / 波纹 / 帐篷）——投影完全相同',
          '隐藏自由度 z 的跨度': fmt(zmax - zmin, 3),
          '二维投影（XY）': '与来源无关，同一轮廓（' + S.G.src + '）',
          '投影后距离是否变短': '是：三维距离 ≥ 二维投影距离（正交投影压扁）',
          '扭转角': S.G.twist + '°'
        };
      }
    };
  }

  /* ================= 实验 F：高维球的截面（D08） ================= */
  function stateF() {
    var n = S.F.dim, h = S.F.h;
    var R = 1;
    var r = Math.sqrt(Math.max(0, R * R - h * h)); // 截面半径
    var pts = [];
    if (n === 3) {
      // 3 维球（肉丸球）沿 z=h 切 → 平面圆 x²+y²=r²
      for (var k = 0; k < S.samples; k++) {
        var t = k / (S.samples - 1) * TAU;
        pts.push({ t: t, v: [r * Math.cos(t), r * Math.sin(t), h] });
      }
    } else {
      // n=4 或 5：截面本身是 (n−1) 维球；在 2D 画布上只画它的两条正交大圆（球面经线），
      // 并用“半径 r”的圆族表示“切片球的大小”。n=4: 截面是 3D 球；n=5: 截面是 4D 球。
      for (var k2 = 0; k2 < S.samples; k2++) {
        var t2 = k2 / (S.samples - 1) * TAU;
        pts.push({ t: t2, v: [r * Math.cos(t2), r * Math.sin(t2)] });
      }
    }
    var proj2 = pts.map(function (o) { return [o.v[0], o.v[1]]; });
    var eqTex = n === 3
      ? 'x^2+y^2+z^2\\le 1\\ \\cap\\ \\{z=h\\}:\\quad r=\\sqrt{1-h^2}'
      : n === 4
        ? 'x_1^2+x_2^2+x_3^2+x_4^2\\le 1\\ \\cap\\ \\{x_4=h\\}:\\quad r=\\sqrt{1-h^2}'
        : '\\sum_{i=1}^{5}x_i^2\\le 1\\ \\cap\\ \\{x_5=h\\}:\\quad r=\\sqrt{1-h^2}';
    return {
      type: 'curve', ambient: n, intrinsic: n - 1, param: 1,
      pts: pts, proj2: proj2,
      proj3: n === 3 ? pts.map(function (o) { return o.v.slice(); })
        : pts.map(function (o) { return [o.v[0], o.v[1], 0]; }),
      basis: n === 3 ? [[1, 0, 0], [0, 1, 0]] : [[1, 0, 0, 0], [0, 1, 0, 0]],
      sliceRadius: r,
      eqTex: eqTex,
      question: n === 3
        ? '把切平面 z = h 从 −1 拖到 1，截面圆的大小怎么变？h = 0 时为什么最大？'
        : '一个四维球的切片是三维球。把 h 从 −1 拖到 1，这个三维球什么时候最大？h = ±1 时剩下什么？',
      answer: n === 3
        ? '截面半径 r = √(1−h²)：h = 0 时过球心、半径 1 最大；|h| → 1 时 r → 0，只剩一个切点。这就是“切片看球”的基本事实，也是高维球切片递归降维的起点。'
        : 'n 维球被超平面 xₙ = h 切出的截面是 (n−1) 维球，半径 r = √(1−h²)：h = 0 时是半径 1 的 (n−1) 维球（最大）；|h| = 1 时退化为一个点。所以四维球的截面是三维球，三维球的截面是圆，圆再去截是线段——每切一次维度降一，半径由 √(1−h²) 控制。',
      inv: function () {
        var out = {
          '球半径 R': '1',
          '切片位置 h': fmt(h, 3),
          '截面半径 r': fmt(r, 4),
          '截面维度': (n - 1) + ' 维球（环境 ' + n + ' 维）',
          '退化': Math.abs(Math.abs(h) - 1) < 1e-6 ? '是（只剩一个切点）' : '否'
        };
        return out;
      }
    };
  }

  /* ================= 实验 D：四维超立方体 ================= */
  function cube4() {
    var V = [], E = [];
    for (var m = 0; m < 16; m++) V.push([(m & 1) ? 1 : -1, (m & 2) ? 1 : -1, (m & 4) ? 1 : -1, (m & 8) ? 1 : -1]);
    for (var a = 0; a < 16; a++) for (var b = a + 1; b < 16; b++) {
      var d = 0;
      for (var k = 0; k < 4; k++) if (V[a][k] !== V[b][k]) d++;
      if (d === 1) E.push([a, b]);
    }
    return { V: V, E: E };
  }

  function stateD() {
    var c = cube4(), p = S.D.planes;
    var moves = PLANE_KEYS.map(function (k) { return { i: k[1], j: k[2], theta: p[k[0]] }; });
    var V4 = c.V.map(function (v) { return DE.rotatePlanes(v, moves); });
    var b3 = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0]];
    var V3 = V4.map(function (v) { return DE.projectOrthographic(v, b3); });
    // 3D 线框：绕 y（yaw）、绕 x（pitch）旋转后正交投影到平面
    function to2(v3) {
      var r = DE.rotatePlane(v3, 1, 2, S.D.pitch); // 绕 x 轴
      r = DE.rotatePlane(r, 0, 2, S.D.yaw);        // 绕 y 轴
      return [r[0], r[1]];
    }
    return {
      type: 'polytope', ambient: 4, intrinsic: 4, param: 6,
      vertices4: V4, vertices3: V3, edges: c.E,
      proj2: V3.map(to2),
      proj3: V3,
      basis: b3,
      eqTex: '\\Gamma_v=(x_1,x_2,x_3,x_4)\\in\\{-1,1\\}^4,\\quad 16\\text{ 顶点},\\ 32\\text{ 边}',
      question: '四维超立方体转过一个角度后，16 个顶点和 32 条边会变多还是变少？边长会变吗？',
      answer: '都不会变。旋转是正交变换，顶点仍是 16 个、边仍是 32 条、每条边长恒为 2；变的只是投影到二维后的重叠与交叉。三维/二维看到的“形变”来自投影，不来自对象本身。',
      inv: function () {
        var len = V4.length, eLen = [];
        c.E.forEach(function (e) { eLen.push(DE.distance(V4[e[0]], V4[e[1]])); });
        return {
          '顶点数 / 边数': len + ' / ' + c.E.length,
          '旋转后边长': '[' + fmt(Math.min.apply(null, eLen), 4) + ', ' + fmt(Math.max.apply(null, eLen), 4) + ']（应恒为 2）',
          '旋转不变量': '顶点范数恒 2，边长恒 2'
        };
      }
    };
  }

  /* ================= 实验 H：傅里叶曲线的高维来源（D10） ================= */
  /* 平面闭合轮廓 γ(u) 的实傅里叶部分和 γ_K(u) = c0 + Σ_{k∈S}(a_k cos 2πku + b_k sin 2πku)。
   * 每个谐波 v_k(u) 都是自己独立二维坐标平面里的一段椭圆/圆；把它们叠起来，
   * 就是高维曲线 Γ(u) = (v_1(u), …, v_K(u)) ∈ R^{2K} 在对角平面上的正交投影（差一个 √K 缩放）。
   * 采样 N=360；方波版错开半步避免正好落在跳变点上。 */
  function stateH() {
    var N = 360;
    var target = Fou.shape(S.H.shape, N);
    var A = Fou.analyze(target, 60);
    var terms = Fou.select(A, S.H.K, S.H.mode);
    var K = terms.length;
    var pts = [], proj2 = [], proj3 = [], lift3 = [];
    var radius = 0;
    for (var j = 0; j <= N; j++) {
      var u = j / N;
      var p = Fou.evaluate(A, terms, u);
      var g = Fou.lift(A, terms, u);
      var t = u * TAU;
      pts.push({ t: t, v: g, u: u });
      proj2.push(p);
      radius = Math.max(radius, Math.hypot(p[0], p[1]));
      // 三维视窗显示高维来源的前 3 个坐标 (v10, v11, v20)；K=1 时它在 z=0 平面里
      var q3 = [g[0], g[1], g.length > 2 ? g[2] : 0];
      proj3.push(q3);
    }
    // 目标轮廓（对称采样：不含重复端点，画图时闭合）
    var totalE = Fou.energyOf(A.terms);
    var usedE = Fou.energyOf(terms);
    var eps = 1e-9;
    // Parseval 校验：c0² + ΣE 应等于 mean|p|²（N 采样下含 Nyquist 缺口，数值上 ~1e-3 内）
    var ms = Fou.meanSquare(target);
    return {
      type: 'curve', ambient: 2 * K, intrinsic: 1, param: 1,
      pts: pts, proj2: proj2, proj3: proj3,
      basis: Fou.diagonalBasis(K),
      target: target,
      terms: terms,
      viewR: Math.max(1.45, radius * 1.12),
      eqTex: '\\gamma_K(u)=c_0+\\sum_{k\\in S}(a_k\\cos 2\\pi k u+b_k\\sin 2\\pi k u)\\n u\\in[0,1),\\quad \\Gamma(u)=(v_1,\\dots,v_' + K + ')\\in\\mathbb{R}^{' + (2 * K) + '}',
      question: '把谐波一项一项加进来，曲线为什么越来越像原来的轮廓？为什么不管加多少项，正方形轮廓的角上总会冲出去一点？',
      answer: '因为每条谐波都是"绕 k 圈的小椭圆"：低频项管整体形状，高频项补棱角。K 从 1 加到 8，保留的能量从 98.6% 升到 99.999%，最大偏差从 0.189 降到 0.025——但它不会到 0：轮廓有角点（不可导），用有限个光滑项永远差一点。' +
        '更极端的是"方波"参数化（按角度匀速、坐标在四角跳变）：它的谐波只按 1/k 衰减，部分和会在跳变处冲出正方形边界（半径 > √2），K 增大只是把过冲挤到角附近——这就是 Gibbs 现象。',
      inv: function () {
        return {
          '目标轮廓': Fou.shapeZh[S.H.shape] || S.H.shape,
          '选取谐波 K': String(K) + (S.H.mode === 'order' ? '（按阶 k≤K）' : '（按能量最大）'),
          '参与阶次 k': terms.map(function (t) { return t.k; }).join(', '),
          '能量保留': fmt(100 * usedE / Math.max(totalE, eps), 3) + '%（各谐波能量之和 / 总能量）',
          '最大偏差（点到折线）': fmt(Fou.maxDeviation(proj2, target), 4),
          '高维来源维度': '2K = ' + (2 * K) + '（第 k 个谐波占一对独立坐标）',
          'Parseval 校验（k≤60）': 'c₀² + ΣE（k≤60） = ' + fmt(A.c0[0] * A.c0[0] + A.c0[1] * A.c0[1] + totalE, 5) + '；mean|γ|² = ' + fmt(ms, 5) + (ms - totalE > 1e-3 ? '（差值 = 被截掉的 k>60 高频能量）' : '')
        };
      }
    };
  }

  /* ================= 实验 I：自动寻找最有信息量的观察方向（D12） ================= */
  var SEARCH_CACHE = {};
  function getSearch(obj, metric) {
    var key = obj + ':' + metric;
    if (!SEARCH_CACHE[key]) SEARCH_CACHE[key] = Ob.search(obj, metric);
    return SEARCH_CACHE[key];
  }
  var METRIC_ZH = { area: '面积 |A|', variance: '方差 Var', sep: '分离度 sep', crossings: '自交点数' };
  var METRIC_NOTE = {
    area: '投影折线的有向面积绝对值；绕两遍（卷绕数 2）会重复计入，所以它不是"看到的面积"',
    variance: '投影点云到质心的均方距离；双频曲线在任何方向都恒为 1',
    sep: '相隔至少 12 个采样的点对，投影后距离的最小值；越大越不重叠',
    crossings: '投影折线严格自交的次数（非相邻线段）；越大越"缠"'
  };

  function stateI() {
    var obj = S.I.obj, metric = S.I.metric;
    var params = obj === 'harmonic4d'
      ? { alpha: S.I.alpha, beta: S.I.beta }
      : { az: S.I.az, el: S.I.el };
    var m = Ob.measure(obj, params);
    var sr = getSearch(obj, metric);
    var bestParams = sr.best.params;
    var bestPts = Ob.project(obj, bestParams);
    var pts3 = Ob.points(obj).map(function (v) { return v.slice(); });
    var pts = m.points.map(function (p, i) { return { t: (i / m.points.length) * TAU, v: p }; });
    var isH = obj === 'harmonic4d';
    return {
      type: 'curve', ambient: isH ? 4 : 3, intrinsic: 1, param: 1,
      pts: pts, proj2: m.points, proj3: pts3,
      basis: isH ? ObsBasisI(params) : Ob.planeBasis3(params.az, params.el),
      bestProj2: bestPts,
      search: sr,
      viewR: isH ? 1.6 : 1.35,
      eqTex: isH
        ? '\\Gamma(t)=(\\cos t,\\ \\sin t,\\ \\cos 2t,\\ \\sin 2t)\\n\\mathbf{b}_1=(\\cos\\alpha,0,\\sin\\alpha,0)\\n\\mathbf{b}_2=(0,\\cos\\beta,0,\\sin\\beta)'
        : '\\Gamma(t)=\\frac{1}{3}\\big((2+\\cos 3t)\\cos 2t,\\ (2+\\cos 3t)\\sin 2t,\\ \\sin 3t\\big)\\n \\mathbf{d}=(\\cos\\mathrm{el}\\cos\\mathrm{az},\\ \\cos\\mathrm{el}\\sin\\mathrm{az},\\ \\sin\\mathrm{el})',
      question: '要"看得最清楚"，应该选哪个角度？答案是唯一的吗？换一个目标函数（面积、方差、分离度、自交数），最佳角度还是同一个吗？',
      answer: '不是。目标函数不同，最佳角度就不一样：面积最大在四维双频的 (α,β)=(90°,90°)（2π≈6.28，是 (0,0) 的 2 倍）——但那里曲线绕了两遍，所有点几乎都成对重合；分离度最大反而在 (0°,0°)（0.209），那里投影就是单位圆、没有任何碰撞；方差则对 45 个角度扫描恒等于 1，根本挑不出方向。' +
        '所以"最有信息量"先要说明"对什么而言"：搜索只是在给定目标函数下做网格扫描 + 局部细化，给的是这个目标下的一个局部最优，不是唯一的"最佳视角"。',
      inv: function () {
        var curVal = metric === 'area' ? m.area : metric === 'variance' ? m.variance : metric === 'sep' ? m.sep : m.crossings;
        return {
          '对象': isH ? '四维双频曲线（R⁴）' : '三叶结（R³）',
          '目标函数': METRIC_ZH[metric] + ' — ' + METRIC_NOTE[metric],
          '当前方向': isH ? ('α=' + fmt(S.I.alpha / DEG, 1) + '°, β=' + fmt(S.I.beta / DEG, 1) + '°') : ('az=' + fmt(S.I.az / DEG, 1) + '°, el=' + fmt(S.I.el / DEG, 1) + '°'),
          '当前值': fmt(curVal, 4),
          '搜索最优': fmt(sr.best.value, 4) + ' @ ' + (isH
            ? ('α=' + fmt(bestParams.alpha / DEG, 2) + '°, β=' + fmt(bestParams.beta / DEG, 2) + '°')
            : ('az=' + fmt(bestParams.az / DEG, 2) + '°, el=' + fmt(bestParams.el / DEG, 2) + '°')),
          '碰撞对 / 自交': m.collisions + ' / ' + m.crossings,
          '注': '搜索 = 5° 网格扫描 + 局部细化（8 轮步长减半）；只保证该目标下的局部最优'
        };
      }
    };
  }
  /* 观察基（与实验 C 相同的混合）：b1=(cosα,0,sinα,0)，b2=(0,cosβ,0,sinβ) */
  function ObsBasisI(p) {
    return [
      [Math.cos(p.alpha), 0, Math.sin(p.alpha), 0],
      [0, Math.cos(p.beta), 0, Math.sin(p.beta)]
    ];
  }

  function currentState() {
    if (S.exp === 'A') return stateA();
    if (S.exp === 'B') return stateB();
    if (S.exp === 'C') return stateC();
    if (S.exp === 'D') return stateD();
    if (S.exp === 'E') return stateE();
    if (S.exp === 'F') return stateF();
    if (S.exp === 'G') return stateG();
    if (S.exp === 'H') return stateH();
    return stateI();
  }

  /* ================= 绘制 ================= */
  var lastState = null;

  /* 固定世界范围视图：[-R,R] 正方形居中，保证退化/缩短在画面上可见（几何事实不被自动缩放掩盖） */
  function fixedView(R, W, H, pad) {
    var p = pad === undefined ? 28 : pad;
    var scale = (Math.min(W, H) - 2 * p) / (2 * R);
    return {
      scale: scale, R: R,
      toPx: function (x, y) { return [W / 2 + x * scale, H / 2 - y * scale]; },
      toWorld: function (px, py) { return [(px - W / 2) / scale, -(py - H / 2) / scale]; }
    };
  }
  /* 当前实验 2D 画布的世界半径（悬停/导出与绘制共用） */
  function viewRadius(st) {
    return (st && st.viewR) || (S.exp === 'B' ? 1.25 : 1.35);
  }

  function closedPts(pts) { return pts.concat([pts[0]]); }

  function draw2D(st) {
    var cv = el('cv2d'), r = setupCanvas(cv), g = r.g, W = r.W, H = r.H;
    if (st.type === 'curve') {
      var R = st.viewR || (st.type === 'curve' && S.exp === 'B' ? 1.25 : 1.35);
      var view = fixedView(R, W, H);
      drawGrid(g, W, H, view);
      if (S.exp === 'G') {
        // 虚线：参考二维轮廓 γ（被投影的目标）
        var ref = contour2D(S.G.src);
        g.save(); g.setLineDash([6, 5]); g.strokeStyle = COL.mute; g.lineWidth = 1.4;
        drawPolyline(g, ref, view, COL.mute, 1.4);
        g.restore();
        label(g, S.G.twist ? '虚线 = 二维轮廓 γ；实线 = 扭转后三维来源的投影（已偏离 γ）' : '虚线 = 二维轮廓 γ；实线 = 三维来源 Γ 的投影（两者重合，逆问题不唯一）', 10, H - 16, COL.acc);
      }
      if (S.exp === 'H') {
        // 虚线：原始轮廓目标；实线：K 项傅里叶部分和
        g.save(); g.setLineDash([6, 5]);
        drawPolyline(g, closedPts(st.target), view, COL.mute, 1.5);
        g.restore();
      }
      if (S.exp === 'I' && st.bestProj2) {
        // 虚线：搜索得到的最优观察方向下的投影（对照）
        g.save(); g.setLineDash([7, 5]);
        drawPolyline(g, closedPts(st.bestProj2), view, COL.acc, 1.5);
        g.restore();
      }
      drawPolyline(g, closedPts(st.proj2), view, COL.blue, 2.2);
      if (S.hoverT !== null) {
        var idx = Math.round(S.hoverT / TAU * (st.proj2.length - 1));
        var p = st.proj2[idx];
        if (p) {
          var q = view.toPx(p[0], p[1]);
          g.save(); g.fillStyle = COL.acc; g.beginPath(); g.arc(q[0], q[1], 5.5, 0, TAU); g.fill(); g.restore();
          label(g, 't=' + fmt(st.pts[idx].t, 2), q[0] + 9, q[1] - 10, COL.acc);
        }
        if (S.exp === 'H' && st.target) {
          var tp = st.target[idx];
          if (tp) {
            var tq = view.toPx(tp[0], tp[1]);
            g.save(); g.strokeStyle = COL.mute; g.lineWidth = 2; g.beginPath(); g.arc(tq[0], tq[1], 4.5, 0, TAU); g.stroke(); g.restore();
          }
        }
      }
      if (st.crossings && st.crossings.length) {
        st.crossings.forEach(function (c) {
          var q = view.toPx(c[0], c[1]);
          g.save(); g.strokeStyle = COL.acc; g.lineWidth = 2.2; g.beginPath();
          g.arc(q[0], q[1], 6.5, 0, TAU); g.stroke(); g.restore();
        });
      }
      if (st.sliceRadius !== undefined) {
        label(g, (S.F.dim) + ' 维球切片 → ' + (S.F.dim - 1) + ' 维球，截面半径 r = ' + fmt(st.sliceRadius, 3), 10, H - 16, COL.acc);
        // 画球体大圆轮廓做参照
        g.save(); g.strokeStyle = COL.line; g.setLineDash([5, 4]); g.lineWidth = 1.2;
        var q0 = view.toPx(-1, -1), q1 = view.toPx(1, 1);
        g.beginPath(); g.arc((q0[0] + q1[0]) / 2, (q0[1] + q1[1]) / 2, (q1[0] - q0[0]) / 2, 0, TAU); g.stroke(); g.restore();
      }
      label(g, '二维投影 (u, v)', 10, 14, COL.mute);
      if (st.crossings) label(g, '交叉 ' + st.crossings.length + ' 个', 10, H - 16, COL.acc);
    } else {
      // 超立方体
      var viewD = makeView(st.proj2, W, H);
      drawGrid(g, W, H, viewD);
      st.edges.forEach(function (e, i) {
        var a = viewD.toPx(st.proj2[e[0]][0], st.proj2[e[0]][1]);
        var b = viewD.toPx(st.proj2[e[1]][0], st.proj2[e[1]][1]);
        var hi = S.hoverT !== null && (e[0] === S.hoverT || e[1] === S.hoverT);
        g.save(); g.strokeStyle = hi ? COL.acc : COL.blue; g.lineWidth = hi ? 2.2 : 1.4;
        g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); g.restore();
      });
      st.proj2.forEach(function (p, i) {
        var q = viewD.toPx(p[0], p[1]);
        g.save();
        g.fillStyle = (S.hoverT === i) ? COL.acc : COL.ink;
        g.beginPath(); g.arc(q[0], q[1], (S.hoverT === i) ? 4.5 : 2.6, 0, TAU); g.fill(); g.restore();
      });
      label(g, '四维旋转 → 三维 → 二维投影', 10, 14, COL.mute);
    }
  }

  /* 3D 视窗投影：persp=true 用透视相机，否则正交固定视图。
   * 先把点绕 X 轴转 pitch、绕 Y 轴转 yaw，再投影。 */
  function project3(p, yaw, pitch) {
    var r = DE.rotatePlane(p, 1, 2, pitch);
    r = DE.rotatePlane(r, 0, 2, yaw);
    if (!S.persp) return [r[0], r[1]];
    var dist = 6.0, fov = 50 * DEG;
    var pp = DE.projectPerspective([r[0], r[1], r[2]], { eye: [0, 0, dist], target: [0, 0, 0], up: [0, 1, 0], fov: fov, near: 0.1, aspect: 1 });
    if (!pp.visible) return null;
    // 透视结果 pp.x = f·x_c/z；乘 dist/f 换回「世界单位」：物体在 z≈dist 平面时坐标几乎不变，
    // 近大远小来自 1/z 项。fixedView(1.55) 的世界范围对透视与正交都适用。
    var f = 1 / Math.tan(fov / 2);
    return [pp.x * dist / f, pp.y * dist / f];
  }

  function draw3D(st) {
    var cv = el('cv3d'), r = setupCanvas(cv), g = r.g, W = r.W, H = r.H;
    var pts = st.type === 'curve' ? st.proj3 : st.vertices3;
    if (S.exp === 'F' && pts && pts.length) {
      // 把截面放到 z = h 平面上（st.proj3 只是截面圆本身），并加一个球心到截面圆心的连线提示
      pts = pts.map(function (p) {
        if (!p) return p;
        var q = p.slice();
        q[2] = S.F.h;
        return q;
      });
    }
    var yaw = S.exp === 'D' ? S.D.yaw : S.view3.yaw;
    var pitch = S.exp === 'D' ? S.D.pitch : S.view3.pitch;
    function rot(v) { return project3(v, yaw, pitch); }
    var view;
    if (S.exp === 'B' && !S.persp) {
      view = makeView(pts.map(rot), W, H, 26);
    } else {
      view = fixedView(1.55, W, H, 26);
    }
    drawGrid(g, W, H, view);
    if (st.type === 'curve') {
      drawPolyline(g, pts.map(rot), view, COL.blue, 2);
      if (S.hoverT !== null) {
        var idx = Math.round(S.hoverT / TAU * (pts.length - 1));
        var rp0 = rot(pts[idx]);
        if (rp0) {
          var q = view.toPx(rp0[0], rp0[1]);
          g.save(); g.fillStyle = COL.acc; g.beginPath(); g.arc(q[0], q[1], 5, 0, TAU); g.fill(); g.restore();
        }
      }
    } else {
      var rp = pts.map(rot);
      st.edges.forEach(function (e) {
        if (!rp[e[0]] || !rp[e[1]]) return;
        var a = view.toPx(rp[e[0]][0], rp[e[0]][1]);
        var b = view.toPx(rp[e[1]][0], rp[e[1]][1]);
        var hi = S.hoverT !== null && (e[0] === S.hoverT || e[1] === S.hoverT);
        g.save(); g.strokeStyle = hi ? COL.acc : COL.blue; g.lineWidth = hi ? 2 : 1.2;
        g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); g.restore();
      });
      rp.forEach(function (p, i) {
        if (!p) return;
        var q = view.toPx(p[0], p[1]);
        g.save(); g.fillStyle = S.hoverT === i ? COL.acc : COL.ink;
        g.beginPath(); g.arc(q[0], q[1], S.hoverT === i ? 4 : 2.2, 0, TAU); g.fill(); g.restore();
      });
    }
    var title = S.exp === 'C' ? '三维视窗：前三个坐标 (x, y, z)'
      : S.exp === 'E' ? '三维视窗：三叶结（拖动旋转）'
      : S.exp === 'F' ? '三维视窗：截面（点/边界圆位置）'
      : S.exp === 'G' ? '三维视窗：三维来源 Γ（Z 是隐藏自由度；俯视就是 γ）'
      : S.exp === 'H' ? '三维视窗：高维来源的前 3 个坐标 (v10, v11, v20)'
      : S.exp === 'I' ? (S.I.obj === 'harmonic4d' ? '三维视窗：四维双频曲线的前三个坐标' : '三维视窗：三叶结')
      : '三维视窗：空间曲线 / 线框';
    label(g, title + (S.persp ? ' · 透视' : ' · 正交'), 10, 14, COL.mute);
  }

  /* 实验 B 的三视图小画布 */
  function drawMini(prefix, pts2, title) {
    var cv = el('mini' + prefix);
    if (!cv) return;
    var r = setupCanvas(cv), g = r.g, W = r.W, H = r.H;
    var view = makeView(pts2, W, H, 16);
    drawGrid(g, W, H, view);
    drawPolyline(g, pts2, view, COL.blue, 1.8);
    label(g, title, 8, 12, COL.mute, 'left', 11);
  }

  /* ================= 信息面板 ================= */
  /* 公式 → 多行 MathML：eqTex 里用 \n 分行，窄面板里也能看全 */
  function eqML(tex) {
    if (!tex) return '';
    // 同时支持真实换行与源码里的 \\n 转义（eqTex 里写的是 '\\n' 两个字符）
    return String(tex).split(/\n|\\n/).map(function (line) {
      return MF.toMathML(line, true);
    }).join('');
  }

  /* 观察基（行 = 观察方向，列 = 原空间坐标）→ 原生 MathML 矩阵，数字为当前值 */
  function projMatrixML(st) {
    var body = st.basis.map(function (b) {
      return '<mtr>' + b.map(function (x) {
        var v = fmt(x, 3);
        return '<mtd><mstyle displaystyle="false"><mn>' + (v === '-0' ? '0' : v) + '</mn></mstyle></mtd>';
      }).join('') + '</mtr>';
    }).join('');
    var n = st.basis[0].length, k = st.basis.length;
    return '<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><mrow>' +
      '<mo stretchy="true">[</mo><mtable>' + body + '</mtable><mo stretchy="true">]</mo>' +
      '<mo>&#x2208;</mo><msup><mi mathvariant="normal">R</mi><mrow><mn>' + k + '</mn><mo>&#xD7;</mo><mn>' + n + '</mn></mrow></msup>' +
      '</mrow></math>';
  }

  /* 搜索面板：网格扫描的地形表（行=纵轴参数，列=横轴参数），标出当前与最优 */
  function renderSearchPanel(st) {
    var sr = st.search, g = sr.grid, isH = S.I.obj === 'harmonic4d';
    var cols = g.xs.length, rows = g.ys.length;
    var keys = sr.keys;
    var curX = isH ? S.I.alpha : S.I.az, curY = isH ? S.I.beta : S.I.el;
    // 找网格中离当前角度最近的格点
    function nearest(arr, v) { var bi = 0, bd = 1e9; for (var i = 0; i < arr.length; i++) { var d = Math.abs(arr[i] - v); if (d < bd) { bd = d; bi = i; } } return bi; }
    var cx = nearest(g.xs, curX), cy = nearest(g.ys, curY);
    var bx = nearest(g.xs, isH ? sr.best.params.alpha : sr.best.params.az);
    var by = nearest(g.ys, isH ? sr.best.params.beta : sr.best.params.el);
    var vals = []; g.values.forEach(function (r) { r.forEach(function (v) { vals.push(v); }); });
    var vmin = Math.min.apply(null, vals), vmax = Math.max.apply(null, vals);
    var html = '<h3>目标函数地形（' + METRIC_ZH[sr.metric] + '，' +
      (isH ? '行 β / 列 α' : '行 el / 列 az') + '，5° 网格）</h3>';
    html += '<div class="heat">';
    for (var y = rows - 1; y >= 0; y--) {
      for (var x = 0; x < cols; x++) {
        var v = g.values[y][x];
        var t = vmax > vmin ? (v - vmin) / (vmax - vmin) : 0.5;
        var bg = 'rgb(' + Math.round(245 - 105 * t) + ',' + Math.round(242 - 150 * t) + ',' + Math.round(232 - 190 * t) + ')';
        var hot = 0.5 + 0.5 * t;
        var cls = (x === cx && y === cy ? ' cur' : '') + (x === bx && y === by ? ' best' : '');
        html += '<i class="' + cls + '" style="background:' + bg + '" title="' +
          (isH ? 'α=' + fmt(g.xs[x] / DEG, 0) + '°, β=' + fmt(g.ys[y] / DEG, 0) + '°' : 'az=' + fmt(g.xs[x] / DEG, 0) + '°, el=' + fmt(g.ys[y] / DEG, 0) + '°') +
          ' → ' + fmt(v, 4) + '"></i>';
      }
    }
    html += '</div>';
    html += '<p class="status" style="margin:4px 0 0">深色 = 该目标下更大；<b>白框</b> = 当前方向最近格点；<b>橙框</b> = 网格最优。范围 ' + fmt(vmin, 4) + ' … ' + fmt(vmax, 4) + '。</p>';
    return html;
  }

  function renderInfo(st) {
    var box = el('info');
    var inv = st.inv ? st.inv() : {};
    var html = '';
    if (S.exp === 'I' && st.search) html += renderSearchPanel(st);
    html += '<div class="kv"><span>环境维度</span><b>' + st.ambient + '</b></div>';
    html += '<div class="kv"><span>内在维度</span><b>' + st.intrinsic + '</b></div>';
    html += '<div class="kv"><span>参数维度</span><b>' + st.param + '</b></div>';
    html += '<div class="kv"><span>观察维度</span><b>2（另附三维视窗）</b></div>';
    html += '<h3>数学表达</h3><div class="eqbox">' + eqML(st.eqTex) + '</div>';
    html += '<h3>观察基（行 = 观察方向，列 = 原空间坐标）</h3><div class="eqbox">' + projMatrixML(st) + '</div>';
    html += '<h3>不变量 / 性质</h3>';
    for (var k in inv) html += '<div class="kv"><span>' + k + '</span><b>' + inv[k] + '</b></div>';
    if (st.question) {
      html += '<h3>先预测，再验证</h3><details class="qa"><summary>' + st.question + '</summary><p>' + st.answer + '</p></details>';
    }
    if (S.hoverT !== null) {
      html += '<h3>当前采样点</h3>';
      if (st.type === 'curve') {
        var idx = Math.round(S.hoverT / TAU * (st.proj2.length - 1));
        var p = st.proj2[idx], v = st.pts[idx].v;
        html += '<div class="kv"><span>t</span><b>' + fmt(st.pts[idx].t, 5) + '</b></div>';
        html += '<div class="kv"><span>原空间坐标</span><b>' + vecStr(v, 4) + '</b></div>';
        html += '<div class="kv"><span>原始范数 ‖v‖</span><b>' + fmt(DE.norm(v), 6) + '</b></div>';
        html += '<div class="kv"><span>投影坐标</span><b>' + vecStr(p, 4) + '</b></div>';
        html += '<div class="kv"><span>投影范数</span><b>' + fmt(DE.norm(p), 6) + '</b></div>';
        // 与 t+π 的点对比：原空间距离 2‖v‖ 一半？对四维双频，t 与 t+π 的距离可解析
        var idx2 = (idx + Math.floor((st.proj2.length - 1) / 2)) % (st.proj2.length - 1);
        var v2 = st.pts[idx2].v, p2 = st.proj2[idx2];
        html += '<div class="kv"><span>对径点原空间距离</span><b>' + fmt(DE.distance(v, v2), 6) + '</b></div>';
        html += '<div class="kv"><span>对径点投影距离</span><b>' + fmt(DE.distance(p, p2), 6) + '</b></div>';
      } else {
        var i = Math.floor(S.hoverT);
        html += '<div class="kv"><span>顶点</span><b>#' + i + '</b></div>';
        html += '<div class="kv"><span>四维坐标</span><b>' + vecStr(st.vertices4[i], 4) + '</b></div>';
        html += '<div class="kv"><span>三维坐标</span><b>' + vecStr(st.vertices3[i], 4) + '</b></div>';
      }
    }
    box.innerHTML = html;
  }

  /* ================= 控件面板 ================= */
  /* 若标签里有 $...$ 段则排成行内公式（课本风格），否则原样输出 */
  function labelHtml(text) {
    var t = String(text || '');
    if (t.indexOf('$') < 0) return t;
    return t.replace(/\$([^$]+)\$/g, function (m, tex) { return MF.toMathML(tex, false); });
  }
  function sliderRow(id, labelText, value, min, max, step, unit) {
    return '<div class="row"><label for="' + id + '">' + labelHtml(labelText) + '</label>' +
      '<input type="range" id="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + value + '">' +
      '<output id="' + id + 'v">' + fmt(value, 2) + (unit || '') + '</output></div>';
  }

  function renderControls() {
    var c = el('controls'), html = '';
    if (S.exp === 'A') {
      html += sliderRow('A_th', '倾斜 θ（绕 x 轴，yz 平面）', Math.round(S.A.th / DEG), -90, 90, 1, '°');
      html += sliderRow('A_ph', '倾斜 φ（绕 y 轴，xz 平面）', Math.round(S.A.ph / DEG), -90, 90, 1, '°');
      html += '<div class="chips"><button type="button" data-preset="A_flat">θ=0°（正视圆）</button><button type="button" data-preset="A_45">θ=45°</button><button type="button" data-preset="A_90">θ=90°（线段）</button></div>';
    } else if (S.exp === 'B') {
      html += sliderRow('B_pitch', '螺距 a', S.B.pitch, 0.05, 1.0, 0.01, '');
      html += sliderRow('B_turns', '圈数 n', S.B.turns, 1, 6, 1, '');
      html += sliderRow('B_view', '观察旋转（绕 X 轴）', Math.round(S.B.viewTh / DEG), -90, 90, 1, '°');
    } else if (S.exp === 'C') {
      html += '<h4>四维旋转：六个基本坐标平面</h4>';
      PLANE_KEYS.forEach(function (k) {
        html += sliderRow('C_' + k[0], PLANE_NAMES[k[0]] + ' 平面', Math.round(S.C.planes[k[0]] / DEG), -180, 180, 1, '°');
      });
      html += '<h4>观察基混合</h4>';
      html += sliderRow('C_alpha', 'α：$u = x\\cos\\alpha + z\\sin\\alpha$', Math.round(S.C.alpha / DEG), 0, 90, 1, '°');
      html += sliderRow('C_beta', 'β：$v = y\\cos\\beta + w\\sin\\beta$', Math.round(S.C.beta / DEG), 0, 90, 1, '°');
      html += '<div class="chips"><button type="button" data-preset="C_circle">圆</button><button type="button" data-preset="C_eight">八字</button><button type="button" data-preset="C_inner">内环</button><button type="button" data-preset="C_twice">绕两遍</button></div>';
    } else if (S.exp === 'G') {
      html += '<h4>二维轮廓（被投影的目标）</h4>';
      html += '<div class="chips"><button type="button" data-gsrc="circle">圆</button><button type="button" data-gsrc="eight">八字</button><button type="button" data-gsrc="flower">三叶花边</button></div>';
      html += '<h4>三维来源（Z 方向的高度）</h4>';
      html += '<div class="chips"><button type="button" data-glift="arch">拱形 sin s</button><button type="button" data-glift="wave">波纹 sin 2s</button><button type="button" data-glift="tent">帐篷（尖折）</button></div>';
      html += sliderRow('G_amp', '高度振幅 A', S.G.amp, 0, 1.2, 0.05, '');
      html += sliderRow('G_twist', '径向扭转', S.G.twist, 0, 180, 1, '°');
      html += '<p class="status" style="margin:6px 0 0">虚线 = 二维轮廓 γ；实线 = 三维来源的 XY 投影。扭转 0° 时两者完全重合——同一条 γ 有多个三维来源（逆问题不唯一）；扭转 > 0° 时实线偏离 γ，说明“来源”还可以被扭成别的立体。</p>';
    } else if (S.exp === 'F') {
      html += '<h4>高维球截面</h4>';
      html += '<div class="chips"><button type="button" data-preset="F_dim3">3 维球 → 圆</button><button type="button" data-preset="F_dim4">4 维球 → 3 维球</button><button type="button" data-preset="F_dim5">5 维球 → 4 维球</button></div>';
      html += sliderRow('F_h', '切片位置 h', S.F.h, -1, 1, 0.01, '');
      html += sliderRow('F_dim', '环境维度 n', S.F.dim, 3, 5, 1, '');
    } else if (S.exp === 'H') {
      html += '<h4>目标轮廓（平面上的形状）</h4>';
      html += '<div class="chips">';
      Fou.shapeNames.forEach(function (nm) {
        html += '<button type="button" data-hshape="' + nm + '"' + (S.H.shape === nm ? ' class="on"' : '') + '>' + Fou.shapeZh[nm] + '</button>';
      });
      html += '</div>';
      html += '<h4>用多少个谐波来近似</h4>';
      html += sliderRow('H_K', '谐波项数 K', S.H.K, 1, 12, 1, '');
      html += '<div class="chips"><button type="button" data-hmode="energy"' + (S.H.mode === 'energy' ? ' class="on"' : '') + '>按能量选 K 项</button><button type="button" data-hmode="order"' + (S.H.mode === 'order' ? ' class="on"' : '') + '>按阶 k=1..K</button></div>';
      html += '<p class="status" style="margin:6px 0 0">虚线 = 目标轮廓 γ；实线 = K 项傅里叶部分和 γ<sub>K</sub>。每个谐波占自己独立的一对坐标，K 项谐波就是 ℝ<sup>2K</sup> 里的一条曲线，沿对角平面投影回二维就是 γ<sub>K</sub>。</p>';
    } else if (S.exp === 'I') {
      html += '<h4>被观察的对象</h4>';
      html += '<div class="chips"><button type="button" data-iobj="harmonic4d"' + (S.I.obj === 'harmonic4d' ? ' class="on"' : '') + '>四维双频曲线</button><button type="button" data-iobj="trefoil"' + (S.I.obj === 'trefoil' ? ' class="on"' : '') + '>三叶结</button></div>';
      html += '<h4>“信息量”按什么定义</h4>';
      html += '<div class="chips">';
      Ob.METRICS.forEach(function (mt) {
        html += '<button type="button" data-imetric="' + mt + '"' + (S.I.metric === mt ? ' class="on"' : '') + '>' + METRIC_ZH[mt] + '</button>';
      });
      html += '</div>';
      if (S.I.obj === 'harmonic4d') {
        html += sliderRow('I_alpha', 'α：$u = x\\cos\\alpha + z\\sin\\alpha$', Math.round(S.I.alpha / DEG), 0, 180, 1, '°');
        html += sliderRow('I_beta', 'β：$v = y\\cos\\beta + w\\sin\\beta$', Math.round(S.I.beta / DEG), 0, 180, 1, '°');
      } else {
        html += sliderRow('I_az', '方位角 az', Math.round(S.I.az / DEG), -180, 180, 1, '°');
        html += sliderRow('I_el', '仰角 el', Math.round(S.I.el / DEG), -90, 90, 1, '°');
      }
      html += '<div class="chips"><button type="button" data-preset="I_best">跳到搜索最优</button><button type="button" data-preset="I_reset">回到 (0, 0)</button></div>';
      html += '<p class="status" style="margin:6px 0 0">蓝实线 = 当前方向下的投影；橙虚线 = 搜索最优方向下的投影。换一个目标函数，最优方向通常也会变。</p>';
    } else if (S.exp === 'D') {
      html += '<h4>四维旋转：六个基本坐标平面</h4>';
      PLANE_KEYS.forEach(function (k) {
        html += sliderRow('D_' + k[0], PLANE_NAMES[k[0]] + ' 平面', Math.round(S.D.planes[k[0]] / DEG), -180, 180, 1, '°');
      });
      html += '<h4>三维线框视角</h4>';
      html += sliderRow('D_yaw', '偏航 yaw', Math.round(S.D.yaw / DEG), -180, 180, 1, '°');
      html += sliderRow('D_pitch', '俯仰 pitch', Math.round(S.D.pitch / DEG), -90, 90, 1, '°');
    } else {
      html += '<h4>投影倾斜</h4>';
      html += sliderRow('E_tilt', '倾斜 α（绕 X 轴）', Math.round(S.E.tilt / DEG), -90, 90, 1, '°');
      html += '<div class="chips"><button type="button" data-preset="E_0">α=0°（无交叉）</button><button type="button" data-preset="E_30">α=30°（3 个交叉）</button><button type="button" data-preset="E_60">α=60°</button><button type="button" data-preset="E_90">α=90°</button></div>';
    }
    if (S.exp !== 'D') {
      html += '<h4>三维视窗视角（可直接拖动画布）</h4>';
      html += sliderRow('V3_yaw', '偏航 yaw', Math.round(S.view3.yaw / DEG), -180, 180, 1, '°');
      html += sliderRow('V3_pitch', '俯仰 pitch', Math.round(S.view3.pitch / DEG), -90, 90, 1, '°');
    }
    html += '<label class="chk"><input type="checkbox" id="optPersp"' + (S.persp ? ' checked' : '') + '> 三维视窗用透视投影（取消为正交）</label>';
    c.innerHTML = html;
  }

  function wireControls() {
    var c = el('controls');
    c.querySelectorAll('input[type=range]').forEach(function (inp) {
      on(inp, 'input', function () {
        var id = inp.id, v = +inp.value, out = el(id + 'v');
        if (out) out.textContent = (id === 'F_h' || id === 'F_dim' || id === 'B_turns' || id === 'B_pitch' || id === 'G_amp') ? fmt(v, id === 'F_h' || id === 'G_amp' ? 2 : 0) : fmt(v, 0) + '°';
        if (id === 'A_th') S.A.th = v * DEG;
        else if (id === 'A_ph') S.A.ph = v * DEG;
        else if (id === 'B_pitch') { S.B.pitch = v; if (out) out.textContent = fmt(v, 2); }
        else if (id === 'B_turns') { S.B.turns = v; if (out) out.textContent = String(v); }
        else if (id === 'B_view') S.B.viewTh = v * DEG;
        else if (id.indexOf('C_') === 0) {
          var key = id.slice(2);
          if (key === 'alpha') S.C.alpha = v * DEG;
          else if (key === 'beta') S.C.beta = v * DEG;
          else S.C.planes[key] = v * DEG;
        } else if (id.indexOf('D_') === 0) {
          var k2 = id.slice(2);
          if (k2 === 'yaw') S.D.yaw = v * DEG;
          else if (k2 === 'pitch') S.D.pitch = v * DEG;
          else S.D.planes[k2] = v * DEG;
        } else if (id === 'E_tilt') S.E.tilt = v * DEG;
        else if (id === 'G_amp') S.G.amp = v;
        else if (id === 'G_twist') S.G.twist = v;
        else if (id === 'F_h') S.F.h = v;
        else if (id === 'F_dim') S.F.dim = Math.round(v);
        else if (id === 'H_K') { S.H.K = Math.round(v); if (out) out.textContent = String(S.H.K); }
        else if (id === 'I_alpha') S.I.alpha = v * DEG;
        else if (id === 'I_beta') S.I.beta = v * DEG;
        else if (id === 'I_az') S.I.az = v * DEG;
        else if (id === 'I_el') S.I.el = v * DEG;
        else if (id === 'V3_yaw') S.view3.yaw = v * DEG;
        else if (id === 'V3_pitch') S.view3.pitch = v * DEG;
        S.playing = false;
        redraw();
      });
    });
    var chk = el('optPersp');
    if (chk) on(chk, 'change', function () { S.persp = chk.checked; redraw(); });
    c.querySelectorAll('button[data-preset]').forEach(function (b) {
      on(b, 'click', function () { applyPreset(b.getAttribute('data-preset')); });
    });
    c.querySelectorAll('button[data-hshape]').forEach(function (b) {
      on(b, 'click', function () { S.H.shape = b.getAttribute('data-hshape'); renderControls(); wireControls(); redraw(); });
    });
    c.querySelectorAll('button[data-hmode]').forEach(function (b) {
      on(b, 'click', function () { S.H.mode = b.getAttribute('data-hmode'); renderControls(); wireControls(); redraw(); });
    });
    c.querySelectorAll('button[data-iobj]').forEach(function (b) {
      on(b, 'click', function () {
        S.I.obj = b.getAttribute('data-iobj');
        renderControls(); wireControls(); redraw();
      });
    });
    c.querySelectorAll('button[data-imetric]').forEach(function (b) {
      on(b, 'click', function () { S.I.metric = b.getAttribute('data-imetric'); renderControls(); wireControls(); redraw(); });
    });
    c.querySelectorAll('button[data-gsrc]').forEach(function (b) {
      on(b, 'click', function () { S.G.src = b.getAttribute('data-gsrc'); renderControls(); wireControls(); redraw(); });
    });
    c.querySelectorAll('button[data-glift]').forEach(function (b) {
      on(b, 'click', function () { S.G.lift = b.getAttribute('data-glift'); renderControls(); wireControls(); redraw(); });
    });
  }
  function applyPreset(p) {
    if (p === 'A_flat') { S.A.th = 0; S.A.ph = 0; }
    else if (p === 'A_45') { S.A.th = 45 * DEG; S.A.ph = 0; }
    else if (p === 'A_90') { S.A.th = 90 * DEG; S.A.ph = 0; }
    else if (p === 'C_circle') { S.C.alpha = 0; S.C.beta = 0; zeroCPlanes(); }
    else if (p === 'C_eight') { S.C.alpha = 0; S.C.beta = 90 * DEG; zeroCPlanes(); }
    else if (p === 'C_inner') { S.C.alpha = 45 * DEG; S.C.beta = 45 * DEG; zeroCPlanes(); }
    else if (p === 'C_twice') { S.C.alpha = 90 * DEG; S.C.beta = 90 * DEG; zeroCPlanes(); }
    else if (p === 'E_0') S.E.tilt = 0;
    else if (p === 'E_30') S.E.tilt = 30 * DEG;
    else if (p === 'E_60') S.E.tilt = 60 * DEG;
    else if (p === 'E_90') S.E.tilt = 90 * DEG;
    else if (p === 'F_dim3') { S.F.dim = 3; S.F.h = 0.4; }
    else if (p === 'F_dim4') { S.F.dim = 4; S.F.h = 0.4; }
    else if (p === 'F_dim5') { S.F.dim = 5; S.F.h = 0.4; }
    else if (p === 'I_best') {
      var sr = getSearch(S.I.obj, S.I.metric), bp = sr.best.params;
      if (S.I.obj === 'harmonic4d') { S.I.alpha = bp.alpha; S.I.beta = bp.beta; }
      else { S.I.az = bp.az; S.I.el = bp.el; }
    }
    else if (p === 'I_reset') { S.I.alpha = 0; S.I.beta = 0; S.I.az = 0; S.I.el = 0; }
    renderControls(); wireControls();
    redraw();
  }
  function zeroCPlanes() {
    for (var k in S.C.planes) S.C.planes[k] = 0;
  }

  /* ================= 主重绘 ================= */
  function redraw() {
    var st = currentState();
    lastState = st;
    draw2D(st);
    draw3D(st);
    if (S.exp === 'B' && st.mini) {
      drawMini('XY', st.mini.XY, 'XY 投影（圆）');
      drawMini('XZ', st.mini.XZ, 'XZ 投影（正弦）');
      drawMini('YZ', st.mini.YZ, 'YZ 投影（正弦）');
    }
    el('miniWrap').style.display = (S.exp === 'B') ? 'grid' : 'none';
    renderInfo(st);
    var eqNow = el('status');
    if (eqNow) eqNow.textContent = '实验 ' + S.exp + ' · ' + (S.playing ? '播放中' : '已暂停') + ' · 三维视窗 ' + (S.persp ? '透视' : '正交') + ' · 直接拖动画布可旋转视角';
  }

  /* ================= 交互：悬停联动 ================= */
  function bindHover() {
    var cv = el('cv2d');
    var hoverQueued = false;
    on(cv, 'mousemove', function (ev) {
      if (hoverQueued) return;
      hoverQueued = true;
      var evx = ev.clientX, evy = ev.clientY;
      requestAnimationFrame(function () { hoverQueued = false; handleHover(evx, evy); });
    });
    function handleHover(clientX, clientY) {
      var st = lastState; if (!st) return;
      var rect = cv.getBoundingClientRect();
      var mx = clientX - rect.left, my = clientY - rect.top;
      var W = cv.clientWidth, H = cv.clientHeight;
      if (st.type === 'polyline') return;
      if (st.type === 'curve') {
        var pts2 = st.proj2;
        // 反查：在投影点上找最近；若有多个（多对一），取第一个并提示
        var view = fixedView(viewRadius(st), W, H);
        var best = -1, bd = 1e9;
        for (var i = 0; i < pts2.length; i++) {
          var q = view.toPx(pts2[i][0], pts2[i][1]);
          var dd = (q[0] - mx) * (q[0] - mx) + (q[1] - my) * (q[1] - my);
          if (dd < bd) { bd = dd; best = i; }
        }
        if (best >= 0) { S.hoverT = st.pts[best].t; redraw(); }
      } else {
        var viewD = fixedView(1.35, W, H);
        var bi = -1, bdd = 1e9;
        for (var j = 0; j < st.proj2.length; j++) {
          var q2 = viewD.toPx(st.proj2[j][0], st.proj2[j][1]);
          var dd2 = (q2[0] - mx) * (q2[0] - mx) + (q2[1] - my) * (q2[1] - my);
          if (dd2 < bdd) { bdd = dd2; bi = j; }
        }
        if (bi >= 0 && bdd < 28 * 28) { S.hoverT = bi; redraw(); } else if (S.hoverT !== null) { S.hoverT = null; redraw(); }
      }
    }
    on(cv, 'mouseleave', function () { S.hoverT = null; redraw(); });
  }

  /* ================= 交互：拖拽改变观察方向 / 三维视角 ================= */
  function setRangeValue(id, v) {
    var e = el(id); if (!e) return;
    if (Math.abs(+e.value - v) < 0.5) return;
    e.value = v;
    var o = el(id + 'v'); if (o) o.textContent = fmt(v, 0) + '°';
  }

  function bindDrag() {
    var cv2 = el('cv2d'), cv3 = el('cv3d');

    function drag(elCanvas, moveFn, endFn) {
      var dragging = false, lx = 0, ly = 0;
      on(elCanvas, 'pointerdown', function (ev) {
        dragging = true; lx = ev.clientX; ly = ev.clientY;
        elCanvas.style.cursor = 'grabbing';
        if (elCanvas.setPointerCapture) { try { elCanvas.setPointerCapture(ev.pointerId); } catch (e) {} }
        ev.preventDefault();
      });
      on(elCanvas, 'pointermove', function (ev) {
        if (!dragging) return;
        moveFn(ev.clientX - lx, ev.clientY - ly);
        lx = ev.clientX; ly = ev.clientY;
        S.playing = false; // 手动拖动即暂停动画
        redraw();
      });
      function up(ev) {
        if (!dragging) return;
        dragging = false; elCanvas.style.cursor = '';
        if (endFn) endFn();
      }
      on(elCanvas, 'pointerup', up);
      on(elCanvas, 'pointercancel', up);
    }

    function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }

    function nudge(which, dx, dy) {
      if (which === 'A') {
        S.A.th = clamp(S.A.th + dy * 0.008, -Math.PI / 2, Math.PI / 2);
        S.A.ph = clamp(S.A.ph + dx * 0.008, -Math.PI / 2, Math.PI / 2);
        setRangeValue('A_th', Math.round(S.A.th / DEG));
        setRangeValue('A_ph', Math.round(S.A.ph / DEG));
      } else if (which === 'B') {
        S.B.viewTh = clamp(S.B.viewTh + dx * 0.008, -Math.PI / 2, Math.PI / 2);
        setRangeValue('B_view', Math.round(S.B.viewTh / DEG));
      } else if (which === 'C') {
        S.C.alpha = clamp(S.C.alpha + dx * 0.008, 0, Math.PI / 2);
        S.C.beta = clamp(S.C.beta + dy * 0.008, 0, Math.PI / 2);
        setRangeValue('C_alpha', Math.round(S.C.alpha / DEG));
        setRangeValue('C_beta', Math.round(S.C.beta / DEG));
      } else if (which === 'E') {
        S.E.tilt = clamp(S.E.tilt + dx * 0.008, -Math.PI / 2, Math.PI / 2);
        setRangeValue('E_tilt', Math.round(S.E.tilt / DEG));
      } else if (which === 'F') {
        S.F.h = clamp(S.F.h + dx * 0.008, -1, 1);
        var eh = el('F_h'); if (eh) eh.value = S.F.h; var oh = el('F_hv'); if (oh) oh.textContent = fmt(S.F.h, 2);
      } else if (which === 'G') {
        S.G.twist = clamp(S.G.twist + dx * 0.3, 0, 180);
        setRangeValue('G_twist', Math.round(S.G.twist));
      } else if (which === 'H') {
        S.H.K = clamp(S.H.K + Math.round(dx * 0.05), 1, 12);
        var ek = el('H_K'); if (ek) ek.value = S.H.K; var ok = el('H_Kv'); if (ok) ok.textContent = String(S.H.K);
      } else if (which === 'I') {
        if (S.I.obj === 'harmonic4d') {
          S.I.alpha = clamp(S.I.alpha + dx * 0.008, 0, Math.PI);
          S.I.beta = clamp(S.I.beta + dy * 0.008, 0, Math.PI);
          setRangeValue('I_alpha', Math.round(S.I.alpha / DEG));
          setRangeValue('I_beta', Math.round(S.I.beta / DEG));
        } else {
          S.I.az = clamp(S.I.az + dx * 0.008, -Math.PI, Math.PI);
          S.I.el = clamp(S.I.el + dy * 0.008, -Math.PI / 2, Math.PI / 2);
          setRangeValue('I_az', Math.round(S.I.az / DEG));
          setRangeValue('I_el', Math.round(S.I.el / DEG));
        }
      }
      // D：拖 2D 不改变超立方体（它的旋转在四维，见滑块）
    }
    function nudge3(dx, dy) {
      if (S.exp === 'D') {
        S.D.yaw = clamp(S.D.yaw + dx * 0.008, -Math.PI, Math.PI);
        S.D.pitch = clamp(S.D.pitch + dy * 0.008, -Math.PI / 2, Math.PI / 2);
        setRangeValue('D_yaw', Math.round(S.D.yaw / DEG));
        setRangeValue('D_pitch', Math.round(S.D.pitch / DEG));
      } else {
        S.view3.yaw = clamp(S.view3.yaw + dx * 0.008, -Math.PI, Math.PI);
        S.view3.pitch = clamp(S.view3.pitch + dy * 0.008, -Math.PI / 2, Math.PI / 2);
        setRangeValue('V3_yaw', Math.round(S.view3.yaw / DEG));
        setRangeValue('V3_pitch', Math.round(S.view3.pitch / DEG));
      }
    }
    /* 测试入口：直接驱动与拖拽相同的位移逻辑 */
    function nudgeTest(canvas, dx, dy) {
      if (canvas === 'V3') nudge3(dx, dy); else nudge(canvas, dx, dy);
      redraw();
    }
    drag(cv2, function (dx, dy) { nudge(S.exp, dx, dy); });
    drag(cv3, function (dx, dy) { nudge3(dx, dy); });
    return nudgeTest;
  }

  /* ================= 播放/暂停/复位 ================= */
  var rafId = null, lastDraw = 0;
  function tick(ts) {
    if (!S.playing) { rafId = null; return; }
    if (ts && ts - lastDraw < 33) { rafId = requestAnimationFrame(tick); return; }
    lastDraw = ts || 0;
    S.t += 0.033;
    if (S.exp === 'B') { S.B.viewTh = S.t * 0.6; }
    if (S.exp === 'C') { S.C.planes.xw = S.t * 0.7; S.C.planes.yz = S.t * 0.45; }
    if (S.exp === 'D') { S.D.planes.xw = S.t * 0.8; S.D.yaw = S.t * 0.5; }
    if (S.exp === 'A') { S.A.th = Math.sin(S.t) * Math.PI / 2; }
    if (S.exp === 'E') { S.E.tilt = Math.PI / 4 + Math.sin(S.t * 0.8) * Math.PI / 4; }
    if (S.exp === 'F') { S.F.h = Math.sin(S.t * 0.6) * 0.99; }
    if (S.exp === 'G') { S.view3.yaw = 0.6 + Math.sin(S.t * 0.4) * 0.5; }
    if (S.exp === 'H') { S.H.K = 1 + Math.round(5 + 5 * Math.sin(S.t * 0.7)); }
    if (S.exp === 'I') {
      if (S.I.obj === 'harmonic4d') { S.I.alpha = (Math.sin(S.t * 0.5) * 0.5 + 0.5) * 180 * DEG; S.I.beta = (Math.cos(S.t * 0.37) * 0.5 + 0.5) * 180 * DEG; }
      else { S.I.az = Math.sin(S.t * 0.4) * 180 * DEG; S.I.el = Math.sin(S.t * 0.6) * 90 * DEG; }
    }
    // 同步滑块值
    syncSliders();
    redraw();
    rafId = requestAnimationFrame(tick);
  }
  function syncSliders() {
    var set = function (id, v) { var e = el(id); if (e) { e.value = v; var o = el(id + 'v'); if (o) o.textContent = fmt(+v, 0) + '°'; } };
    if (S.exp === 'A') set('A_th', Math.round(S.A.th / DEG));
    if (S.exp === 'B') set('B_view', Math.round(S.B.viewTh / DEG));
    if (S.exp === 'C') { set('C_xw', Math.round(S.C.planes.xw / DEG)); set('C_yz', Math.round(S.C.planes.yz / DEG)); }
    if (S.exp === 'D') { set('D_xw', Math.round(S.D.planes.xw / DEG)); set('D_yaw', Math.round(S.D.yaw / DEG)); }
    if (S.exp === 'E') set('E_tilt', Math.round(S.E.tilt / DEG));
    if (S.exp === 'F') { var e1 = el('F_h'); if (e1) { e1.value = S.F.h; } var o1 = el('F_hv'); if (o1) o1.textContent = fmt(S.F.h, 2); }
    if (S.exp === 'H') { var ek = el('H_K'); if (ek) { ek.value = S.H.K; var ok = el('H_Kv'); if (ok) ok.textContent = String(S.H.K); } }
    if (S.exp === 'I') {
      if (S.I.obj === 'harmonic4d') { set('I_alpha', Math.round(S.I.alpha / DEG)); set('I_beta', Math.round(S.I.beta / DEG)); }
      else { set('I_az', Math.round(S.I.az / DEG)); set('I_el', Math.round(S.I.el / DEG)); }
    }
  }
  function togglePlay() {
    S.playing = !S.playing;
    if (S.playing) { if (!rafId) rafId = requestAnimationFrame(tick); }
    else if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    redraw();
  }

  function resetAll() {
    S.playing = false; if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    S.t = 0; S.hoverT = null;
    S.A = { th: 30 * DEG, ph: 0 };
    S.B = { pitch: 0.35, turns: 2, viewTh: 0.9 };
    S.C = { planes: { xy: 0, xz: 0, xw: 0, yz: 0, yw: 0, zw: 0 }, alpha: 0, beta: 0 };
    S.D = { planes: { xy: 0, xz: 0, xw: 0.6, yz: 0, yw: 0, zw: 0 }, yaw: 0.55, pitch: 0.35 };
    S.E = { tilt: 30 * DEG };
    S.F = { h: 0, dim: 4 };
    S.G = { src: 'circle', lift: 'arch', amp: 0.5, twist: 30 };
    S.H = { shape: 'square', K: 4, mode: 'energy' };
    S.I = { obj: 'harmonic4d', metric: 'area', alpha: 0, beta: 0, az: 0, el: 60 * DEG };
    S.view3 = { yaw: 0.6, pitch: 0.35 };
    S.persp = true;
    renderControls(); wireControls(); redraw();
  }

  /* ================= 配置导入/导出 ================= */
  function exportConfig() {
    return {
      schemaVersion: '0.1.0',
      experiment: S.exp,
      A: S.A, B: S.B, C: S.C, D: S.D, E: S.E, F: S.F, G: S.G, H: S.H, I: S.I,
      persp: S.persp, view3: S.view3,
      samples: S.samples
    };
  }
  function importConfig(cfg) {
    if (!cfg || typeof cfg !== 'object') throw new Error('配置必须是 JSON 对象');
    if (cfg.experiment && 'ABCDEFGHI'.indexOf(cfg.experiment) >= 0) S.exp = cfg.experiment;
    if (cfg.A) S.A = Object.assign({ th: 0, ph: 0 }, cfg.A);
    if (cfg.B) S.B = Object.assign({ pitch: 0.35, turns: 2, viewTh: 0 }, cfg.B);
    if (cfg.C && cfg.C.planes) S.C = { planes: Object.assign({ xy: 0, xz: 0, xw: 0, yz: 0, yw: 0, zw: 0 }, cfg.C.planes), alpha: cfg.C.alpha || 0, beta: cfg.C.beta || 0 };
    if (cfg.D && cfg.D.planes) S.D = { planes: Object.assign({ xy: 0, xz: 0, xw: 0, yz: 0, yw: 0, zw: 0 }, cfg.D.planes), yaw: cfg.D.yaw || 0, pitch: cfg.D.pitch || 0 };
    if (cfg.E) S.E = Object.assign({ tilt: 0 }, cfg.E);
    if (cfg.F) S.F = Object.assign({ h: 0, dim: 4 }, cfg.F);
    if (cfg.G) S.G = Object.assign({ src: 'circle', lift: 'arch', amp: 0.5, twist: 30 }, cfg.G);
    if (cfg.H) S.H = Object.assign({ shape: 'square', K: 4, mode: 'energy' }, cfg.H);
    if (cfg.I) S.I = Object.assign({ obj: 'harmonic4d', metric: 'area', alpha: 0, beta: 0, az: 0, el: 60 * DEG }, cfg.I);
    if (cfg.view3) S.view3 = Object.assign({ yaw: 0.6, pitch: 0.35 }, cfg.view3);
    if (typeof cfg.persp === 'boolean') S.persp = cfg.persp;
    if (cfg.samples) S.samples = cfg.samples;
    S.hoverT = null; S.playing = false;
    renderControls(); wireControls(); redraw();
  }

  /* ================= 导出 PNG / SVG ================= */
  function exportPNG() {
    var cv = el('cv2d');
    var a = document.createElement('a');
    a.download = 'abc-dimension-' + S.exp + '.png';
    a.href = cv.toDataURL('image/png');
    a.click();
  }
  function exportSVG() {
    var st = lastState;
    if (!st) return;
    var cv = el('cv2d'), W = cv.clientWidth || 480, H = cv.clientHeight || 320;
    var view = fixedView(viewRadius(st), W, H);
    var pts = st.type === 'curve' ? st.proj2 : st.proj2;
    function pathOf(list, closed) {
      var arr = closed && list.length ? list.concat([list[0]]) : list;
      return arr.map(function (p, i) {
        var q = view.toPx(p[0], p[1]);
        return (i ? 'L' : 'M') + fmt(q[0], 2) + ' ' + fmt(q[1], 2);
      }).join(' ');
    }
    var d = pathOf(pts, true);
    var extra = '';
    if (S.exp === 'H' && st.target) {
      extra += '<path d="' + pathOf(st.target, true) + '" fill="none" stroke="#6a6155" stroke-width="1.5" stroke-dasharray="6 5"/>';
    }
    if (S.exp === 'I' && st.bestProj2) {
      extra += '<path d="' + pathOf(st.bestProj2, true) + '" fill="none" stroke="#b3541e" stroke-width="1.5" stroke-dasharray="7 5"/>';
    }
    if (st.crossings && st.crossings.length) {
      extra += st.crossings.map(function (c) {
        var q = view.toPx(c[0], c[1]);
        return '<circle cx="' + fmt(q[0], 2) + '" cy="' + fmt(q[1], 2) + '" r="6.5" fill="none" stroke="#b3541e" stroke-width="2.2"/>';
      }).join('');
    }
    if (st.sliceRadius !== undefined) {
      var q0 = view.toPx(-1, -1), q1 = view.toPx(1, 1);
      extra += '<circle cx="' + fmt((q0[0] + q1[0]) / 2, 1) + '" cy="' + fmt((q0[1] + q1[1]) / 2, 1) + '" r="' + fmt((q1[0] - q0[0]) / 2, 1) + '" fill="none" stroke="#e4e0d6" stroke-width="1.4" stroke-dasharray="5 4"/>';
      extra += '<text x="10" y="' + (H - 14) + '" fill="#b3541e" font-size="13" font-family="Segoe UI,sans-serif">' + (S.F.dim) + 'D ball slice → ' + (S.F.dim - 1) + 'D, r = ' + fmt(st.sliceRadius, 3) + '</text>';
    }
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">' +
      '<rect width="100%" height="100%" fill="#faf9f6"/>' +
      '<path d="' + d + '" fill="none" stroke="#2b4f81" stroke-width="2.2" stroke-linejoin="round"/>' +
      extra +
      '</svg>';
    var blob = new Blob([svg], { type: 'image/svg+xml' });
    var a = document.createElement('a');
    a.download = 'abc-dimension-' + S.exp + '.svg';
    a.href = URL.createObjectURL(blob);
    a.click();
  }

  /* ================= 初始化 ================= */
  function selectExp(k) {
    if ('ABCDEFGHI'.indexOf(k) < 0) return;
    S.exp = k; S.hoverT = null;
    var tabs = el('tabs');
    tabs.querySelectorAll('button').forEach(function (x) { x.className = x.getAttribute('data-exp') === k ? 'on' : ''; });
    renderControls(); wireControls(); redraw();
  }

  /* 解析「实验+预设」形式的 hash：#A/A_90、#C/C_twice；只给实验名也可以 #A */
  function applyHash(h) {
    var parts = String(h || '').replace('#', '').split('/');
    var exp = (parts[0] || '').toUpperCase();
    if (!exp || 'ABCDEFGHI'.indexOf(exp) < 0) return false;
    selectExp(exp);
    var pre = parts[1] || '';
    if (pre) {
      try { applyPreset(decodeURIComponent(pre)); } catch (e) {}
    }
    return true;
  }

  function init() {
    readColors();
    var hash = (location.hash || '').replace('#', '').toUpperCase();
    if (hash && 'ABCDEFGHI'.indexOf(hash) >= 0) S.exp = hash;
    var tabs = el('tabs');
    ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'].forEach(function (k) {
      var names = {
        A: 'A 圆 → 椭圆 / 线段', B: 'B 螺旋线三视图', C: 'C 四维双频曲线', D: 'D 四维超立方体',
        E: 'E 三叶结投影', F: 'F 高维球切片', G: 'G 一个投影，多个三维来源',
        H: 'H 傅里叶曲线的高维来源', I: 'I 自动寻找观察方向'
      };
      var b = document.createElement('button');
      b.type = 'button'; b.setAttribute('data-exp', k);
      b.textContent = names[k];
      if (k === S.exp) b.className = 'on';
      on(b, 'click', function () { selectExp(k); });
      tabs.appendChild(b);
    });
    on(el('btnPlay'), 'click', togglePlay);
    on(el('btnReset'), 'click', resetAll);
    on(el('btnExportCfg'), 'click', function () {
      el('cfgText').value = JSON.stringify(exportConfig(), null, 2);
      el('cfgBox').className = 'open';
    });
    on(el('btnImportCfg'), 'click', function () {
      try { importConfig(JSON.parse(el('cfgText').value)); el('cfgBox').className = ''; }
      catch (e) { alert('配置导入失败：' + e.message); }
    });
    on(el('btnPng'), 'click', exportPNG);
    on(el('btnSvg'), 'click', exportSVG);
    renderControls(); wireControls();
    bindHover();
    var nudgeFn = bindDrag();
    redraw();
    window.addEventListener('resize', function () { redraw(); });
    window.addEventListener('hashchange', function () { applyHash(location.hash); });
    // 初始 hash 也可能是「实验/预设」形式（init 里上面只处理了「实验名」）；这里补一次
    if ((location.hash || '').indexOf('/') >= 0) applyHash(location.hash);
    // 供自动化测试访问
    window.__ABC__ = {
      state: S, engine: DE, fourier: Fou, observer: Ob,
      selectExp: selectExp, exportConfig: exportConfig, importConfig: importConfig, applyHash: applyHash,
      redraw: redraw, currentState: currentState, preset: function (name) { applyPreset(name); },
      nudge: nudgeFn, exportSVG: exportSVG
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
