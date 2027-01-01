/* fit.js — ABC-04 曲面拟合（反求）界面
 * 点云来源：从 9 个内置曲面按“加噪”采样（参数 → 点集 → 拟合 → 分类 → 与原对象对照）。
 * 依赖：DimEngine、SurfaceEngine、FitSurface、MathFmt。无第三方库；Canvas 2D。
 */
(function () {
  'use strict';
  var DE = window.DimEngine;
  var SE = window.SurfaceEngine;
  var FS = window.FitSurface;
  var MF = window.MathFmt;
  var DEG = Math.PI / 180;

  function el(id) { return document.getElementById(id); }
  function on(e, ev, fn) { if (e) e.addEventListener(ev, fn); }
  function cssVar(name, fb) { var v = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); return v || fb; }
  var COL = {};
  function readColors() {
    COL.bg = cssVar('--abc-bg', '#faf9f6'); COL.ink = cssVar('--abc-ink', '#1c1b19');
    COL.mute = cssVar('--abc-mute', '#6a6155'); COL.line = cssVar('--abc-line', '#e4e0d6');
    COL.acc = cssVar('--abc-acc', '#b3541e'); COL.blue = cssVar('--abc-blue', '#2b4f81'); COL.soft = cssVar('--abc-soft', '#f1ede4');
  }
  function setupCanvas(cv) {
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    var W = cv.clientWidth || 480, H = cv.clientHeight || 320;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    var g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    return { g: g, W: W, H: H };
  }
  function label(g, text, x, y, color, align, size) {
    g.save(); g.fillStyle = color || COL.mute;
    g.font = (size || 12) + 'px "Segoe UI", system-ui, sans-serif';
    g.textAlign = align || 'left'; g.textBaseline = 'middle'; g.fillText(text, x, y); g.restore();
  }
  function fmt(x, n) { if (typeof x !== 'number' || !isFinite(x)) return '—'; if (Math.abs(x) < 1e-12) return '0'; return x.toFixed(n === undefined ? 4 : n).replace(/\.?0+$/, ''); }
  function eqML(tex, display) { return MF.toMathML(tex, display !== false); }

  /* ================= 状态 ================= */
  var S = { src: 'ellipsoid', noise: 0, seed: 20261231, view: { yaw: 0.62, pitch: 0.42 }, persp: true, outliers: 0, robust: false };

  function rnd() { S.seed = (S.seed * 1103515245 + 12345) & 0x7fffffff; return S.seed / 0x7fffffff - 0.5; }

  function pointCloud() {
    var pr = SE.preset(S.src);
    var w = SE.wireframe(pr.params, { h: pr.h, rings: 9, meridians: 6, segments: 24 });
    var pts = [];
    w.lines.forEach(function (ln) { ln.forEach(function (p) { pts.push(p.slice()); }); });
    var n = pts.length, sigma = S.noise * pointScale(pts);
    for (var i = 0; i < n; i++) {
      pts[i][0] += sigma * rnd(); pts[i][1] += sigma * rnd(); pts[i][2] += sigma * rnd();
    }
    /* 离群点：在放大后的空间里随机撒（比例 S.outliers） */
    var scale = pointScale(pts) || 1;
    var k = Math.round(n * S.outliers);
    for (var j = 0; j < k; j++) {
      pts.push([rnd() * 6 * scale, rnd() * 6 * scale, rnd() * 6 * scale]);
    }
    return { pts: pts, nOut: k, nBase: n };
  }

  function pointScale(pts) {
    var m = 0; pts.forEach(function (p) { m = Math.max(m, Math.hypot(p[0], p[1], p[2])); });
    return m || 1;
  }

  /* ================= 绘制 ================= */
  function fixedView(R, W, H, pad) {
    var p = pad === undefined ? 26 : pad;
    var scale = (Math.min(W, H) - 2 * p) / (2 * R);
    return { scale: scale, R: R, toPx: function (x, y) { return [W / 2 + x * scale, H / 2 - y * scale]; } };
  }
  function project3(p, yaw, pitch) {
    var r = DE.rotatePlane(p, 1, 2, pitch); r = DE.rotatePlane(r, 0, 2, yaw);
    if (!S.persp) return [r[0], r[1]];
    var dist = 8.0, fov = 44 * DEG;
    var pp = DE.projectPerspective([r[0], r[1], r[2]], { eye: [0, 0, dist], target: [0, 0, 0], up: [0, 1, 0], fov: fov, near: 0.1, aspect: 1 });
    if (!pp.visible) return null;
    var f = 1 / Math.tan(fov / 2);
    return [pp.x * dist / f, pp.y * dist / f];
  }
  function draw(pts, fit, cls, nBase) {
    var cv = el('cv3d'), r = setupCanvas(cv), g = r.g, W = r.W, H = r.H;
    var R = 0.5;
    pts.forEach(function (p) { R = Math.max(R, Math.hypot(p[0], p[1], p[2])); });
    var view = fixedView(R * 1.1, W, H, 26);
    g.save(); g.strokeStyle = COL.line; g.lineWidth = 1;
    g.beginPath(); var o = view.toPx(0, 0); g.moveTo(0, o[1]); g.lineTo(W, o[1]); g.moveTo(o[0], 0); g.lineTo(o[0], H); g.stroke(); g.restore();
    /* 散点：前 nBase 个是内点（灰），其余是离群点（橙） */
    g.save();
    pts.forEach(function (p, i) {
      var q = project3(p, S.view.yaw, S.view.pitch); if (!q) return;
      var x = view.toPx(q[0], q[1]);
      var isOut = i >= nBase;
      g.fillStyle = isOut ? COL.acc : COL.mute;
      g.beginPath(); g.arc(x[0], x[1], isOut ? 2.2 : 1.5, 0, Math.PI * 2); g.fill();
    });
    g.restore();
    /* 拟合曲面线框（若可画） */
    var wf = FS.wireframeGeneral(fit, cls, { h: 0 });
    if (wf) {
      g.save(); g.strokeStyle = COL.blue; g.lineWidth = 1; g.globalAlpha = 0.85; g.lineJoin = 'round';
      wf.rings.concat(wf.meridians).forEach(function (ln) {
        g.beginPath(); var st = false;
        ln.forEach(function (p) {
          var q = project3(p, S.view.yaw, S.view.pitch); if (!q) { st = false; return; }
          var x = view.toPx(q[0], q[1]);
          if (!st) { g.moveTo(x[0], x[1]); st = true; } else g.lineTo(x[0], x[1]);
        });
        g.stroke();
      });
      g.restore();
      if (wf.sliceRing) {
        g.save(); g.strokeStyle = COL.acc; g.lineWidth = 2.4; g.beginPath(); var st2 = false;
        wf.sliceRing.forEach(function (p) {
          var q = project3(p, S.view.yaw, S.view.pitch); if (!q) { st2 = false; return; }
          var x = view.toPx(q[0], q[1]);
          if (!st2) { g.moveTo(x[0], x[1]); st2 = true; } else g.lineTo(x[0], x[1]);
        });
        g.stroke(); g.restore();
      }
    }
    label(g, '灰点 = 点云 · 蓝线 = 拟合出的二次曲面线框 · 拖动画布旋转', 10, H - 14, COL.mute);
    label(g, '拟合：' + cls.zh + ' · rmse(|F|/‖∇F‖) = ' + fmt(fit.rmse, 5), 10, 14, cls.degenerate ? COL.acc : COL.mute);
  }

  /* ================= 信息面板 ================= */
  function objectLatex(fit, cls) {
    if (cls.rank === 3 && cls.axes && cls.mu) {
      /* 规范坐标下 Σ s_i y_i² / a_i² = 1，带中心 c */
      var parts = [];
      var vars = ['x', 'y', 'z'];
      for (var i = 0; i < 3; i++) {
        var sgn = cls.mu[i] > 0 ? '+' : '-';
        parts.push((i === 0 ? (sgn === '-' ? '-' : '') : sgn) + '\\frac{' + vars[i] + "'^2}{" + fmt(cls.axes[i], 3) + '^2}');
      }
      return parts.join('') + '=1';
    }
    return '';
  }

  function renderInfo(pts, fit, cls, pc) {
    var html = '';
    html += '<h3>点云</h3>';
    html += '<div class="kv"><span>来源预设</span><b>' + (SE.preset(S.src).params.family) + ' / ' + S.src + '</b></div>';
    html += '<div class="kv"><span>点数 / 噪声水平</span><b>' + pts.length + ' / ' + fmt(S.noise * 100, 1) + '%</b></div>';
    if (pc) html += '<div class="kv"><span>内点 / 离群点</span><b>' + pc.nBase + ' / ' + pc.nOut + '（' + (S.robust ? 'RANSAC' : '普通最小二乘') + '）</b></div>';
    html += '<h3>拟合结果</h3>';
    html += '<div class="kv"><span>类型（按惯性指数）</span><b>' + cls.zh + '</b></div>';
    html += '<div class="kv"><span>秩 rank(A)</span><b>' + cls.rank + ' ' + (cls.p !== undefined ? '· (p,q)=(' + cls.p + ',' + cls.q + ')' : '') + '</b></div>';
    html += '<div class="kv"><span>rmse（一阶几何距离）</span><b>' + fmt(fit.rmse, 6) + '</b></div>';
    html += '<div class="kv"><span>max |F|/‖∇F‖</span><b>' + fmt(fit.maxDist, 6) + '</b></div>';
    if (cls.center) html += '<div class="kv"><span>中心</span><b>(' + cls.center.map(function (x) { return fmt(x, 3); }).join(', ') + ')</b></div>';
    if (cls.axes) html += '<div class="kv"><span>半轴（按 |λ| 降序）</span><b>' + cls.axes.map(function (x) { return fmt(x, 4); }).join(', ') + '</b></div>';
    html += '<div class="kv"><span>特征值 λ₁,λ₂,λ₃</span><b>' + cls.eigenvalues.map(function (x) { return fmt(x, 4); }).join(', ') + '</b></div>';
    var tex = objectLatex(fit, cls);
    if (tex) html += '<h3>规范坐标下</h3><div class="eqbox">' + eqML(tex, true) + '</div>';
    html += '<h3>模型</h3><div class="eqbox">' + eqML('F(x,y,z)=x^{\\\\top}Ax+b^{\\\\top}x+c', true) + '</div>';
    html += '<p class="status" style="margin:6px 0 0">A 对称（6 个独立系数）+ b（3）+ c = 10 个未知，取最小奇异向量（齐次最小二乘，DᵀD 的最小特征向量）。整体尺度不定 → 规范形按右端=1 归一化。</p>';
    html += '<h3>先预测，再验证</h3><details class="qa"><summary>把噪声从 0 拖到 5%，类型会变吗？把点云换成高斯曲面会怎样？</summary><p>小噪声（1%）类型不变、半轴误差 < 3%（实测）；噪声再大时秩会掉、类型开始乱跳。高斯不是二次曲面，拟合残差 0.376 显著不为 0——它会被硬塞进最接近的二次曲面（双叶双曲面），残差就是「不是二次」的证据。</p></details>';
    el('info').innerHTML = html;
  }

  /* ================= 控件 ================= */
  function renderControls() {
    var html = '<h4>点云来源（内置曲面 → 采样点 → 加噪）</h4><div class="chips">';
    ['sphere', 'ellipsoid', 'one', 'cone', 'two', 'cyl', 'parab', 'saddle', 'gauss'].forEach(function (id) {
      var pr = SE.preset(id);
      html += '<button type="button" data-src="' + id + '"' + (S.src === id ? ' class="on"' : '') + '>' + pr.zh + '</button>';
    });
    html += '</div>';
    html += '<h4>噪声与视角</h4>';
    html += '<div class="row"><label for="f_noise">噪声（相对点云尺度的比例）</label><input type="range" id="f_noise" min="0" max="0.1" step="0.002" value="' + S.noise + '"><output id="f_noisev">' + fmt(S.noise * 100, 1) + '%</output></div>';
    html += '<div class="row"><label for="f_out">离群点比例（随机撒在放大空间）</label><input type="range" id="f_out" min="0" max="0.3" step="0.01" value="' + S.outliers + '"><output id="f_outv">' + fmt(S.outliers * 100, 0) + '%</output></div>';
    html += '<label style="display:flex;gap:8px;align-items:center;font-size:13px;margin:8px 0 2px"><input type="checkbox" id="f_robust"' + (S.robust ? ' checked' : '') + '> 鲁棒拟合（RANSAC，仅当离群 > 0 时生效）</label>';
    html += '<div class="row"><label for="f_yaw">偏航 yaw</label><input type="range" id="f_yaw" min="-180" max="180" step="1" value="' + Math.round(S.view.yaw / DEG) + '"><output id="f_yawv">' + Math.round(S.view.yaw / DEG) + '°</output></div>';
    html += '<div class="row"><label for="f_pitch">俯仰 pitch</label><input type="range" id="f_pitch" min="-90" max="90" step="1" value="' + Math.round(S.view.pitch / DEG) + '"><output id="f_pitchv">' + Math.round(S.view.pitch / DEG) + '°</output></div>';
    html += '<label style="display:flex;gap:8px;align-items:center;font-size:13px;margin-top:8px"><input type="checkbox" id="f_persp"' + (S.persp ? ' checked' : '') + '> 三维视窗用透视投影（取消为正交）</label>';
    el('controls').innerHTML = html;
  }
  function wireControls() {
    var c = el('controls');
    c.querySelectorAll('button[data-src]').forEach(function (b) {
      on(b, 'click', function () { S.src = b.getAttribute('data-src'); renderControls(); wireControls(); redraw(); });
    });
    c.querySelectorAll('input[type=range]').forEach(function (inp) {
      on(inp, 'input', function () {
        var id = inp.id, v = +inp.value;
        if (id === 'f_noise') { S.noise = v; var o = el('f_noisev'); if (o) o.textContent = fmt(v * 100, 1) + '%'; }
        else if (id === 'f_out') { S.outliers = v; var oo = el('f_outv'); if (oo) oo.textContent = fmt(v * 100, 0) + '%'; }
        else if (id === 'f_yaw') { S.view.yaw = v * DEG; var o2 = el('f_yawv'); if (o2) o2.textContent = fmt(v, 0) + '°'; }
        else if (id === 'f_pitch') { S.view.pitch = v * DEG; var o3 = el('f_pitchv'); if (o3) o3.textContent = fmt(v, 0) + '°'; }
        redraw();
      });
    });
    var chk = el('f_persp'); if (chk) on(chk, 'change', function () { S.persp = chk.checked; redraw(); });
    var rchk = el('f_robust'); if (rchk) on(rchk, 'change', function () { S.robust = rchk.checked; redraw(); });
  }

  /* ================= 拖拽 ================= */
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function nudge3(dx, dy) {
    S.view.yaw = clamp(S.view.yaw + dx * 0.008, -Math.PI, Math.PI);
    S.view.pitch = clamp(S.view.pitch + dy * 0.008, -Math.PI / 2, Math.PI / 2);
    var ey = el('f_yaw'), ep = el('f_pitch');
    if (ey) { ey.value = Math.round(S.view.yaw / DEG); var oy = el('f_yawv'); if (oy) oy.textContent = Math.round(S.view.yaw / DEG) + '°'; }
    if (ep) { ep.value = Math.round(S.view.pitch / DEG); var op = el('f_pitchv'); if (op) op.textContent = Math.round(S.view.pitch / DEG) + '°'; }
    redraw();
  }
  function bindDrag() {
    var cv = el('cv3d'), dragging = false, lx = 0, ly = 0;
    on(cv, 'pointerdown', function (ev) { dragging = true; lx = ev.clientX; ly = ev.clientY; cv.style.cursor = 'grabbing'; if (cv.setPointerCapture) { try { cv.setPointerCapture(ev.pointerId); } catch (e) {} } ev.preventDefault(); });
    on(cv, 'pointermove', function (ev) { if (!dragging) return; nudge3(ev.clientX - lx, ev.clientY - ly); lx = ev.clientX; ly = ev.clientY; });
    function up() { if (!dragging) return; dragging = false; cv.style.cursor = ''; }
    on(cv, 'pointerup', up); on(cv, 'pointercancel', up);
  }

  /* ================= 主重绘 ================= */
  var lastFit = null, lastCls = null, lastPts = null, lastPc = null;
  function redraw() {
    S.seed = 20261231;           // 固定种子，保证同输入可复现
    var pc = pointCloud(), pts = pc.pts;
    var fit;
    try {
      fit = (S.robust && pc.nOut > 0)
        ? FS.fitQuadricRobust(pts, { iter: 300, seed: 42, refineIters: 1 })
        : FS.fitQuadric(pts);
    } catch (e) { el('status').textContent = '拟合失败：' + e.message; return; }
    var cls = FS.classifyGeneral(fit.A, fit.b, fit.c);
    lastFit = fit; lastCls = cls; lastPts = pts;
    lastPc = pc;
    draw(pts, fit, cls, pc.nBase);
    renderInfo(pts, fit, cls, pc);
    var s = el('status');
    if (s) s.textContent = '点云来源：' + SE.preset(S.src).params.family + ' / ' + S.src + ' · 点数 ' + pts.length +
      '（内点 ' + pc.nBase + ' + 离群 ' + pc.nOut + '） · 噪声 ' + fmt(S.noise * 100, 1) + '% · ' + (S.robust && pc.nOut > 0 ? 'RANSAC' : '普通最小二乘') +
      ' → ' + cls.zh + ' · rmse ' + fmt(fit.rmse, 6) + (fit.robust ? ' · 内点率 ' + fmt(fit.robust.inlierRatio * 100, 0) + '%' : '');
  }

  function init() {
    readColors();
    renderControls(); wireControls(); bindDrag();
    redraw();
    window.addEventListener('resize', function () { redraw(); });
    window.__ABC_FIT__ = {
      state: S, engine: SE, fit: FS, engineer: DE,
      setOutliers: function (v) { S.outliers = v; renderControls(); wireControls(); redraw(); },
      setRobust: function (b) { S.robust = !!b; renderControls(); wireControls(); redraw(); },
      redraw: redraw, current: function () { return { pts: lastPts, fit: lastFit, cls: lastCls }; },
      select: function (id) { S.src = id; renderControls(); wireControls(); redraw(); },
      exportConfig: function () { return { schemaVersion: '0.1.0', lab: 'ABC-04 fit', src: S.src, noise: S.noise, view: S.view, persp: S.persp }; }
    };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
