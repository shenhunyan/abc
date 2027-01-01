/* convert.js — ABC-04 表达转换界面（隐式 → 参数 → 网格）
 * 依赖：DimEngine、SurfaceEngine、FitSurface、ConvertEngine、MathFmt。无第三方库；Canvas 2D。
 */
(function () {
  'use strict';
  var DE = window.DimEngine;
  var SE = window.SurfaceEngine;
  var CV = window.ConvertEngine;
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
  function fmt(x, n) { if (typeof x !== 'number' || !isFinite(x)) return '—'; if (Math.abs(x) < 1e-16) return '0'; return x.toExponential(n === undefined ? 2 : n); }
  function f4(x, n) { if (typeof x !== 'number' || !isFinite(x)) return '—'; if (Math.abs(x) < 1e-12) return '0'; return x.toFixed(n === undefined ? 4 : n).replace(/\.?0+$/, ''); }
  function eqML(tex, display) { return MF.toMathML(tex, display !== false); }

  /* ================= 状态 ================= */
  var S = { src: 'sphere', nu: 24, nv: 24, showMesh: true, showSurface: true, view: { yaw: 0.62, pitch: 0.42 }, persp: true };

  function data() {
    var p = SE.preset(S.src).params;
    var out = { p: p, routes: CV.routes(p), mesh: null, res: null, chord: null, rt: null, err: null };
    if (out.routes.param) {
      try {
        out.mesh = CV.sampleMesh(p, { nu: S.nu, nv: S.nv });
        out.res = CV.maxResidual(p, { nu: Math.min(S.nu * 2, 96), nv: Math.min(S.nv * 2, 96) });
        out.chord = CV.chordError(out.mesh, p);
        out.rt = CV.roundTrip(out.mesh);
      } catch (e) { out.err = e.message; }
    }
    return out;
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
  function draw(d) {
    var cv = el('cv3d'), r = setupCanvas(cv), g = r.g, W = r.W, H = r.H;
    var R = 1.0;
    if (d.mesh) d.mesh.vertices.forEach(function (p) { R = Math.max(R, Math.hypot(p[0], p[1], p[2])); });
    var view = fixedView(R * 1.1, W, H, 26);
    g.save(); g.strokeStyle = COL.line; g.lineWidth = 1;
    g.beginPath(); var o = view.toPx(0, 0); g.moveTo(0, o[1]); g.lineTo(W, o[1]); g.moveTo(o[0], 0); g.lineTo(o[0], H); g.stroke(); g.restore();

    /* 真实曲面线框（浅） */
    if (S.showSurface) {
      var w = SE.wireframe(d.p, { h: 0, rings: 9, meridians: 12, segments: 32 });
      g.save(); g.strokeStyle = COL.line; g.lineWidth = 1; g.globalAlpha = 0.9;
      w.lines.forEach(function (ln) {
        g.beginPath(); var st = false;
        ln.forEach(function (p) {
          var q = project3(p, S.view.yaw, S.view.pitch); if (!q) { st = false; return; }
          var x = view.toPx(q[0], q[1]);
          if (!st) { g.moveTo(x[0], x[1]); st = true; } else g.lineTo(x[0], x[1]);
        });
        g.stroke();
      });
      g.restore();
    }
    /* 三角网格（蓝） */
    if (d.mesh && S.showMesh) {
      g.save(); g.strokeStyle = COL.blue; g.lineWidth = 0.9; g.globalAlpha = 0.9;
      var V = d.mesh.vertices, P2 = V.map(function (p) { return project3(p, S.view.yaw, S.view.pitch); });
      d.mesh.tris.forEach(function (t) {
        var a = P2[t[0]], b = P2[t[1]], c = P2[t[2]];
        if (!a || !b || !c) return;
        var pa = view.toPx(a[0], a[1]), pb = view.toPx(b[0], b[1]), pc = view.toPx(c[0], c[1]);
        g.beginPath(); g.moveTo(pa[0], pa[1]); g.lineTo(pb[0], pb[1]); g.lineTo(pc[0], pc[1]); g.closePath(); g.stroke();
      });
      g.restore();
    }
    /* 顶点（橙点） */
    if (d.mesh) {
      g.save(); g.fillStyle = COL.acc;
      d.mesh.vertices.forEach(function (p) {
        var q = project3(p, S.view.yaw, S.view.pitch); if (!q) return;
        var x = view.toPx(q[0], q[1]);
        g.beginPath(); g.arc(x[0], x[1], 1.4, 0, Math.PI * 2); g.fill();
      });
      g.restore();
    }
    label(g, d.routes.param ? ('网格 ' + S.nu + '×' + S.nv + ' · 顶点 ' + d.mesh.vertices.length + ' · 三角 ' + d.mesh.tris.length) : '该族没有闭式参数式（不转换）', 10, 14, d.routes.param ? COL.mute : COL.acc);
    label(g, '灰 = 隐式曲面线框 · 蓝 = 三角网格 · 橙 = 网格顶点 · 拖动画布旋转', 10, H - 14, COL.mute);
  }

  /* ================= 信息面板 ================= */
  function renderInfo(d) {
    var p = d.p, q = SE.normalize(p), r = d.routes;
    var html = '';
    html += '<h3>表达（同一对象，三种写法）</h3>';
    html += '<div class="kv"><span>隐式</span><b>F(x,y,z)=0</b></div>';
    html += '<div class="kv"><span>参数</span><b>' + (r.param ? (r.param === 'ellipsoid' ? 'S(u,v) 椭球型（u∈[0,π], v∈[0,2π]）' : 'S(u,v)=(u, v, f(u,v)) 高度场') : '无（本版不做）') + '</b></div>';
    html += '<div class="kv"><span>网格</span><b>' + (d.mesh ? d.mesh.vertices.length + ' 顶点 / ' + d.mesh.tris.length + ' 三角' : '—') + '</b></div>';
    if (!r.param) {
      html += '<p class="status" style="margin:8px 0 0">' + r.note + '</p>';
      html += '<p class="status">选择 球面 / 椭球面 / 椭圆抛物面 / 双曲抛物面 / 二维正态密度曲面 才会出现转换数据。</p>';
      el('info').innerHTML = html;
      return;
    }
    html += '<h3>三种误差口径（不许混着报）</h3>';
    html += '<div class="kv"><span>residual：参数点代回隐式</span><b>' + fmt(d.res) + '</b></div>';
    html += '<div class="kv"><span>弦高：面片中心到曲面</span><b>' + f4(d.chord, 5) + '</b></div>';
    if (d.rt) {
      html += '<div class="kv"><span>往返：网格重新拟合</span><b>' + d.rt.cls.zh + ' · rmse ' + fmt(d.rt.rmse) + '</b></div>';
    }
    html += '<p class="status" style="margin:6px 0 0">residual 应为 0（代数恒等）；弦高随细分下降但不会到 0；往返对二次曲面成立，对高斯这类非二次曲面**有损**。</p>';
    html += '<h3>当前对象</h3><div class="eqbox">' + eqML(SE.latex(q), true) + '</div>';
    html += '<h3>先预测，再验证</h3><details class="qa"><summary>把 nu 从 8 拖到 48，弦高会下降多少倍？把来源换成高斯，往返还能还原吗？</summary><p>弦高随 u 方向段数 nu 按 O(1/nu²) 下降（8→32 约 16 倍量级，实测见状态栏）。高斯不是二次曲面，往返拟合只能得到「最接近的二次曲面」（双叶双曲面），残差 0.18 量级——这就是「转换有损」的数值证据。</p></details>';
    el('info').innerHTML = html;
  }

  /* ================= 控件 ================= */
  function renderControls() {
    var html = '<h4>来源（隐式曲面）</h4><div class="chips">';
    ['sphere', 'ellipsoid', 'parab', 'saddle', 'gauss', 'one', 'cyl'].forEach(function (id) {
      var pr = SE.preset(id);
      html += '<button type="button" data-src="' + id + '"' + (S.src === id ? ' class="on"' : '') + '>' + pr.zh + '</button>';
    });
    html += '</div>';
    html += '<h4>网格细分与视角</h4>';
    html += '<div class="row"><label for="c_nu">u 方向段数 nu</label><input type="range" id="c_nu" min="4" max="64" step="1" value="' + S.nu + '"><output id="c_nuv">' + S.nu + '</output></div>';
    html += '<div class="row"><label for="c_nv">v 方向段数 nv</label><input type="range" id="c_nv" min="4" max="64" step="1" value="' + S.nv + '"><output id="c_nvv">' + S.nv + '</output></div>';
    html += '<div class="row"><label for="c_yaw">偏航 yaw</label><input type="range" id="c_yaw" min="-180" max="180" step="1" value="' + Math.round(S.view.yaw / DEG) + '"><output id="c_yawv">' + Math.round(S.view.yaw / DEG) + '°</output></div>';
    html += '<div class="row"><label for="c_pitch">俯仰 pitch</label><input type="range" id="c_pitch" min="-90" max="90" step="1" value="' + Math.round(S.view.pitch / DEG) + '"><output id="c_pitchv">' + Math.round(S.view.pitch / DEG) + '°</output></div>';
    html += '<label style="display:flex;gap:8px;align-items:center;font-size:13px;margin-top:8px"><input type="checkbox" id="c_mesh"' + (S.showMesh ? ' checked' : '') + '> 显示三角网格</label>';
    html += '<label style="display:flex;gap:8px;align-items:center;font-size:13px;margin-top:4px"><input type="checkbox" id="c_surf"' + (S.showSurface ? ' checked' : '') + '> 显示隐式曲面线框</label>';
    html += '<label style="display:flex;gap:8px;align-items:center;font-size:13px;margin-top:4px"><input type="checkbox" id="c_persp"' + (S.persp ? ' checked' : '') + '> 透视投影（取消为正交）</label>';
    el('controls').innerHTML = html;
  }
  function wireControls() {
    var c = el('controls');
    on(c, 'click', function (ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest('button[data-src]') : null;
      if (!b) return;
      S.src = b.getAttribute('data-src');
      renderControls(); wireControls(); redraw();
    });
    c.querySelectorAll('input[type=range]').forEach(function (inp) {
      on(inp, 'input', function () {
        var id = inp.id, v = +inp.value;
        if (id === 'c_nu') { S.nu = Math.round(v); var o = el('c_nuv'); if (o) o.textContent = S.nu; }
        else if (id === 'c_nv') { S.nv = Math.round(v); var o2 = el('c_nvv'); if (o2) o2.textContent = S.nv; }
        else if (id === 'c_yaw') { S.view.yaw = v * DEG; var o3 = el('c_yawv'); if (o3) o3.textContent = fmt0(v) + '°'; }
        else if (id === 'c_pitch') { S.view.pitch = v * DEG; var o4 = el('c_pitchv'); if (o4) o4.textContent = fmt0(v) + '°'; }
        redraw();
      });
    });
    ['c_mesh', 'c_surf', 'c_persp'].forEach(function (id) {
      var chk = el(id); if (!chk) return;
      on(chk, 'change', function () {
        if (id === 'c_mesh') S.showMesh = chk.checked;
        else if (id === 'c_surf') S.showSurface = chk.checked;
        else S.persp = chk.checked;
        redraw();
      });
    });
  }
  function fmt0(v) { return String(Math.round(v)); }

  /* ================= 拖拽 ================= */
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function nudge3(dx, dy) {
    S.view.yaw = clamp(S.view.yaw + dx * 0.008, -Math.PI, Math.PI);
    S.view.pitch = clamp(S.view.pitch + dy * 0.008, -Math.PI / 2, Math.PI / 2);
    var ey = el('c_yaw'), ep = el('c_pitch');
    if (ey) { ey.value = Math.round(S.view.yaw / DEG); var oy = el('c_yawv'); if (oy) oy.textContent = Math.round(S.view.yaw / DEG) + '°'; }
    if (ep) { ep.value = Math.round(S.view.pitch / DEG); var op = el('c_pitchv'); if (op) op.textContent = Math.round(S.view.pitch / DEG) + '°'; }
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
  var last = null;
  function redraw() {
    var d = data();
    last = d;
    draw(d);
    renderInfo(d);
    var s = el('status');
    if (s) s.textContent = '来源 ' + S.src + ' · ' + (d.routes.param ? ('residual ' + fmt(d.res) + ' · 弦高 ' + f4(d.chord, 5) + ' · 往返 ' + (d.rt ? d.rt.cls.zh : '—')) : d.routes.note);
  }

  /* ================= 导出 OBJ ================= */
  function exportObj() {
    if (!last || !last.mesh) { alert('当前族没有参数式，不能导出网格'); return; }
    var txt = CV.meshToObj(last.mesh, S.src);
    var blob = new Blob([txt], { type: 'text/plain' });
    var a = document.createElement('a');
    a.download = 'abc-' + S.src + '-' + S.nu + 'x' + S.nv + '.obj';
    a.href = URL.createObjectURL(blob); a.click();
  }

  function init() {
    readColors();
    renderControls(); wireControls(); bindDrag();
    on(el('btnObj'), 'click', exportObj);
    on(el('btnReset'), 'click', function () { S = { src: 'sphere', nu: 24, nv: 24, showMesh: true, showSurface: true, view: { yaw: 0.62, pitch: 0.42 }, persp: true }; renderControls(); wireControls(); redraw(); });
    redraw();
    window.addEventListener('resize', function () { redraw(); });
    window.__ABC_CONVERT__ = {
      state: S, engine: CV, surf: SE,
      redraw: redraw, current: function () { return last; },
      select: function (id) { S.src = id; renderControls(); wireControls(); redraw(); },
      nudge3: nudge3,
      exportObjText: function () { return last && last.mesh ? CV.meshToObj(last.mesh, S.src) : null; }
    };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
