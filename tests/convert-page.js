/* convert-page.js — 表达转换页面无头断言（node ABC/tests/convert-page.js） */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist', 'surface-convert.html');
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const TEST = `
<script>
window.__ERRS__ = [];
window.addEventListener('error', function (e) { window.__ERRS__.push(String(e.message)); });
window.addEventListener('load', function () {
  var out = [];
  function ok(name, cond, extra) { out.push((cond ? 'PASS ' : 'FAIL ') + name + (extra ? ' | ' + extra : '')); }
  function near(a, b, t) { return Math.abs(a - b) <= (t || 1e-9); }
  try {
    var A = window.__ABC_CONVERT__, S = A.state, CV = A.engine;
    ok('全局对象与内核就绪', !!A && !!CV && !!CV.sampleMesh);
    // 初始球面
    var cur = A.current();
    ok('初始网格 25×24=600 顶点', cur.mesh && cur.mesh.vertices.length === 600, String(cur.mesh && cur.mesh.vertices.length));
    ok('初始球面 residual < 1e-12', cur.res < 1e-12, String(cur.res));
    ok('初始球面弦高 > 0', cur.chord > 0 && cur.chord < 0.05, String(cur.chord));
    ok('初始球面往返仍是椭球面', cur.rt && cur.rt.cls.kind === 'ellipsoid');
    // 改细分数：弦高下降
    var c1 = cur.chord;
    S.nu = 8; S.nv = 8; A.redraw(); cur = A.current();
    var c2 = cur.chord;
    ok('nu=8 弦高比 nu=24 大', c2 > c1, c2.toExponential(2) + ' vs ' + c1.toExponential(2));
    // 椭球
    A.select('ellipsoid'); cur = A.current();
    ok('椭球 residual < 1e-12', cur.res < 1e-12);
    ok('椭球往返 → 椭球且半轴还原', cur.rt.cls.kind === 'ellipsoid' && cur.rt.cls.axes.slice().sort(function (a, b) { return a - b; }).every(function (x, i) { return near(x, [0.8, 1.1, 1.7][i], 1e-4); }));
    ok('椭球 OBJ 文本含 v 与 f 行', (function () { var t = A.exportObjText(); return t && t.indexOf('v ') >= 0 && t.indexOf('f ') >= 0; })());
    // 抛物面（graph 型）
    A.select('parab'); cur = A.current();
    ok('抛物面 residual < 1e-12', cur.res < 1e-12);
    ok('抛物面往返 → 椭圆抛物面', cur.rt.cls.kind === 'elliptic-paraboloid');
    // 三个误差口径都在面板里（此时来源是椭球，有参数式）
    ok('三个误差口径都在面板里', (function () { var t = document.querySelector('#info').textContent; return t.indexOf('residual') >= 0 && t.indexOf('弦高') >= 0 && t.indexOf('往返') >= 0; })());
    // 高斯：往返有损
    A.select('gauss'); cur = A.current();
    ok('高斯往返残差 > 1e-3（有损）', cur.rt.rmse > 1e-3, cur.rt.rmse.toExponential(2));
    // 无参数式族：不转换、面板给出说明
    A.select('one'); cur = A.current();
    ok('单叶双曲面无参数式 → mesh 为空', cur.mesh === null);
    ok('面板说明无闭式参数式', document.querySelector('#info').textContent.indexOf('没有闭式参数式') >= 0 || document.querySelector('#info').textContent.indexOf('无（本版不做）') >= 0);
    ok('OBJ 导出对无参数式族返回 null 字符串', A.exportObjText() === null);
    // 控件
    ok('来源按钮 7 个', document.querySelectorAll('#controls button[data-src]').length === 7);
    // 拖拽
    var y0 = S.view.yaw; A.nudge3(50, 0);
    ok('拖动画布改视角', Math.abs(S.view.yaw - y0) > 0.1, S.view.yaw.toFixed(3));
    // 面板有 MathML
    A.select('ellipsoid');
    ok('面板有 MathML 公式', document.querySelectorAll('#info .eqbox math').length >= 1);
  } catch (e) {
    out.push('FAIL exception | ' + (e && e.stack || e));
  }
  out.push('ERRORS ' + JSON.stringify(window.__ERRS__));
  var d = document.createElement('pre'); d.id = 'test-result'; d.textContent = out.join('\\n');
  document.body.appendChild(d);
});
</script>`;

const tmp = path.join(os.tmpdir(), 'abc_convert_pagecheck.html');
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
