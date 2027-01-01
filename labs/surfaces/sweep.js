/* sweep.js — ABC-04 形态生成器界面（扫掠）
 * 依赖：DimEngine、Expr、ExprCurve、SweepEngine、MathFmt。
 * 无第三方库；Canvas 2D；所有绘制函数在调用前定义。
 */
(function () {
  'use strict';
  var DE = window.DimEngine;
  var EC = window.ExprCurve;
  var SW = window.SweepEngine;
  var MF = window.MathFmt;
  var DEG = Math.PI / 180;

  function el(id) { return document.getElementById(id); }
  function on(e, ev, fn) { if (e) e.addEventListener(ev, fn); }
  function cssVar(name, fb) {
    var v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fb;
  }
  var COL = {};
  function readColors() {
    COL.bg = cssVar('--abc-bg', '#faf9f6'); COL.ink = cssVar('--abc-ink', '#1c1b19');
    COL.mute = cssVar('--abc-mute', '#6a6155'); COL.line = cssVar('--abc-line', '#e4e0d6');
    COL.acc = cssVar('--abc-acc', '#b3541e'); COL.blue = cssVar('--abc-blue', '#2b4f81');
    COL.soft = cssVar('--abc-soft', '#f1ede4');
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
  function fmt(x, n) {
    if (typeof x !== 'number' || !isFinite(x)) return '—';
    if (Math.abs(x) < 1e-12) return '0';
    return x.toFixed(n === undefined ? 4 : n).replace(/\.?0+$/, '');
  }
  function eqML(tex, display) { return MF.toMathML(tex, display !== false); }

  /* ================= 状态 ================= */
  var S = {
    sel: 'cylinder',
    path: 'line', section: 'circle',
    twist: 0, scale: 1,
    custom: { path: null, section: null },   // 表达式模式时保存函数
    expr: { px: 'cos(2*pi*v)', py: 'sin(2*pi*v)', pz: 'v', cx: 'cos(2*pi*u)', cy: 'sin(2*pi*u)' },
    useExpr: false,
    frameMode: 'rmf', up: [0, 0, 1],
    view: { yaw: 0.62, pitch: 0.42 },
    persp: true,
    nv: 56, nu: 56
  };

  function readParams() {
    var cfg = { path: S.path, section: S.section, twist: S.twist, scale: S.scale, nv: S.nv, nu: S.nu, frameMode: S.frameMode, up: S.up };
    if (S.useExpr) {
      /* 表达式不合法：直接抛给 redraw 统一 catch 显示错误，不要静默回退到旧几何 */
      cfg.path = EC.path([S.expr.px, S.expr.py, S.expr.pz]);
      cfg.section = EC.section([S.expr.cx, S.expr.cy]);
    }
    return cfg;
  }

  /* ================= 绘制 ================= */
  function fixedView(R, W, H, pad) {
    var p = pad === undefined ? 26 : pad;
    var scale = (Math.min(W, H) - 2 * p) / (2 * R);
    return {
      scale: scale, R: R,
      toPx: function (x, y) { return [W / 2 + x * scale, H / 2 - y * scale]; }
    };
  }
  function project3(p, yaw, pitch) {
    var r = DE.rotatePlane(p, 1, 2, pitch);
    r = DE.rotatePlane(r, 0, 2, yaw);
    if (!S.persp) return [r[0], r[1]];
    var dist = 8.0, fov = 44 * DEG;
    var pp = DE.projectPerspective([r[0], r[1], r[2]], { eye: [0, 0, dist], target: [0, 0, 0], up: [0, 1, 0], fov: fov, near: 0.1, aspect: 1 });
    if (!pp.visible) return null;
    var f = 1 / Math.tan(fov / 2);
    return [pp.x * dist / f, pp.y * dist / f];
  }

  function modelRadius(sm) {
    var R = 0.6;
    for (var j = 0; j < sm.nv; j++) for (var i = 0; i < sm.nu; i++) {
      var p = sm.grid[j][i]; R = Math.max(R, Math.hypot(p[0], p[1], p[2]));
    }
    return R * 1.08;
  }

  function draw(sm, cfg) {
    var cv = el('cv3d'), r = setupCanvas(cv), g = r.g, W = r.W, H = r.H;
    var view = fixedView(modelRadius(sm), W, H, 26);
    /* 坐标网格 */
    g.save(); g.strokeStyle = COL.line; g.lineWidth = 1;
    g.beginPath(); var o = view.toPx(0, 0); g.moveTo(0, o[1]); g.lineTo(W, o[1]); g.moveTo(o[0], 0); g.lineTo(o[0], H); g.stroke(); g.restore();
    var proj = function (p) { return project3(p, S.view.yaw, S.view.pitch); };

    /* 曲面线框：沿 u 的环（每个 v 一圈）+ 沿 v 的母线（每个 u 一条） */
    g.save(); g.lineJoin = 'round';
    /* 母线（沿路径方向）—— 先画，细一些 */
    g.strokeStyle = COL.blue; g.lineWidth = 1; g.globalAlpha = 0.9;
    for (var i = 0; i < sm.nu; i += 2) {
      g.beginPath(); var started = false;
      for (var j = 0; j < sm.nv; j++) {
        var q = proj(sm.grid[j][i]); if (!q) { started = false; continue; }
        var px = view.toPx(q[0], q[1]);
        if (!started) { g.moveTo(px[0], px[1]); started = true; } else g.lineTo(px[0], px[1]);
      }
      g.stroke();
    }
    /* 环（截面）—— 每 4 个 v 画一圈 */
    g.strokeStyle = COL.mute; g.lineWidth = 0.9; g.globalAlpha = 0.75;
    for (var j2 = 0; j2 < sm.nv; j2 += 4) {
      g.beginPath(); var st2 = false;
      for (var i2 = 0; i2 <= sm.nu; i2++) {
        var ii = i2 % sm.nu;
        var q2 = proj(sm.grid[j2][ii]); if (!q2) { st2 = false; continue; }
        var p2 = view.toPx(q2[0], q2[1]);
        if (!st2) { g.moveTo(p2[0], p2[1]); st2 = true; } else g.lineTo(p2[0], p2[1]);
      }
      g.stroke();
    }
    g.restore();

    /* 路径 γ(v)：橙粗线 */
    g.save(); g.strokeStyle = COL.acc; g.lineWidth = 2.4; g.lineJoin = 'round';
    g.beginPath(); var startedP = false;
    for (var k = 0; k < sm.nv; k++) {
      var qp = proj(sm.pathPts[k]); if (!qp) { startedP = false; continue; }
      var pp = view.toPx(qp[0], qp[1]);
      if (!startedP) { g.moveTo(pp[0], pp[1]); startedP = true; } else g.lineTo(pp[0], pp[1]);
    }
    g.stroke(); g.restore();

    /* 折叠高亮：若存在折叠，标出截面交叠的位置 */
    var fold = SW.foldCheck(cfg, sm);
    if (fold.folded) {
      label(g, '折叠：s·κ = ' + fmt(fold.value, 2) + ' > 1（管道内壁翻出）', 10, 14, COL.acc);
    } else {
      label(g, '无折叠（max s·κ = ' + fmt(fold.value, 2) + '）', 10, 14, COL.mute);
    }
    label(g, '截面 + 路径 + 扭转/缩放 → 扫掠面 · 拖动画布旋转', 10, H - 14, COL.mute);
  }

  /* ================= 信息面板 ================= */
  function renderInfo(sm, cfg) {
    var inv = SW.shapeInvariant(cfg, sm);
    var fold = SW.foldCheck(cfg, sm);
    var area = SW.surfaceArea(sm);
    var pLen = SW.arcLength(sm.pathPts);
    var cLen = SW.perimeter(sm.secFn, 256);
    var html = '';
    html += '<h3>构造</h3>';
    html += '<div class="eqbox">' + eqML('S(u,v)=\\gamma(v)+s(v)\\,\\tilde{C}(u,v)', true) + '</div>';
    html += '<div class="eqbox" style="margin-top:6px">' + eqML('\\tilde{C}=C_1\\,e_1+C_2\\,e_2,\\quad C=\\cos\\theta\\,(C_1,C_2)-\\sin\\theta\\,(-C_2,C_1)', true) + '</div>';
    html += '<p class="status" style="margin:6px 0 0">扭转 θ(v) 把截面在法平面内转一个角（C=(C₁,C₂) → (C₁cosθ−C₂sinθ, C₁sinθ+C₂cosθ)）；缩放 s(v) 只把截面放大缩小。（公式里的尺度参数在面板下方可调。）</p>';
    html += '<h3>当前参数</h3>';
    html += '<div class="kv"><span>路径 γ(v)</span><b>' + (S.useExpr ? '表达式' : (SW.PATHS[S.path] ? SW.PATHS[S.path].zh : S.path)) + '</b></div>';
    html += '<div class="kv"><span>截面 C(u)</span><b>' + (S.useExpr ? '表达式' : (SW.SECTIONS[S.section] ? SW.SECTIONS[S.section].zh : S.section)) + '</b></div>';
    html += '<div class="kv"><span>扭转 θ(v)</span><b>' + fmt(S.twist, 3) + ' rad（' + fmt(S.twist / DEG, 0) + '°）</b></div>';
    html += '<div class="kv"><span>缩放 s(v)</span><b>' + (typeof S.scale === 'number' ? fmt(S.scale, 3) + '（常数）' : '随 v 变化') + '</b></div>';
    html += '<div class="kv"><span>标架</span><b>' + ({ rmf: '旋转最小（RMF）', frenet: 'Frenet', fixed: '固定向量 (0,0,1)' }[S.frameMode] || S.frameMode) + '</b></div>';
    html += '<h3>不变量与判据</h3>';
    html += '<div class="kv"><span>保形 |S−γ| = s·|C|</span><b>最大偏差 ' + inv.toExponential(1) + '</b></div>';
    html += '<div class="kv"><span>折叠判据 max s·κ</span><b>' + fmt(fold.value, 4) + (fold.folded ? ' → 折叠（>1）' : ' → 不折叠') + '</b></div>';
    html += '<div class="kv"><span>路径长 / 截面周长</span><b>' + fmt(pLen, 4) + ' / ' + fmt(cLen, 4) + '</b></div>';
    html += '<div class="kv"><span>曲面面积（数值）</span><b>' + fmt(area, 4) + '</b></div>';
    if (S.useExpr) {
      html += '<div class="kv"><span>表达式状态</span><b class="' + (S.exprError ? 'bad' : '') + '">' + (S.exprError ? '错误：' + S.exprError : '解析通过') + '</b></div>';
    }
    html += '<h3>先预测，再验证</h3><details class="qa"><summary>把缩放拖到 1.6（圆环路径），会出现什么？把扭转拖到 180° 呢？</summary><p>缩放 1.6 > 路径曲率半径 1 → s·κ = 1.6 > 1，管道内壁翻出（折叠）。扭转只旋转截面、不改变到路径的距离（保形不变量仍为 0 误差），每引入 90° 扭转，方截面看起来就多转一个直角。</p></details>';
    el('info').innerHTML = html;
  }

  /* ================= 控件 ================= */
  function sliderRow(id, labelText, value, min, max, step, unit) {
    return '<div class="row"><label for="' + id + '">' + labelHtml(labelText) + '</label>' +
      '<input type="range" id="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + value + '">' +
      '<output id="' + id + 'v">' + fmt(value, 2) + (unit || '') + '</output></div>';
  }
  function labelHtml(text) {
    var t = String(text || '');
    if (t.indexOf('$') < 0) return t;
    return t.replace(/\$([^$]+)\$/g, function (m, tex) { return MF.toMathML(tex, false); });
  }

  function renderControls() {
    var html = '<h4>预设</h4><div class="chips">';
    SW.PRESETS.forEach(function (p) { html += '<button type="button" data-preset="' + p.id + '"' + (S.sel === p.id && !S.useExpr ? ' class="on"' : '') + '>' + p.zh + '</button>'; });
    html += '</div>';
    html += '<h4>路径 γ(v)</h4><div class="chips">';
    Object.keys(SW.PATHS).forEach(function (k) { html += '<button type="button" data-path="' + k + '"' + (!S.useExpr && S.path === k ? ' class="on"' : '') + '>' + SW.PATHS[k].zh + '</button>'; });
    html += '</div>';
    html += '<h4>截面 C(u)</h4><div class="chips">';
    Object.keys(SW.SECTIONS).forEach(function (k) { html += '<button type="button" data-section="' + k + '"' + (!S.useExpr && S.section === k ? ' class="on"' : '') + '>' + SW.SECTIONS[k].zh + '</button>'; });
    html += '</div>';
    html += '<h4>标架（法平面里的两个方向）</h4><div class="chips">';
    [['rmf', '旋转最小（默认）'], ['frenet', 'Frenet'], ['fixed', '固定 up=(0,0,1)']].forEach(function (m) {
      html += '<button type="button" data-frame="' + m[0] + '"' + (S.frameMode === m[0] ? ' class="on"' : '') + '>' + m[1] + '</button>';
    });
    html += '</div><p class="status" style="margin:2px 0 0">Frenet 在拐点会翻转（e₁ 反向）；旋转最小不会。换标架不改变保形不变量。</p>';
    html += '<h4>变化律</h4>';
    html += sliderRow('W_twist', '扭转 θ 总量（rad）', S.twist, -Math.PI, Math.PI, 0.05, '');
    html += sliderRow('W_scale', '缩放 s', S.scale, 0.2, 2, 0.02, '');
    html += '<h4>用表达式写路径与截面（受限表达式，变量 v / u）</h4>';
    html += '<label class="chk" style="display:flex;gap:8px;align-items:center;font-size:13px;margin:4px 0 2px"><input type="checkbox" id="useExpr"' + (S.useExpr ? ' checked' : '') + '> 启用表达式</label>';
    html += '<div class="expr">';
    html += '<input id="ex_px" value="' + S.expr.px + '" aria-label="路径 x(v)">';
    html += '<input id="ex_py" value="' + S.expr.py + '" aria-label="路径 y(v)">';
    html += '<input id="ex_pz" value="' + S.expr.pz + '" aria-label="路径 z(v)">';
    html += '<input id="ex_cx" value="' + S.expr.cx + '" aria-label="截面 x(u)">';
    html += '<input id="ex_cy" value="' + S.expr.cy + '" aria-label="截面 y(u)">';
    html += '</div><p class="status" style="margin:2px 0 0">三格路径 (x,y,z) 是 v∈[0,1] 的函数；两格截面 (x,y) 是 u∈[0,1) 的函数。语法同表达式内核：+ − × ÷ ^、sin cos tan exp log sqrt abs、pi e tau。</p>';
    html += '<h4>视角与透视</h4>';
    html += sliderRow('V_yaw', '偏航 yaw', Math.round(S.view.yaw / DEG), -180, 180, 1, '°');
    html += sliderRow('V_pitch', '俯仰 pitch', Math.round(S.view.pitch / DEG), -90, 90, 1, '°');
    html += '<label class="chk" style="display:flex;gap:8px;align-items:center;font-size:13px;margin-top:8px"><input type="checkbox" id="optPersp"' + (S.persp ? ' checked' : '') + '> 三维视窗用透视投影（取消为正交）</label>';
    el('controls').innerHTML = html;
  }

  function wireControls() {
    var c = el('controls');
    c.querySelectorAll('input[type=range]').forEach(function (inp) {
      on(inp, 'input', function () {
        var id = inp.id, v = +inp.value, out = el(id + 'v');
        if (id === 'W_twist') { S.twist = v; if (out) out.textContent = fmt(v, 2); }
        else if (id === 'W_scale') { S.scale = v; if (out) out.textContent = fmt(v, 2); }
        else if (id === 'V_yaw') { S.view.yaw = v * DEG; if (out) out.textContent = fmt(v, 0) + '°'; }
        else if (id === 'V_pitch') { S.view.pitch = v * DEG; if (out) out.textContent = fmt(v, 0) + '°'; }
        redraw();
      });
    });
    var chk = el('optPersp'); if (chk) on(chk, 'change', function () { S.persp = chk.checked; redraw(); });
    var ue = el('useExpr'); if (ue) on(ue, 'change', function () { S.useExpr = ue.checked; S.exprError = null; renderControls(); wireControls(); redraw(); });
    ['px', 'py', 'pz', 'cx', 'cy'].forEach(function (k) {
      var inp = el('ex_' + k); if (!inp) return;
      on(inp, 'input', function () { S.expr[k] = inp.value; S.useExpr = true; redraw(); });
    });
    c.querySelectorAll('button[data-frame]').forEach(function (b) {
      on(b, 'click', function () { S.frameMode = b.getAttribute('data-frame'); renderControls(); wireControls(); redraw(); });
    });
    c.querySelectorAll('button[data-preset]').forEach(function (b) {
      on(b, 'click', function () {
        var pr = SW.preset(b.getAttribute('data-preset'));
        S.sel = b.getAttribute('data-preset'); S.useExpr = false; S.exprError = null;
        S.path = pr.cfg.path; S.section = pr.cfg.section;
        S.twist = (typeof pr.cfg.twist === 'number') ? pr.cfg.twist : 0;
        S.scale = (typeof pr.cfg.scale === 'number') ? pr.cfg.scale : 0.001;
        if (typeof pr.cfg.scale === 'function') { S.scale = pr.cfg.scale(1) / 2 + 0.001; }
        S.customScaleFn = (typeof pr.cfg.scale === 'function') ? pr.cfg.scale : null;
        renderControls(); wireControls(); redraw();
      });
    });
    c.querySelectorAll('button[data-path]').forEach(function (b) {
      on(b, 'click', function () { S.path = b.getAttribute('data-path'); S.useExpr = false; S.sel = ''; renderControls(); wireControls(); redraw(); });
    });
    c.querySelectorAll('button[data-section]').forEach(function (b) {
      on(b, 'click', function () { S.section = b.getAttribute('data-section'); S.useExpr = false; S.sel = ''; renderControls(); wireControls(); redraw(); });
    });
  }

  /* ================= 拖拽 ================= */
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function setRange(id, v) { var e = el(id); if (e) e.value = v; var o = el(id + 'v'); if (o) o.textContent = fmt(v, 0) + '°'; }
  function nudge3(dx, dy) {
    S.view.yaw = clamp(S.view.yaw + dx * 0.008, -Math.PI, Math.PI);
    S.view.pitch = clamp(S.view.pitch + dy * 0.008, -Math.PI / 2, Math.PI / 2);
    setRange('V_yaw', Math.round(S.view.yaw / DEG)); setRange('V_pitch', Math.round(S.view.pitch / DEG));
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
  var lastSm = null, lastCfg = null;
  function redraw() {
    S.exprError = null; S.sampleError = null;
    var cfg, sm;
    try {
      cfg = readParams();
      if (cfg.scale === 0.001 && S.customScaleFn) cfg.scale = S.customScaleFn;
      sm = SW.sample(cfg);
    } catch (e) {
      S.sampleError = e.message; S.exprError = e.message;
      var s0 = el('status'); if (s0) s0.textContent = '表达式错误：' + e.message;
      return;
    }
    lastSm = sm; lastCfg = cfg;
    draw(sm, cfg);
    renderInfo(sm, cfg);
    var s = el('status');
    if (s) s.textContent = '形态生成器：' + (S.useExpr ? '表达式模式' : (S.sel || (S.path + ' × ' + S.section))) + ' · 拖动画布旋转 · ' + sm.nv + '×' + sm.nu + ' 采样';
  }

  /* ================= 导出 ================= */
  function exportPNG() {
    var cv = el('cv3d'); var a = document.createElement('a');
    a.download = 'abc-sweep-' + (S.sel || 'custom') + '.png'; a.href = cv.toDataURL('image/png'); a.click();
  }

  /* ================= 初始化 ================= */
  function applyPreset(id) {
    var pr = SW.preset(id);
    S.sel = id; S.useExpr = false; S.exprError = null;
    S.path = pr.cfg.path; S.section = pr.cfg.section;
    S.twist = typeof pr.cfg.twist === 'number' ? pr.cfg.twist : 0;
    S.customScaleFn = typeof pr.cfg.scale === 'function' ? pr.cfg.scale : null;
    S.scale = typeof pr.cfg.scale === 'number' ? pr.cfg.scale : 1;
    renderControls(); wireControls(); redraw();
  }

  function init() {
    readColors();
    applyPreset('cylinder');
    bindDrag();
    on(el('btnReset'), 'click', function () { S.view = { yaw: 0.62, pitch: 0.42 }; S.persp = true; applyPreset('cylinder'); });
    on(el('btnPng'), 'click', exportPNG);
    window.addEventListener('resize', function () { redraw(); });
    window.__ABC_SWEEP__ = {
      state: S, engine: SW, expr: EC,
      applyPreset: applyPreset, current: function () { return { sm: lastSm, cfg: lastCfg }; },
      redraw: redraw, nudge3: nudge3
    };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
