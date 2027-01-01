/* sweep-page.js — ABC-04 形态生成器页面无头断言（node ABC/tests/sweep-page.js） */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist', 'sweep-lab.html');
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
    var A = window.__ABC_SWEEP__, S = A.state, SW = A.engine;
    ok('全局对象与内核就绪', !!A && !!SW && !!SW.sample);
    // 初始：圆柱
    var cur = A.current();
    ok('初始预设 = 圆柱（直线 × 圆）', S.sel === 'cylinder' && cur.sm.grid.length === 56 && cur.sm.grid[0].length === 56);
    ok('圆柱保形不变量为 0', SW.shapeInvariant(cur.cfg, cur.sm) < 1e-9);
    ok('圆柱不折叠', SW.foldCheck(cur.cfg, cur.sm).folded === false);
    // 切到圆环
    A.applyPreset('torus'); cur = A.current();
    ok('圆环不折叠（临界 s·κ=1）', cur.cfg.path === 'arc' && SW.foldCheck(cur.cfg, cur.sm).folded === false, SW.foldCheck(cur.cfg, cur.sm).value.toFixed(3));
    // folded 预设判折叠
    A.applyPreset('folded'); cur = A.current();
    ok('folded 预设判为折叠', SW.foldCheck(cur.cfg, cur.sm).folded === true);
    // 扭转 180°：保形不变量仍为 0
    A.applyPreset('cylinder'); S.twist = Math.PI; A.redraw(); cur = A.current();
    ok('扭转 180° 后保形不变量仍 < 1e-9', SW.shapeInvariant(cur.cfg, cur.sm) < 1e-9);
    // 表达式模式：自定义截面与路径
    S.useExpr = true;
    S.expr = { px: 'cos(2*pi*v)', py: 'sin(2*pi*v)', pz: '0.3*v', cx: 'cos(2*pi*u)', cy: 'sin(2*pi*u)' };
    A.redraw(); cur = A.current();
    ok('表达式模式可采样', !!cur.sm && cur.sm.grid.length === 56);
    ok('表达式保形不变量 < 1e-9', SW.shapeInvariant(cur.cfg, cur.sm) < 1e-9);
    // 非法表达式：不崩，状态显示错误
    S.expr.px = 'nope(v)'; A.redraw();
    ok('非法表达式不崩、报告错误', (document.getElementById('status').textContent || '').indexOf('表达式错误') >= 0 || !!S.sampleError);
    S.expr.px = 'cos(2*pi*v)';
    // 拖拽改视角
    A.applyPreset('helix-tube');
    var y0 = S.view.yaw; A.nudge3(60, 0);
    ok('拖动画布改 yaw', Math.abs(S.view.yaw - y0) > 0.1, S.view.yaw.toFixed(3));
    // 面板内容
    A.applyPreset('torus');
    ok('信息面板有 MathML 公式', document.querySelectorAll('#info .eqbox math').length >= 2);
    ok('信息面板有折叠判据', document.querySelector('#info').textContent.indexOf('折叠判据') >= 0);
    ok('信息面板有保形不变量', document.querySelector('#info').textContent.indexOf('保形') >= 0);
    // 控件存在
    ok('预设按钮 11 个', document.querySelectorAll('#controls button[data-preset]').length === 11, String(document.querySelectorAll('#controls button[data-preset]').length));
    // 标架切换：切到 Frenet 后 state.frameMode 变了，换回 RMF
    var fbtn = document.querySelector('#controls button[data-frame="frenet"]');
    ok('标架按钮 3 个', document.querySelectorAll('#controls button[data-frame]').length === 3);
    fbtn.click();
    ok('切 Frenet 后 frameMode=frenet', S.frameMode === 'frenet');
    document.querySelector('#controls button[data-frame="rmf"]').click();
    ok('切回 RMF', S.frameMode === 'rmf');
    // 曲线实验室路径/截面已出现在按钮里
    ok('路径按钮含曲线实验室路径（悬链/摆线/螺线）', document.querySelector('#controls button[data-path="catenary"]') && document.querySelector('#controls button[data-path="archspiral"]'));
    ok('截面按钮含曲线实验室截面（玫瑰/心形/双纽）', !!document.querySelector('#controls button[data-section="rose4"]') && !!document.querySelector('#controls button[data-section="cardioid"]'));
    ok('表达式输入框 5 个', document.querySelectorAll('#controls input[id^="ex_"]').length === 5);
    ok('先预测再验证问答存在', document.querySelectorAll('#info details.qa').length >= 1);
  } catch (e) {
    out.push('FAIL exception | ' + (e && e.stack || e));
  }
  out.push('ERRORS ' + JSON.stringify(window.__ERRS__));
  var d = document.createElement('pre'); d.id = 'test-result'; d.textContent = out.join('\\n');
  document.body.appendChild(d);
});
</script>`;

const tmp = path.join(os.tmpdir(), 'abc_sweep_pagecheck.html');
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
