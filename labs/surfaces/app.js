/* app.js — ABC-04 曲面与实体实验室（第一批：隐式二次曲面 + 高度场）
 * 依赖：DimEngine（core/dimension-engine.js）、SurfaceEngine（core/surface-engine.js）、
 *       MathFmt（core/mathfmt.js）。无第三方库；Canvas 2D；所有绘制函数在调用前定义。
 */
(function () {
  'use strict';
  var DE = window.DimEngine;
  var SE = window.SurfaceEngine;
  var MF = window.MathFmt;
  var DEG = Math.PI / 180;
  var TAU = Math.PI * 2;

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
  function fixedView(R, W, H, pad) {
    var p = pad === undefined ? 24 : pad;
    var scale = (Math.min(W, H) - 2 * p) / (2 * R);
    return {
      scale: scale, R: R,
      toPx: function (x, y) { return [W / 2 + x * scale, H / 2 - y * scale]; },
      toWorld: function (px, py) { return [(px - W / 2) / scale, -(py - H / 2) / scale]; }
    };
  }
  function drawAxes(g, W, H, view) {
    g.save();
    g.strokeStyle = COL.line; g.lineWidth = 1;
    var o = view.toPx(0, 0);
    g.beginPath();
    g.moveTo(0, o[1]); g.lineTo(W, o[1]);
    g.moveTo(o[0], 0); g.lineTo(o[0], H);
    g.stroke();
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
  function eqML(latex, display) { return MF.toMathML(latex, display !== false); }

  /* ================= 状态 ================= */
  var S = {
    sel: 'one',                    // 当前预设 id
    params: null,                  // 当前参数对象（见 surface-engine.normalize）
    h: 0,                          // 水平截面高度
    view: { yaw: 0.62, pitch: 0.42 },
    persp: true,
    sliceZoom: 2.4                 // 截面二维画布的半宽（世界单位）
  };

  function setPreset(id) {
    var pr = SE.preset(id);
    S.sel = id; S.params = pr.params; S.h = pr.h;
    /* 截面缩放自动适配各族的几何尺度 */
    var f = pr.params.family;
    S.sliceZoom = f === 'quadric' ? 2.4 * Math.max(pr.params.a, pr.params.b, pr.params.c) : f === 'gauss' ? 2.6 * Math.max(pr.params.sx, pr.params.sy) : 2.2;
  }

  /* ================= 计算 ================= */
  function currentModel() {
    var q = SE.normalize(S.params);
    var wf = SE.wireframe(q, { h: S.h });
    var sl = SE.slice(q, S.h);
    var cls = SE.classify(q);
    return { q: q, wf: wf, slice: sl, cls: cls };
  }

  /* 参数滑块定义（按族） */
  function paramDefs(q) {
    var f = q.family, out = [];
    if (f === 'quadric') {
      out.push({ k: 'a', zh: '半轴 $a$', min: 0.3, max: 3, step: 0.05 });
      out.push({ k: 'b', zh: '半轴 $b$', min: 0.3, max: 3, step: 0.05 });
      out.push({ k: 'c', zh: '半轴 $c$', min: 0.3, max: 3, step: 0.05 });
      out.push({ k: 'lambda', zh: '常数 $\\lambda$', min: -1.5, max: 1.5, step: 0.01 });
    } else if (f === 'cyl') {
      out.push({ k: 'a', zh: '半轴 $a$', min: 0.3, max: 3, step: 0.05 });
      out.push({ k: 'b', zh: '半轴 $b$', min: 0.3, max: 3, step: 0.05 });
      out.push({ k: 'H', zh: '柱高 $H$', min: 0.3, max: 2.5, step: 0.05 });
    } else if (f === 'parab') {
      out.push({ k: 'a', zh: '开口 $a$', min: 0.4, max: 3, step: 0.05 });
      out.push({ k: 'b', zh: '开口 $b$', min: 0.4, max: 3, step: 0.05 });
    } else if (f === 'saddle') {
      out.push({ k: 'a', zh: '开口 $a$', min: 0.4, max: 3, step: 0.05 });
      out.push({ k: 'b', zh: '开口 $b$', min: 0.4, max: 3, step: 0.05 });
    } else {
      out.push({ k: 'A', zh: '峰值 $A$', min: 0.2, max: 1.5, step: 0.02 });
      out.push({ k: 'sx', zh: '标准差 $\\sigma_x$', min: 0.2, max: 2.5, step: 0.05 });
      out.push({ k: 'sy', zh: '标准差 $\\sigma_y$', min: 0.2, max: 2.5, step: 0.05 });
    }
    return out;
  }

  /* ================= 绘制 ================= */
  function project3(p, yaw, pitch) {
    var r = DE.rotatePlane(p, 1, 2, pitch);
    r = DE.rotatePlane(r, 0, 2, yaw);
    if (!S.persp) return [r[0], r[1]];
    var dist = 7.0, fov = 46 * DEG;
    var pp = DE.projectPerspective([r[0], r[1], r[2]], { eye: [0, 0, dist], target: [0, 0, 0], up: [0, 1, 0], fov: fov, near: 0.1, aspect: 1 });
    if (!pp.visible) return null;
    var f = 1 / Math.tan(fov / 2);
    return [pp.x * dist / f, pp.y * dist / f];
  }

  function draw3D(m) {
    var cv = el('cv3d'), r = setupCanvas(cv), g = r.g, W = r.W, H = r.H;
    var view = fixedView(viewRadius(m), W, H, 26);
    drawAxes(g, W, H, view);
    var proj = function (p) { return project3(p, S.view.yaw, S.view.pitch); };
    /* 先画环、再画经线、最后高亮截面环 */
    function drawLines(list, color, width, dash) {
      g.save();
      if (dash) g.setLineDash(dash);
      g.strokeStyle = color; g.lineWidth = width; g.lineJoin = 'round';
      for (var i = 0; i < list.length; i++) {
        var ln = list[i], started = false;
        g.beginPath();
        for (var k = 0; k < ln.length; k++) {
          var q = proj(ln[k]);
          if (!q) { started = false; continue; }
          var px = view.toPx(q[0], q[1]);
          if (!started) { g.moveTo(px[0], px[1]); started = true; } else g.lineTo(px[0], px[1]);
        }
        g.stroke();
      }
      g.restore();
    }
    drawLines(m.wf.rings, COL.blue, 1.1);
    drawLines(m.wf.meridians, COL.mute, 1.0);
    if (m.wf.sliceRing) drawLines([m.wf.sliceRing], COL.acc, 2.6);
    /* 高度场/无闭合截面时：用虚线把截面画在 z=h 平面里 */
    if (!m.wf.sliceRing) {
      var sp = SE.slicePoints(m.q, S.h, { samples: 72, extent: S.sliceZoom, tMax: 1.4 });
      var lines2 = sp.lines.map(function (ln) { return ln.map(function (p) { return [p[0], p[1], S.h]; }); });
      if (lines2.length) drawLines(lines2, COL.acc, 2.2, [5, 4]);
    }
    var title = m.cls.zh + ' · 线框 · ' + (S.persp ? '透视' : '正交') + ' · 拖动画布旋转';
    label(g, title, 10, 14, COL.mute);
  }

  function draw2D(m) {
    var cv = el('cv2d'), r = setupCanvas(cv), g = r.g, W = r.W, H = r.H;
    var view = fixedView(S.sliceZoom, W, H, 24);
    drawAxes(g, W, H, view);
    var sp = SE.slicePoints(m.q, S.h, { samples: 96, extent: S.sliceZoom, tMax: 1.5 });
    sp.lines.forEach(function (ln) { drawPolyline(g, ln, view, COL.blue, 2.2); });
    if (sp.kind === 'point') {
      var q0 = view.toPx(0, 0);
      g.save(); g.fillStyle = COL.acc; g.beginPath(); g.arc(q0[0], q0[1], 5, 0, TAU); g.fill(); g.restore();
    }
    var cap = '水平截面 z = ' + fmt(S.h, 2) + '：' + sliceZh(sp.kind);
    if (sp.a !== undefined) cap += ' · 半轴 a=' + fmt(sp.a, 3) + '，b=' + fmt(sp.b, 3);
    if (sp.along) cap += ' · 实轴沿 ' + sp.along;
    label(g, cap, 10, H - 14, sp.kind === 'empty' ? COL.acc : COL.mute);
    label(g, 'xy 平面（与 z = h 的交）', 10, 14, COL.mute);
  }

  function sliceZh(k) {
    return { ellipse: '椭圆（含圆）', hyperbola: '双曲线（两支）', lines: '两条相交直线（退化）', point: '一个点（退化）', empty: '空集' }[k] || k;
  }

  /* ================= 信息面板 ================= */
  function renderInfo(m) {
    var q = m.q, cls = m.cls, sl = m.slice;
    var html = '';
    html += '<div class="kv"><span>族</span><b>' + cls.zh + '</b></div>';
    html += '<div class="kv"><span>环境维度 / 内在维度</span><b>3 / 2</b></div>';
    html += '<div class="kv"><span>参数维度</span><b>' + (q.family === 'quadric' ? 4 : q.family === 'gauss' ? 3 : q.family === 'cyl' ? 3 : 2) + '</b></div>';
    if (q.family === 'quadric') {
      var p = 0, n = 0;
      for (var i = 0; i < 3; i++) { if (q.s[i] > 0) p++; else n++; }
      html += '<div class="kv"><span>惯性指数 (p, q)</span><b>(' + p + ', ' + n + ') · 惯性定理</b></div>';
    }
    html += '<h3>方程</h3><div class="eqbox">' + eqML(SE.latex(q)) + '</div>';
    html += '<h3>水平截面 z = h（当前 h = ' + fmt(S.h, 2) + '）</h3><div class="eqbox">' + eqML(SE.sliceLatex(q, S.h)) + '</div>';
    html += '<h3>截面判定</h3>';
    html += '<div class="kv"><span>类型</span><b>' + sliceZh(sl.kind) + '</b></div>';
    if (sl.kind === 'ellipse') {
      html += '<div class="kv"><span>半轴 a, b</span><b>' + fmt(sl.a, 4) + ', ' + fmt(sl.b, 4) + '</b></div>';
      html += '<div class="kv"><span>面积 πab</span><b>' + fmt(Math.PI * sl.a * sl.b, 5) + '</b></div>';
    }
    if (sl.kind === 'hyperbola') {
      html += '<div class="kv"><span>实半轴 / 虚半轴</span><b>' + fmt(sl.a, 4) + ' / ' + fmt(sl.b, 4) + '（实轴沿 ' + sl.along + '）</b></div>';
    }
    html += '<h3>不变量 / 性质</h3>';
    if (q.family === 'quadric') {
      html += '<div class="kv"><span>分类依据</span><b>只看 (p, q, λ) 的符号：Sylvester 惯性定理</b></div>';
      html += '<div class="kv"><span>锥面条件</span><b>λ = 0 且 p、q 都非零 → 锥面（顶点奇点）</b></div>';
    } else if (q.family === 'gauss') {
      html += '<div class="kv"><span>等密度面</span><b>椭圆 (x/σx)² + (y/σy)² = 2 ln(A/h)，右侧 &lt; 0 → 空</b></div>';
      html += '<div class="kv"><span>σx = σy 时</span><b>等高线是圆 → 旋转对称</b></div>';
    }
    html += '<div class="kv"><span>当前截断高度 |z| ≤ Zmax</span><b>' + fmt(zmax(q), 2) + '（线框绘制范围）</b></div>';
    /* 曲率（仅高度场族有解析式；椭球等隐式族暂不给 K，避免编造） */
    var cv = S.hoverPt ? SE.curvature(q, S.hoverPt[0], S.hoverPt[1]) : null;
    if (cv) {
      html += '<h3>局部曲率（解析式）</h3>';
      html += '<div class="kv"><span>主曲率 κ₁, κ₂</span><b>' + fmt(cv.k1, 4) + ', ' + fmt(cv.k2, 4) + '</b></div>';
      html += '<div class="kv"><span>高斯曲率 K = κ₁κ₂</span><b>' + fmt(cv.K, 4) + '</b></div>';
      html += '<div class="kv"><span>平均曲率 H</span><b>' + fmt(cv.H, 4) + '</b></div>';
      html += '<div class="kv"><span>单位法向 n</span><b>(' + fmt(cv.normal[0], 3) + ', ' + fmt(cv.normal[1], 3) + ', ' + fmt(cv.normal[2], 3) + ')</b></div>';
    }
    /* 表达方式：同一对象支持哪些写法 */
    var reps = SE.representations(q);
    html += '<h3>表达方式（对象 ≠ 表达）</h3>';
    reps.forEach(function (rp) {
      html += '<div class="kv"><span>' + rp.zh + '</span><b>' + (rp.ok ? '可用' : '不适用') + (rp.note ? ' · ' + rp.note : '') + '</b></div>';
    });
    /* 生成器：椭球族的参数式 S(u,v) 与代入残差 */
    if (q.family === 'quadric' && SE.paramSurface(q, 0.7, 1.1)) {
      var sub = SE.substitutionResidual(q, 0.7, 1.1);
      html += '<h3>参数式（生成器）</h3>';
      html += '<div class="eqbox">' + eqML('S(u,v)=\\left(' + fmt(q.a, 2) + '\\sin u\\cos v,\\ ' + fmt(q.b, 2) + '\\sin u\\sin v,\\ ' + fmt(q.c, 2) + '\\cos u\\right)', true) + '</div>';
      html += '<div class="kv"><span>代入隐式后的残差 |F(S(u,v))|</span><b>' + fmt(sub, 6) + '（u=0.7, v=1.1）</b></div>';
    }
    html += '<h3>先预测，再验证</h3><details class="qa"><summary>' + questionFor(q) + '</summary><p>' + answerFor(q, m) + '</p></details>';
    if (S.hoverPt) {
      html += '<h3>当前采样点</h3>';
      html += '<div class="kv"><span>三维坐标</span><b>(' + fmt(S.hoverPt[0], 3) + ', ' + fmt(S.hoverPt[1], 3) + ', ' + fmt(S.hoverPt[2], 3) + ')</b></div>';
      html += '<div class="kv"><span>残差 F</span><b>' + fmt(SE.evaluate(q, S.hoverPt[0], S.hoverPt[1], S.hoverPt[2]), 6) + '</b></div>';
      var de = SE.distanceEstimate(q, S.hoverPt[0], S.hoverPt[1], S.hoverPt[2]);
      html += '<div class="kv"><span>一阶距离估计 |F|/‖∇F‖</span><b>' + fmt(de.value, 6) + '</b></div>';
    }
    /* 对象文档预览：可复制的 JSON */
    html += '<h3>对象文档（可导出）</h3><details class="qa"><summary>展开 JSON</summary><pre class="mono" style="overflow-x:auto">' + JSON.stringify(SE.toObject(q), null, 1) + '</pre></details>';
    el('info').innerHTML = html;
  }

  function zmax(q) {
    if (q.family === 'quadric') return 1.6 * Math.max(q.a, q.b, q.c, Math.sqrt(Math.abs(q.lambda)), 1);
    if (q.family === 'cyl') return q.H;
    if (q.family === 'parab') return q.Z;
    if (q.family === 'saddle') return 3;
    return q.A;
  }

  /* 三维画布的世界半径：按当前线框点的最大坐标自动适配（固定视图，退化可见） */
  function viewRadius(m) {
    if (!m) return 2.6;
    var R = 1.2;
    for (var i = 0; i < m.wf.lines.length; i++) {
      var ln = m.wf.lines[i];
      for (var k = 0; k < ln.length; k++) {
        var p = ln[k];
        R = Math.max(R, Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2]));
      }
    }
    return R * 1.12;
  }

  function questionFor(q) {
    if (q.family === 'quadric') return '把常数 λ 从正数拖到 0 再拖到负数，曲面会依次变成什么？是哪两个参数在决定它？';
    if (q.family === 'gauss') return '把 σx 和 σy 调成不同，水平截面从圆变成什么？把 h 拖到 A 以上又会怎样？';
    if (q.family === 'parab') return '把 h 从正数拖到负数，水平截面会消失吗？为什么？';
    return '水平截线 z = 0 是什么形状？把 a 和 b 调成相等，它退化成什么？';
  }
  function answerFor(q, m) {
    if (q.family === 'quadric') return 'λ>0 是椭球/单叶/双叶双曲面（由惯性指数 (p,q) 决定），λ=0 且 p,q 都非零时是锥面（顶点奇点），λ 变为负数时整个曲面换成另一类。（p,q,λ）三个量完全决定类型。';
    if (q.family === 'gauss') return 'σx ≠ σy 时等高线是椭圆（沿两个方向收缩快慢不同）；h ≥ A 时 2ln(A/h) ≤ 0，截面为空集（最高点就在峰顶）。';
    if (q.family === 'parab') return '会。截线方程 x²/a² + y²/b² = h，h < 0 时右端为负，无实点 → 空集；h = 0 时退化成一点（顶点）。';
    if (q.family === 'saddle') return 'z=0 时 x²/a² − y²/b² = 0 → (x/a + y/b)(x/a − y/b)=0，是两条相交直线（退化双曲线）。a=b 时斜率 ±1。';
    return 'z=0 时 x²/a² + y²/b² = 1 是椭圆；a=b 时变成圆（旋转对称）。';
  }

  /* ================= 控件 ================= */
  function sliderRow(id, labelText, value, min, max, step, unit) {
    return '<div class="row"><label for="' + id + '">' + labelHtml(labelText) + '</label>' +
      '<input type="range" id="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + value + '">' +
      '<output id="' + id + 'v">' + fmt(value, 2) + (unit || '') + '</output></div>';
  }

  function renderControls() {
    var q = SE.normalize(S.params);
    var html = '<h4>预设曲面</h4><div class="chips">';
    SE.presets.forEach(function (pr) {
      html += '<button type="button" data-preset="' + pr.id + '"' + (S.sel === pr.id ? ' class="on"' : '') + '>' + pr.zh + '</button>';
    });
    html += '</div>';
    html += '<h4>参数（形状）</h4>';
    paramDefs(q).forEach(function (d) {
      var v = q[d.k];
      html += sliderRow('P_' + d.k, d.zh, v, d.min, d.max, d.step, '');
    });
    if (q.family === 'quadric') {
      html += '<h4>平方项符号（惯性指数）</h4><div class="chips">';
      [[1, 1, 1, '+++'], [1, 1, -1, '++−'], [1, -1, -1, '+−−'], [-1, -1, -1, '−−−']].forEach(function (t) {
        var on0 = q.s[0] === t[0] && q.s[1] === t[1] && q.s[2] === t[2];
        html += '<button type="button" data-signs="' + t[0] + ',' + t[1] + ',' + t[2] + '"' + (on0 ? ' class="on"' : '') + '>' + t[3] + '</button>';
      });
      html += '</div>';
    }
    html += '<h4>水平截面与视角</h4>';
    html += sliderRow('P_h', '截面高度 $h$', S.h, -2.2, 2.2, 0.02, '');
    html += sliderRow('V_yaw', '偏航 yaw', Math.round(S.view.yaw / DEG), -180, 180, 1, '°');
    html += sliderRow('V_pitch', '俯仰 pitch', Math.round(S.view.pitch / DEG), -90, 90, 1, '°');
    html += '<label class="chk" style="display:flex;gap:8px;align-items:center;font-size:13px;margin-top:8px"><input type="checkbox" id="optPersp"' + (S.persp ? ' checked' : '') + '> 三维视窗用透视投影（取消为正交）</label>';
    el('controls').innerHTML = html;
  }

  function labelHtml(text) {
    var t = String(text || '');
    if (t.indexOf('$') < 0) return t;
    return t.replace(/\$([^$]+)\$/g, function (m, tex) { return MF.toMathML(tex, false); });
  }

  function wireControls() {
    var c = el('controls');
    c.querySelectorAll('input[type=range]').forEach(function (inp) {
      on(inp, 'input', function () {
        var id = inp.id, v = +inp.value, out = el(id + 'v');
        if (id.indexOf('P_') === 0) {
          var k = id.slice(2);
          if (k === 'h') S.h = v;
          else S.params[k] = v;
          if (out) out.textContent = fmt(v, (k === 'lambda' || k === 'h') ? 2 : 2);
        } else if (id === 'V_yaw') { S.view.yaw = v * DEG; if (out) out.textContent = fmt(v, 0) + '°'; }
        else if (id === 'V_pitch') { S.view.pitch = v * DEG; if (out) out.textContent = fmt(v, 0) + '°'; }
        redraw();
      });
    });
    var chk = el('optPersp');
    if (chk) on(chk, 'change', function () { S.persp = chk.checked; redraw(); });
    c.querySelectorAll('button[data-preset]').forEach(function (b) {
      on(b, 'click', function () { selectPreset(b.getAttribute('data-preset')); });
    });
    c.querySelectorAll('button[data-signs]').forEach(function (b) {
      on(b, 'click', function () {
        S.params.s = b.getAttribute('data-signs').split(',').map(function (x) { return +x; });
        renderControls(); wireControls(); redraw();
      });
    });
  }

  /* ================= 拖拽 ================= */
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function setRange(id, v) {
    var e = el(id); if (!e) return;
    e.value = v;
    var o = el(id + 'v'); if (o) o.textContent = fmt(v, 0) + '°';
  }
  function nudge3(dx, dy) {
    S.view.yaw = clamp(S.view.yaw + dx * 0.008, -Math.PI, Math.PI);
    S.view.pitch = clamp(S.view.pitch + dy * 0.008, -Math.PI / 2, Math.PI / 2);
    setRange('V_yaw', Math.round(S.view.yaw / DEG));
    setRange('V_pitch', Math.round(S.view.pitch / DEG));
    redraw();
  }
  function nudge2(dx, dy) {
    S.h = clamp(S.h + dy * 0.01, -2.2, 2.2);
    var e = el('P_h'); if (e) e.value = S.h;
    var o = el('P_hv'); if (o) o.textContent = fmt(S.h, 2);
    redraw();
  }
  function bindDrag() {
    function drag(cv, fn) {
      var dragging = false, lx = 0, ly = 0;
      on(cv, 'pointerdown', function (ev) {
        dragging = true; lx = ev.clientX; ly = ev.clientY;
        cv.style.cursor = 'grabbing';
        if (cv.setPointerCapture) { try { cv.setPointerCapture(ev.pointerId); } catch (e) {} }
        ev.preventDefault();
      });
      on(cv, 'pointermove', function (ev) {
        if (!dragging) return;
        fn(ev.clientX - lx, ev.clientY - ly);
        lx = ev.clientX; ly = ev.clientY;
      });
      function up() { if (!dragging) return; dragging = false; cv.style.cursor = ''; }
      on(cv, 'pointerup', up); on(cv, 'pointercancel', up);
    }
    drag(el('cv3d'), nudge3);
    drag(el('cv2d'), nudge2);
  }

  /* 三维画布悬停：找最近的线框点，显示坐标与残差 */
  function bindHover() {
    var cv = el('cv3d');
    on(cv, 'mousemove', function (ev) {
      var m = lastModel; if (!m) return;
      var rect = cv.getBoundingClientRect();
      var mx = ev.clientX - rect.left, my = ev.clientY - rect.top;
      var W = cv.clientWidth, H = cv.clientHeight;
      var view = fixedView(viewRadius(m), W, H, 26);
      var best = null, bd = 22 * 22;
      for (var i = 0; i < m.wf.lines.length; i++) {
        var ln = m.wf.lines[i];
        for (var k = 0; k < ln.length; k++) {
          var q = project3(ln[k], S.view.yaw, S.view.pitch);
          if (!q) continue;
          var px = view.toPx(q[0], q[1]);
          var dd = (px[0] - mx) * (px[0] - mx) + (px[1] - my) * (px[1] - my);
          if (dd < bd) { bd = dd; best = ln[k]; }
        }
      }
      var changed = (best && !S.hoverPt) || (!best && S.hoverPt) || (best && S.hoverPt && (best[0] !== S.hoverPt[0] || best[1] !== S.hoverPt[1]));
      if (changed) { S.hoverPt = best; redraw(); }
    });
    on(cv, 'mouseleave', function () { if (S.hoverPt) { S.hoverPt = null; redraw(); } });
  }

  /* ================= 主重绘 ================= */
  var lastModel = null;
  function redraw() {
    var m = currentModel();
    lastModel = m;
    draw3D(m);
    draw2D(m);
    renderInfo(m);
    var s = el('status');
    if (s) s.textContent = '曲面：' + m.cls.zh + ' · 拖动三维画布旋转，拖动二维画布改截面高度 · 残差校验通过';
  }

  /* ================= 配置导入 / 导出 ================= */
  function exportConfig() {
    return { schemaVersion: '0.1.0', lab: 'ABC-04 surfaces', preset: S.sel, params: S.params, h: S.h, view: S.view, persp: S.persp, sliceZoom: S.sliceZoom };
  }
  function importConfig(cfg) {
    if (!cfg || typeof cfg !== 'object') throw new Error('配置必须是 JSON 对象');
    if (cfg.params && cfg.params.family) {
      S.params = SE.normalize(cfg.params);
    } else if (cfg.preset) {
      setPreset(cfg.preset);
    }
    if (typeof cfg.h === 'number') S.h = cfg.h;
    if (cfg.view) S.view = { yaw: +cfg.view.yaw || 0, pitch: +cfg.view.pitch || 0 };
    if (typeof cfg.persp === 'boolean') S.persp = cfg.persp;
    if (typeof cfg.sliceZoom === 'number') S.sliceZoom = cfg.sliceZoom;
    S.hoverPt = null;
    renderControls(); wireControls(); redraw();
  }

  /* ================= PNG / SVG ================= */
  function exportPNG() {
    var cv = el('cv3d');
    var a = document.createElement('a');
    a.download = 'abc-surface-' + S.sel + '.png';
    a.href = cv.toDataURL('image/png');
    a.click();
  }
  function exportSVG() {
    var m = lastModel; if (!m) return;
    var cv = el('cv3d'), W = cv.clientWidth || 480, H = cv.clientHeight || 320;
    var view = fixedView(viewRadius(m), W, H, 26);
    var parts = [];
    function pathOf(ln, color, w) {
      var started = false, d = '';
      ln.forEach(function (p) {
        var q = project3(p, S.view.yaw, S.view.pitch);
        if (!q) { started = false; return; }
        var px = view.toPx(q[0], q[1]);
        d += (started ? 'L' : 'M') + fmt(px[0], 2) + ' ' + fmt(px[1], 2);
        started = true;
      });
      return '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="' + w + '"/>';
    }
    m.wf.rings.forEach(function (ln) { parts.push(pathOf(ln, '#2b4f81', 1.1)); });
    m.wf.meridians.forEach(function (ln) { parts.push(pathOf(ln, '#6a6155', 1)); });
    if (m.wf.sliceRing) parts.push(pathOf(m.wf.sliceRing, '#b3541e', 2.6));
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">' +
      '<rect width="100%" height="100%" fill="#faf9f6"/>' + parts.join('') + '</svg>';
    var blob = new Blob([svg], { type: 'image/svg+xml' });
    var a = document.createElement('a');
    a.download = 'abc-surface-' + S.sel + '.svg';
    a.href = URL.createObjectURL(blob);
    a.click();
  }

  /* ================= 初始化 ================= */
  function syncTabs() {
    var tabs = el('tabs'); if (!tabs) return;
    tabs.querySelectorAll('button').forEach(function (x) {
      x.className = x.getAttribute('data-preset-tab') === S.sel ? 'on' : '';
    });
  }

  function selectPreset(id) {
    setPreset(id);
    syncTabs();
    renderControls(); wireControls(); redraw();
  }

  function applyHash(h) {
    var parts = String(h || '').replace('#', '').split('/');
    var id = parts[0] || '';
    var ok = SE.presets.some(function (p) { return p.id === id; });
    if (!ok) return false;
    selectPreset(id);
    var pre = parts[1];
    if (pre) {
      try {
        if (pre === 'pos') S.params.lambda = 0.5;
        else if (pre === 'cone') S.params.lambda = 0;
        else if (pre === 'neg') S.params.lambda = -0.5;
        renderControls(); wireControls(); redraw();
      } catch (e) {}
    }
    return true;
  }

  function init() {
    readColors();
    setPreset('one');
    var tabs = el('tabs');
    SE.presets.forEach(function (pr) {
      var b = document.createElement('button');
      b.type = 'button'; b.setAttribute('data-preset-tab', pr.id);
      b.textContent = pr.zh;
      if (pr.id === S.sel) b.className = 'on';
      on(b, 'click', function () { selectPreset(pr.id); });
      tabs.appendChild(b);
    });
    renderControls(); wireControls();
    bindDrag(); bindHover();
    on(el('btnReset'), 'click', function () {
      S.view = { yaw: 0.62, pitch: 0.42 }; S.persp = true; S.hoverPt = null;
      selectPreset('one');
    });
    on(el('btnExportCfg'), 'click', function () { el('cfgText').value = JSON.stringify(exportConfig(), null, 2); el('cfgBox').className = 'open'; });
    on(el('btnImportCfg'), 'click', function () {
      try { importConfig(JSON.parse(el('cfgText').value)); el('cfgBox').className = ''; }
      catch (e) { alert('配置导入失败：' + e.message); }
    });
    on(el('btnPng'), 'click', exportPNG);
    on(el('btnSvg'), 'click', exportSVG);
    redraw();
    window.addEventListener('resize', function () { redraw(); });
    window.addEventListener('hashchange', function () { applyHash(location.hash); });
    if (location.hash) applyHash(location.hash);
    window.__ABC_SURF__ = {
      state: S, engine: SE, dim: DE,
      selectPreset: selectPreset, applyHash: applyHash,
      exportConfig: exportConfig, importConfig: importConfig,
      currentModel: currentModel, redraw: redraw, nudge3: nudge3, nudge2: nudge2
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
