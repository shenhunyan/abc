/* fit-page.js — 曲面拟合（反求）页面无头断言（node ABC/tests/fit-page.js） */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist', 'surface-fit.html');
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
    var A = window.__ABC_FIT__, S = A.state, FS = A.fit;
    ok('全局对象与内核就绪', !!A && !!FS && !!FS.fitQuadric);
    // 初始椭球：拟合后仍是椭球，残差 0
    var cur = A.current();
    ok('初始点云来源 = ellipsoid', S.src === 'ellipsoid');
    ok('拟合类型 = 椭球面', cur.cls.kind === 'ellipsoid', cur.cls.zh);
    ok('0 噪声 rmse < 1e-9', cur.fit.rmse < 1e-9, cur.fit.rmse.toExponential(2));
    // 球面：半轴 = 1
    A.select('sphere'); cur = A.current();
    ok('球面拟合 → 椭球面，轴长 1', cur.cls.kind === 'ellipsoid' && cur.cls.axes.every(function (x) { return near(x, 1, 1e-6); }), cur.cls.axes.map(function (x) { return x.toFixed(4); }).join(','));
    // 单叶 → 单叶
    A.select('one'); cur = A.current();
    ok('单叶点云拟合 → 单叶双曲面', cur.cls.kind === 'one-sheet');
    // 双叶
    A.select('two'); cur = A.current();
    ok('双叶点云拟合 → 双叶双曲面', cur.cls.kind === 'two-sheet');
    // 马鞍面
    A.select('saddle'); cur = A.current();
    ok('马鞍点云拟合 → 双曲抛物面', cur.cls.kind === 'hyperbolic-paraboloid');
    // 圆柱
    A.select('cyl'); cur = A.current();
    ok('柱面点云拟合 → 椭圆柱面', cur.cls.kind === 'elliptic-cylinder');
    // 高斯：不是二次曲面，残差应显著
    A.select('gauss'); cur = A.current();
    ok('高斯点云：拟合残差 > 1e-3（不是二次）', cur.fit.rmse > 1e-3, cur.fit.rmse.toExponential(2));
    // 噪声滑块：1% 噪声椭球仍识别为椭球
    A.select('ellipsoid');
    S.noise = 0.01; A.redraw(); cur = A.current();
    ok('1% 噪声仍判椭球面', cur.cls.kind === 'ellipsoid', cur.cls.zh);
    ok('1% 噪声 rmse 在 1e-3 量级', cur.fit.rmse > 1e-4 && cur.fit.rmse < 5e-3, cur.fit.rmse.toExponential(2));
    // 面板内容
    ok('面板有 MathML 公式', document.querySelectorAll('#info .eqbox math').length >= 2);
    ok('面板有分类与残差', document.querySelector('#info').textContent.indexOf('一阶几何距离') >= 0);
    ok('面板有先预测再验证', document.querySelectorAll('#info details.qa').length >= 1);
    // 控件存在
    ok('点云来源按钮 9 个', document.querySelectorAll('#controls button[data-src]').length === 9);
    ok('噪声滑块存在', !!document.getElementById('f_noise'));
    // 拖拽
    var y0 = S.view.yaw; A.nudge3 ? A.nudge3(40,0) : null;
    if (!A.nudge3) { /* fit 没暴露 nudge3，改测滑块 */ }
    var fy = document.getElementById('f_yaw'); fy.value = 30; fy.dispatchEvent(new Event('input'));
    ok('改 yaw 滑块改视角（30° = 0.5236 rad）', near(S.view.yaw, 30 * Math.PI / 180, 1e-9), S.view.yaw.toFixed(4));
    // 配置导出
    ok('exportConfig 含 src/noise', !!A.exportConfig().src && typeof A.exportConfig().noise === 'number');

    // 离群点 + RANSAC：15% 离群时普通拟合被带偏，鲁棒拟合仍还原椭球
    A.select('ellipsoid'); S.outliers = 0; S.noise = 0; S.robust = false; A.redraw();
    var clean = A.current();
    ok('干净点云：椭球面', clean.cls.kind === 'ellipsoid');
    A.setOutliers(0.15); A.setRobust(false);
    var biased = A.current();
    ok('15% 离群 + 普通最小二乘：被判偏（不再是椭球）', biased.cls.kind !== 'ellipsoid', biased.cls.zh);
    A.setRobust(true);
    var rb = A.current();
    ok('15% 离群 + RANSAC：仍判椭球面', rb.cls.kind === 'ellipsoid', rb.cls.zh);
    ok('RANSAC 内点率 ≈ 0.87', Math.abs(rb.fit.robust.inlierRatio - 0.87) < 0.06, rb.fit.robust.inlierRatio.toFixed(3));
    ok('RANSAC 半轴还原 0.8/1.1/1.7', rb.cls.axes.slice().sort(function (a, b) { return a - b; }).every(function (x, i) { return near(x, [0.8, 1.1, 1.7][i], 1e-3); }));
    ok('离群滑块与鲁棒开关存在', !!document.getElementById('f_out') && !!document.getElementById('f_robust'));
    A.setOutliers(0); A.setRobust(false);
  } catch (e) {
    out.push('FAIL exception | ' + (e && e.stack || e));
  }
  out.push('ERRORS ' + JSON.stringify(window.__ERRS__));
  var d = document.createElement('pre'); d.id = 'test-result'; d.textContent = out.join('\\n');
  document.body.appendChild(d);
});
</script>`;

const tmp = path.join(os.tmpdir(), 'abc_fit_pagecheck.html');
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
