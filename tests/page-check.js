/* page-check.js — 无头浏览器跑界面断言（node ABC/tests/page-check.js）
 * 把断言脚本注入 dist/dimension-lab.html 的临时副本，用 Chrome headless 执行后读回结果。
 * 不依赖 Playwright / Puppeteer；只要求本机有 Chrome。 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist', 'dimension-lab.html');
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const TEST = `
<script>
window.__ERRS__ = [];
window.addEventListener('error', function (e) { window.__ERRS__.push(String(e.message)); });
window.addEventListener('load', function () {
  var out = [];
  function ok(name, cond, extra) { out.push((cond ? 'PASS ' : 'FAIL ') + name + (extra ? ' | ' + extra : '')); }
  function near(a, b, t) { return Math.abs(a - b) <= (t || 1e-6); }
  try {
    var A = window.__ABC__, DE = A.engine, S = A.state;
    // A: θ=90° 退化线段
    A.selectExp('A'); A.preset('A_90');
    var st = A.currentState();
    var inv = st.inv();
    ok('A 90° 退化', inv['退化'].indexOf('是') === 0, JSON.stringify(inv));
    ok('A 90° y 恒 0', st.proj2.every(function (p) { return Math.abs(p[1]) < 1e-9; }));
    A.preset('A_45');
    st = A.currentState(); inv = st.inv();
    ok('A 45° 短半轴 cos45', near(parseFloat(inv['短半轴 b']), Math.SQRT1_2, 1e-3), inv['短半轴 b']);
    // B: 三视图
    A.selectExp('B'); st = A.currentState();
    ok('B 采样 361', st.proj2.length === 361);
    var xyR = st.mini.XY.map(function (p) { return Math.hypot(p[0], p[1]); });
    ok('B XY 投影是单位圆', xyR.every(function (r) { return near(r, 1, 1e-9); }));
    var xz = st.mini.XZ, zmin = Math.min.apply(null, xz.map(function (p) { return p[1]; }));
    var zmax = Math.max.apply(null, xz.map(function (p) { return p[1]; }));
    ok('B XZ 投影 z 跨度为螺距×总转角', near(zmax - zmin, S.B.pitch * Math.PI * 2 * S.B.turns, 1e-6), (zmax - zmin).toFixed(4));
    // C: 四个预设
    A.selectExp('C'); A.preset('C_circle');
    st = A.currentState();
    var r1 = st.proj2.map(function (p) { return Math.hypot(p[0], p[1]); });
    ok('C 圆：投影半径恒 1', r1.every(function (r) { return near(r, 1, 1e-9); }));
    A.preset('C_eight');
    st = A.currentState();
    var minR = Math.min.apply(null, st.proj2.map(function (p) { return Math.hypot(p[0], p[1]); }));
    ok('C 八字：过原点', minR < 1e-6, 'minR=' + minR);
    var xs = st.proj2.map(function (p) { return p[0]; }), ys = st.proj2.map(function (p) { return p[1]; });
    ok('C 八字：横纵范围 ±1', near(Math.max.apply(null, xs.map(Math.abs)), 1, 1e-6) && near(Math.max.apply(null, ys.map(Math.abs)), 1, 1e-6));
    A.preset('C_twice');
    st = A.currentState();
    var r2 = st.proj2.map(function (p) { return Math.hypot(p[0], p[1]); });
    ok('C 绕两遍：半径恒 1', r2.every(function (r) { return near(r, 1, 1e-9); }));
    var half = Math.floor((st.proj2.length - 1) / 2);
    var p0 = st.proj2[0], ph = st.proj2[half];
    ok('C 绕两遍：t 与 t+π 投影重合', near(p0[0], ph[0], 1e-9) && near(p0[1], ph[1], 1e-9));
    // D: 超立方体
    A.selectExp('D'); st = A.currentState();
    ok('D 16 顶点', st.vertices4.length === 16);
    ok('D 32 边', st.edges.length === 32);
    ok('D 旋转后边长恒 2', st.edges.every(function (e) { return near(DE.distance(st.vertices4[e[0]], st.vertices4[e[1]]), 2, 1e-9); }));
    ok('D 顶点范数恒 2', st.vertices4.every(function (v) { return near(DE.norm(v), 2, 1e-9); }));
    // 配置导出 → 导入一致
    A.selectExp('C'); A.preset('C_inner'); A.preset('C_circle'); A.state.C.alpha = 0.5; A.redraw();
    var before = JSON.stringify(A.currentState().proj2);
    var cfg = JSON.parse(JSON.stringify(A.exportConfig()));
    A.preset('C_twice');
    A.importConfig(cfg);
    var after = JSON.stringify(A.currentState().proj2);
    ok('配置导出→导入 结果一致', before === after);
    // E: 三叶结投影——交叉数随观察角度变，α=30° 恰为 3
    A.selectExp('E'); A.preset('E_0');
    ok('E α=0° 投影无交叉', A.currentState().crossings.length === 0, 'n=' + A.currentState().crossings.length);
    A.preset('E_30');
    ok('E α=30° 投影 3 个交叉', A.currentState().crossings.length === 3, 'n=' + A.currentState().crossings.length);
    A.preset('E_60');
    ok('E α=60° 投影 4 个交叉', A.currentState().crossings.length === 4, 'n=' + A.currentState().crossings.length);
    A.preset('E_90');
    ok('E α=90° 投影 2 个交叉', A.currentState().crossings.length === 2, 'n=' + A.currentState().crossings.length);
    A.preset('E_30');
    ok('E 三个交叉点都在曲线附近', A.currentState().crossings.every(function (c) { return Math.hypot(c[0], c[1]) < 1.2; }));
    // 三维视窗：透视相机方向性（屏幕右=+x、屏幕上=+y；近大远小）
    var p1 = DE.projectPerspective([1, 0, 0], { eye: [0, 0, 5], target: [0, 0, 0], up: [0, 1, 0], fov: Math.PI / 3, near: 0.1, aspect: 1 });
    var p2 = DE.projectPerspective([0, 1, 0], { eye: [0, 0, 5], target: [0, 0, 0], up: [0, 1, 0], fov: Math.PI / 3, near: 0.1, aspect: 1 });
    ok('透视相机 +x 映射到屏幕右、+y 映射到屏幕上', p1.x > 0 && Math.abs(p1.y) < 1e-9 && p2.y > 0 && Math.abs(p2.x) < 1e-9);
    var pn = DE.projectPerspective([1, 0, 1], { eye: [0, 0, 5], target: [0, 0, 0], up: [0, 1, 0], fov: Math.PI / 3, near: 0.1, aspect: 1 });
    var pf = DE.projectPerspective([1, 0, -1], { eye: [0, 0, 5], target: [0, 0, 0], up: [0, 1, 0], fov: Math.PI / 3, near: 0.1, aspect: 1 });
    ok('透视：近大远小', Math.abs(pn.x) > Math.abs(pf.x));
    // 拖拽：设置 dragSim 函数验证状态变化（不依赖真实指针事件）
    A.selectExp('E'); A.preset('E_30');
    var beforeTilt = A.state.E.tilt;
    A.nudge('E', 100, 0); // 模拟拖拽 dx=100
    ok('拖拽 2D 画布改变投影倾斜角', Math.abs(A.state.E.tilt - beforeTilt) > 0.1, 'tilt=' + A.state.E.tilt);
    A.selectExp('A');
    var beforeTh = A.state.A.th;
    A.nudge('A', 0, 50);
    ok('拖拽 2D 画布改变 A 的倾斜角', Math.abs(A.state.A.th - beforeTh) > 0.1);
    A.selectExp('C');
    var beforeYaw = A.state.view3.yaw;
    A.nudge('V3', 40, 0);
    ok('拖拽 3D 画布改变三维视角', Math.abs(A.state.view3.yaw - beforeYaw) > 0.1);
    // 透视开关与视角进入配置导出
    A.state.persp = false; A.redraw();
    var cfg2 = JSON.parse(JSON.stringify(A.exportConfig()));
    ok('配置含 persp / view3 / E', cfg2.persp === false && !!cfg2.view3 && !!cfg2.E);
    // F: 高维球切片——半径 r=√(1−h²)，维度链 n → n−1
    A.selectExp('F'); A.preset('F_dim4');
    st = A.currentState();
    ok('F 4 维球 → 3 维球（内在维度 3）', st.ambient === 4 && st.intrinsic === 3, 'ambient=' + st.ambient);
    ok('F h=0.4 截面半径 √(1−0.16)=0.9165', near(st.sliceRadius, Math.sqrt(1 - 0.16), 1e-9), 'r=' + st.sliceRadius);
    ok('F 截面圆半径与 r 一致', st.proj2.every(function (q) { return near(Math.hypot(q[0], q[1]), st.sliceRadius, 1e-9); }));
    A.preset('F_dim3'); st = A.currentState();
    ok('F 3 维球 → 圆（内在维度 2）', st.ambient === 3 && st.intrinsic === 2);
    ok('F 3 维球切片带 z=h 平面', near(st.proj3[0][2], A.state.F.h, 1e-9));
    A.preset('F_dim5'); st = A.currentState();
    ok('F 5 维球 → 4 维球（内在维度 4）', st.ambient === 5 && st.intrinsic === 4);
    // h=±1 退化：半径 0
    A.state.F.h = 1; A.redraw(); st = A.currentState();
    ok('F h=1 退化为点（r=0）', near(st.sliceRadius, 0, 1e-12), 'r=' + st.sliceRadius);
    ok('F 不变量含退化提示', st.inv()['退化'].indexOf('是') === 0);
    A.preset('F_dim4'); A.state.F.h = 0; A.redraw();
    ok('F h=0 截面最大 r=1', near(A.currentState().sliceRadius, 1, 1e-12));
    // 拖拽 F 改 h
    A.state.F.h = 0; A.nudge('F', 100, 0);
    ok('拖拽 2D 画布改变切片位置 h', Math.abs(A.state.F.h) > 0.1, 'h=' + A.state.F.h);
    // 配置含 F
    ok('配置含 F', !!A.exportConfig().F);
    // G: 逆问题不唯一——不同 z(s) 的三维来源投影成同一条二维轮廓
    A.selectExp('G'); A.preset('C_circle');
    A.state.G.src = 'circle'; A.state.G.twist = 0; A.state.G.amp = 0.5; A.redraw();
    function gProj(lift) { A.state.G.lift = lift; A.redraw(); return JSON.stringify(A.currentState().proj2); }
    var pArch = gProj('arch'), pWave = gProj('wave'), pTent = gProj('tent');
    ok('G 拱形/波纹/帐篷 三维来源的二维投影完全相同', pArch === pWave && pWave === pTent);
    // 但三维 z 不同：三种来源的 z 范围应不同
    function gZ(lift) { A.state.G.lift = lift; A.redraw(); var s = A.currentState(); return s.proj3.map(function (q) { return q[2]; }); }
    var zA = gZ('arch'), zW = gZ('wave'), zT = gZ('tent');
    ok('G 三种三维来源的 z 不同（逆问题多解）', Math.max.apply(null, zA.map(Math.abs)) > 0.1 && JSON.stringify(zA) !== JSON.stringify(zW));
    // 三维距离 ≥ 二维投影距离（正交投影是压缩：比较同一对点的距离）
    A.state.G.lift = 'arch'; A.state.G.twist = 0; A.redraw();
    var sG = A.currentState();
    function d2(p, q) { return Math.hypot(p[0] - q[0], p[1] - q[1]); }
    function d3(p, q) { return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); }
    ok('G 三维距离 ≥ 二维投影距离（正交投影压缩）', sG.pts.every(function (o, i) {
      if (i === 0) return true;
      var a = sG.pts[i - 1].v, b = o.v;
      return d3(a, b) >= d2(sG.proj2[i - 1], sG.proj2[i]) - 1e-12;
    }));
    // 振幅=0 时三维来源退化为平面曲线（z 恒 0）
    A.state.G.amp = 0; A.redraw();
    ok('G 振幅 0 时 z 恒 0（退化为平面曲线）', A.currentState().pts.every(function (o) { return Math.abs(o.v[2]) < 1e-12; }));
    A.state.G.amp = 0.5; A.state.G.twist = 30; A.redraw();
    var sG2 = A.currentState();
    ok('G 有 3 个来源且可调扭转', sG2.inv()['三维来源数量'].indexOf('3') === 0 && sG2.inv()['扭转角'].indexOf('30') === 0);
    ok('G 配置含 G', !!A.exportConfig().G);
    // H: 傅里叶曲线的高维来源（D10）
    A.selectExp('H'); A.state.H.shape = 'square'; A.state.H.K = 4; A.state.H.mode = 'energy'; A.redraw();
    var h0 = A.currentState();
    ok('H 环境维度 2K=8、内在维度 1', h0.ambient === 8 && h0.intrinsic === 1, 'ambient=' + h0.ambient);
    ok('H 选 K=4 时取 1,3,5,7 次谐波', h0.terms.map(function (t) { return t.k; }).join(',') === '1,3,5,7', h0.terms.map(function (t) { return t.k; }).join(','));
    ok('H 对角观察基正交归一', A.engine.isOrthonormal(h0.basis, 1e-9));
    ok('H 2D 投影点数 361（含闭合重复点）', h0.proj2.length === 361);
    // K 增大 → 能量保留比例增大、最大偏差减小
    A.state.H.K = 1; A.redraw();
    var h1 = A.currentState(), inv1 = h1.inv();
    A.state.H.K = 8; A.redraw();
    var h8 = A.currentState(), inv8 = h8.inv();
    var e1 = parseFloat(inv1['能量保留']), e8 = parseFloat(inv8['能量保留']);
    ok('H K=1→8 能量保留 98.5%→99.99%', e1 > 98 && e1 < 99 && e8 > 99.9, e1 + ' → ' + e8);
    ok('H K=1 最大偏差 0.189 → K=8 0.025', Math.abs(parseFloat(inv1['最大偏差（点到折线）']) - 0.189) < 3e-3 && Math.abs(parseFloat(inv8['最大偏差（点到折线）']) - 0.025) < 3e-3, inv1['最大偏差（点到折线）'] + ' → ' + inv8['最大偏差（点到折线）']);
    // 高维提升经对角投影 ×√K 还原部分和
    var hr = A.fourier, hA = hr.analyze(hr.shape('square', 360), 60), hSel = hr.select(hA, 4, 'energy');
    var hb = hr.diagonalBasis(4), hg = hr.lift(hA, hSel, 0.3), hp = A.engine.projectOrthographic(hg, hb), he = hr.evaluate(hA, hSel, 0.3);
    ok('H lift→projectOrthographic ×√K = evaluate', Math.abs(hp[0] * 2 - he[0]) < 1e-12 && Math.abs(hp[1] * 2 - he[1]) < 1e-12);
    // 心形：K=4 即精确（只有 1–4 次非零谐波）
    A.state.H.shape = 'heart'; A.state.H.K = 4; A.redraw();
    ok('H 心形 K=4 偏差 ≈ 0', parseFloat(A.currentState().inv()['最大偏差（点到折线）']) < 1e-9, A.currentState().inv()['最大偏差（点到折线）']);
    // 方波：过冲超出正方形角 √2
    A.state.H.shape = 'squarejump'; A.state.H.K = 4; A.redraw();
    var hj = A.currentState();
    var maxR = 0; hj.proj2.forEach(function (p) { maxR = Math.max(maxR, Math.hypot(p[0], p[1])); });
    ok('H 方波 K=4 部分和冲出 √2（Gibbs 过冲）', maxR > 1.5, 'maxR=' + maxR.toFixed(4));
    ok('H 配置含 H', !!A.exportConfig().H);
    // 拖拽 H 改 K
    A.state.H.K = 4; A.nudge('H', 100, 0);
    ok('拖拽 H 改 K', A.state.H.K !== 4, 'K=' + A.state.H.K);

    // I: 自动寻找最有信息量的观察方向（D12）
    A.selectExp('I'); A.state.I.obj = 'harmonic4d'; A.state.I.metric = 'area'; A.state.I.alpha = 0; A.state.I.beta = 0; A.redraw();
    var i0 = A.currentState();
    ok('I 双频 面积最优 ≈ (90°,90°) 且值 2π', Math.abs(i0.search.best.params.alpha - Math.PI / 2) < 0.02 && Math.abs(i0.search.best.params.beta - Math.PI / 2) < 0.02 && Math.abs(i0.search.best.value - 2 * Math.PI) < 5e-3, i0.search.best.value.toFixed(4));
    ok('I 双频 面积(0,0) 约为 π', Math.abs(i0.search.grid.values[0][0] - Math.PI) < 5e-3, i0.search.grid.values[0][0].toFixed(4));
    A.preset('I_best');
    ok('I 跳到最优后角度为 (90°,90°)', Math.abs(A.state.I.alpha - Math.PI / 2) < 0.02 && Math.abs(A.state.I.beta - Math.PI / 2) < 0.02);
    A.state.I.metric = 'sep'; A.redraw();
    var iSep = A.currentState();
    ok('I 双频 分离度最优在 (0°,0°)', Math.abs(iSep.search.best.params.alpha) < 1e-9 && Math.abs(iSep.search.best.params.beta) < 1e-9 && Math.abs(iSep.search.best.value - 0.209) < 2e-3, iSep.search.best.value.toFixed(4));
    A.state.I.metric = 'variance'; A.redraw();
    var iVar = A.currentState();
    ok('I 双频 方差在一切方向恒为 1（网格极差 <1e-9）', Math.abs(iVar.search.best.value - 1) < 1e-6 && Math.max.apply(null, iVar.search.grid.values.flat()) - Math.min.apply(null, iVar.search.grid.values.flat()) < 1e-9);
    A.state.I.metric = 'crossings'; A.redraw();
    ok('I 双频 自交数最优 > 20', A.currentState().search.best.value > 20, 'x=' + A.currentState().search.best.value);
    ok('I 目标函数切换后最优不同（面积 vs 分离度）', i0.search.best.params.alpha > 1.5 && iSep.search.best.params.alpha === 0);
    // 三叶结
    A.state.I.obj = 'trefoil'; A.state.I.metric = 'area'; A.state.I.az = 0; A.state.I.el = 60 * Math.PI / 180; A.redraw();
    var iT = A.currentState();
    ok('I 三叶结 面积最优在俯视 el=±90° 且 ≈ π', Math.abs(Math.abs(iT.search.best.params.el) - Math.PI / 2) < 1e-6 && Math.abs(iT.search.best.value - Math.PI) < 1e-2, iT.search.best.value.toFixed(4));
    ok('I 三叶结 三维点 360 个、proj2 360 点', iT.proj3.length === 360 && iT.proj2.length === 360);
    A.state.I.metric = 'variance'; A.redraw();
    ok('I 三叶结 方差最优 = 0.5', Math.abs(A.currentState().search.best.value - 0.5) < 1e-6);
    A.state.I.metric = 'crossings'; A.redraw();
    ok('I 三叶结 自交数最优 ≥ 7', A.currentState().search.best.value >= 7, 'x=' + A.currentState().search.best.value);
    ok('I 配置含 I', !!A.exportConfig().I);
    ok('I 搜索面板存在（热图 DOM）', !!document.querySelector('.heat'));
    // 配置导出→导入对 H/I 生效
    A.selectExp('H'); A.state.H.shape = 'star'; A.state.H.K = 6; A.redraw();
    var cfgH = JSON.parse(JSON.stringify(A.exportConfig()));
    A.state.H.K = 2; A.redraw();
    A.importConfig(cfgH);
    ok('H 配置往返：shape=star K=6', A.state.H.shape === 'star' && A.state.H.K === 6);
    // 拖拽 I 改观察方向
    A.selectExp('I'); A.state.I.obj = 'harmonic4d'; A.state.I.metric = 'area'; A.state.I.alpha = 0.2; A.state.I.beta = 0.2; A.redraw();
    A.nudge('I', 40, 0);
    ok('拖拽 I 改观察角 α', Math.abs(A.state.I.alpha - 0.2) > 0.1, 'α=' + A.state.I.alpha);

    // 公式排版：课本 / 论文 / 手写风格（原生 MathML），不是代码块
    ['A','B','C','D','E','F','G','H','I'].forEach(function (k) {
      A.selectExp(k);
      var box = document.querySelector('#info .eqbox math');
      ok(k + ' 数学表达用 MathML <math>', !!box && box.namespaceURI === 'http://www.w3.org/1998/Math/MathML' && box.getBoundingClientRect().width > 20, box ? box.getBoundingClientRect().width.toFixed(1) + 'px' : 'none');
      ok(k + ' 没有代码式 mono 公式残留', !document.querySelector('#info .mono') || document.querySelector('#info .mono').textContent.indexOf('Γ') < 0 && document.querySelector('#info .mono').textContent.indexOf('cos') < 0);
    });
    // 投影矩阵是 mathmatrix 表格（mtable），不是 [1, 2] 这样的方括号文本
    A.selectExp('C');
    var tbl = document.querySelector('#info .eqbox mtable');
    ok('观察基用 MathML <mtable> 矩阵', !!tbl && tbl.querySelectorAll('mtd').length === 8, tbl ? tbl.querySelectorAll('mtd').length + ' 格' : 'none');
    // 滑块标签里的行内公式也是 MathML
    ok('观察基滑块标签含行内 <math>', document.querySelectorAll('#controls .row label math').length >= 2, document.querySelectorAll('#controls .row label math').length);

    // 预设 hash：#A/A_90 一次到位（给闭环「动手」用料）
    ok('applyHash 暴露且能设 A_90', typeof A.applyHash === 'function' && A.applyHash('#A/A_90') === true, typeof A.applyHash);
    ok('#A/A_90 后实验 A 角度 90°', A.state.exp === 'A' && Math.abs(A.state.A.th - Math.PI / 2) < 1e-9, A.state.exp + ' ' + A.state.A.th);
    ok('#C/C_twice 后 C 的 α=β=90°', A.applyHash('#C/C_twice') === true && Math.abs(A.state.C.alpha - Math.PI / 2) < 1e-9 && Math.abs(A.state.C.beta - Math.PI / 2) < 1e-9);
    ok('applyHash 对非法值返回 false', A.applyHash('#Z/Z_9') === false && A.applyHash('') === false);

    // 每实验必备项：问题与不变量存在
    ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'].forEach(function (k) {
      A.selectExp(k); var s = A.currentState();
      ok(k + ' 有预测问题与不变量', !!s.question && !!s.inv && Object.keys(s.inv()).length >= 2);
    });
  } catch (e) {
    out.push('FAIL exception | ' + (e && e.stack || e));
  }
  out.push('ERRORS ' + JSON.stringify(window.__ERRS__));
  var d = document.createElement('pre'); d.id = 'test-result'; d.textContent = out.join('\\n');
  document.body.appendChild(d);
});
</script>
`;

const tmp = path.join(os.tmpdir(), 'abc_dimension_pagecheck.html');
fs.writeFileSync(tmp, fs.readFileSync(DIST, 'utf8').replace('</body>', function () { return TEST + '</body>'; }), 'utf8');
const url = 'file:///' + tmp.replace(/\\/g, '/');
const r = spawnSync(CHROME, ['--headless=new', '--disable-gpu', '--virtual-time-budget=4000', '--dump-dom', url], { encoding: 'utf8', timeout: 60000 });
const dom = r.stdout || '';
const m = dom.match(/<pre id="test-result">([\s\S]*?)<\/pre>/);
if (!m) { console.error('未拿到测试结果。Chrome stderr:\n' + (r.stderr || '').slice(-800)); process.exit(1); }
const txt = m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
console.log(txt);
const lines = txt.split('\n');
const fails = lines.filter((l) => l.startsWith('FAIL') || (l.startsWith('ERRORS') && l !== 'ERRORS []'));
console.log('\n页面检查：' + lines.filter((l) => l.startsWith('PASS')).length + ' 通过，' + fails.length + ' 失败');
if (fails.length) process.exit(1);
