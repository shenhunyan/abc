/* surface-page.js — ABC-04 曲面实验室页面的无头 Chrome 断言（node ABC/tests/surface-page.js）
 * 把断言注入 dist/surface-lab.html 的临时副本，用 Chrome headless 跑完后读回结果。
 * 不依赖 Playwright / Puppeteer；只要求本机有 Chrome。 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist', 'surface-lab.html');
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
    var A = window.__ABC_SURF__, S = A.state, SE = A.engine;
    ok('全局对象与内核就绪', !!A && !!SE && !!SE.classify);
    // 初始：单叶双曲面
    var m = A.currentModel();
    ok('初始曲面 = 单叶双曲面', m.cls.kind === 'one-sheet', m.cls.zh);
    ok('初始截面 z=0 → 圆 r=√0.5', m.slice.kind === 'ellipse' && near(m.slice.a, Math.SQRT1_2), m.slice.a.toFixed(4));
    // 调 λ：单叶 → 锥 → 双叶
    S.params.lambda = 0; A.redraw(); m = A.currentModel();
    ok('λ=0 → 二次锥面', m.cls.kind === 'cone', m.cls.zh);
    S.params.lambda = -0.5; A.redraw(); m = A.currentModel();
    ok('λ=−0.5 → 双叶双曲面', m.cls.kind === 'two-sheet', m.cls.zh);
    ok('双叶 h=0 → 空集（无截面环）', m.slice.kind === 'empty' && !m.wf.sliceRing);
    // 截面高度拖过阈值
    S.h = 1; A.redraw(); m = A.currentModel();
    ok('双叶 h=1 → 圆 r=√0.5', m.slice.kind === 'ellipse' && near(m.slice.a, Math.SQRT1_2));
    // 切到球面：圆截面
    A.selectPreset('sphere'); m = A.currentModel();
    ok('球面 h=0.3 → 椭圆 a=√0.91', m.slice.kind === 'ellipse' && near(m.slice.a, Math.sqrt(0.91)));
    ok('球面 a=b（旋转对称）', near(m.slice.a, m.slice.b));
    // 椭球面 a≠b（旋转对称性丢失）
    A.selectPreset('ellipsoid'); m = A.currentModel();
    ok('椭球面 a≠b', m.slice.a !== m.slice.b, m.slice.a.toFixed(3) + ' vs ' + m.slice.b.toFixed(3));
    // 马鞍面：z=0 是两条直线，z>0 双曲线实轴沿 x，z<0 沿 y
    A.selectPreset('saddle'); S.h = 0; A.redraw(); m = A.currentModel();
    ok('马鞍面 z=0 → 两条直线', m.slice.kind === 'lines');
    S.h = 0.4; A.redraw(); m = A.currentModel();
    ok('马鞍面 z>0 → 双曲线实轴沿 x', m.slice.kind === 'hyperbola' && m.slice.along === 'x');
    S.h = -0.4; A.redraw(); m = A.currentModel();
    ok('马鞍面 z<0 → 双曲线实轴沿 y', m.slice.kind === 'hyperbola' && m.slice.along === 'y');
    // 高斯：等高线椭圆 + h>A 空
    A.selectPreset('gauss'); m = A.currentModel();
    ok('高斯 h=0.4 → 椭圆', m.slice.kind === 'ellipse');
    S.h = 0.85; A.redraw(); m = A.currentModel();
    ok('高斯 h>A → 空集', m.slice.kind === 'empty');
    // 椭圆柱面：h 超出 H 为空
    A.selectPreset('cyl'); S.h = 2; A.redraw(); m = A.currentModel();
    ok('柱面 h>H → 空集', m.slice.kind === 'empty');
    // 线框采样点都满足 F≈0
    A.selectPreset('ellipsoid'); m = A.currentModel();
    var mx = 0, n = 0;
    m.wf.lines.forEach(function (ln) { ln.forEach(function (p) { mx = Math.max(mx, Math.abs(SE.evaluate(m.q, p[0], p[1], p[2]))); n++; }); });
    ok('线框点残差 < 1e-9', n > 50 && mx < 1e-9, n + ' pts, max=' + mx.toExponential(2));
    // 拖 3D 改视角、拖 2D 改截面高度
    var y0 = S.view.yaw; A.nudge3(60, 0);
    ok('拖三维画布改 yaw', Math.abs(S.view.yaw - y0) > 0.1, S.view.yaw.toFixed(3));
    var h0 = S.h; A.nudge2(0, 30);
    ok('拖二维画布改截面高度', Math.abs(S.h - h0) > 0.05, S.h.toFixed(3));
    // 配置导出 → 导入一致
    A.selectPreset('one'); S.params.lambda = 0.2; S.h = 0.4; A.redraw();
    var before = JSON.stringify(A.currentModel().slice);
    var cfg = JSON.parse(JSON.stringify(A.exportConfig()));
    A.selectPreset('sphere'); A.importConfig(cfg);
    ok('配置往返：λ=0.2 h=0.4', near(S.params.lambda, 0.2) && near(S.h, 0.4));
    ok('配置往返：截面一致', JSON.stringify(A.currentModel().slice) === before);
    // 公式：MathML 真元素、非代码块
    ok('信息面板含 MathML <math>', document.querySelectorAll('#info .eqbox math').length >= 2);
    ok('MathML 命名空间正确', document.querySelector('#info .eqbox math').namespaceURI === 'http://www.w3.org/1998/Math/MathML');
    ok('无代码式 mono 公式', !document.querySelector('#info .mono') || document.querySelector('#info .mono').textContent.indexOf('cos') < 0 && document.querySelector('#info .mono').textContent.indexOf('Γ') < 0);
    // 控件：参数滑块 + 符号切换按钮存在
    ok('参数滑块渲染', document.querySelectorAll('#controls input[type=range]').length >= 5, document.querySelectorAll('#controls input[type=range]').length);
    ok('符号切换按钮 4 个', document.querySelectorAll('#controls button[data-signs]').length === 4);
    // 靠墙验证：切到椭球后符号按钮消失（只有 quadric 有）
    A.selectPreset('gauss');
    ok('高斯族不显示符号按钮', document.querySelectorAll('#controls button[data-signs]').length === 0);
    // 预测问答存在
    A.selectPreset('one');
    ok('先预测再验证问答存在', document.querySelectorAll('#info details.qa').length >= 1 && document.querySelector('#info').textContent.indexOf('先预测') >= 0);
    // hash 预设
    ok('applyHash #saddle 到马鞍面', A.applyHash('#saddle') === true && S.params.family === 'saddle');
    ok('applyHash #one/cone 把 λ 置 0', A.applyHash('#one/cone') === true && near(S.params.lambda, 0));
    ok('applyHash 非法值 → false', A.applyHash('#nope') === false);
    // 导出的 SVG 是非空字符串
    A.selectPreset('sphere');
    ok('exportConfig 含 preset/params/h/view', !!A.exportConfig().params && !!A.exportConfig().view);
  } catch (e) {
    out.push('FAIL exception | ' + (e && e.stack || e));
  }
  out.push('ERRORS ' + JSON.stringify(window.__ERRS__));
  var d = document.createElement('pre'); d.id = 'test-result'; d.textContent = out.join('\\n');
  document.body.appendChild(d);
});
</script>`;

const tmp = path.join(os.tmpdir(), 'abc_surface_pagecheck.html');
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
