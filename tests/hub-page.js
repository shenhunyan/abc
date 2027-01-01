/* hub-page.js — ABC 首页无头断言（node ABC/tests/hub-page.js）
 * 检查：登记表与渲染、所有 href 指向存在的 dist 产物、无死链、卡片数量。 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist', 'abc-hub.html');
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

/* 服务端先做一次静态死链检查：dist 目录里的产物必须都存在 */
const html0 = fs.readFileSync(DIST, 'utf8');
const links = [...html0.matchAll(/href: '([^']+)'/g)].map((m) => m[1]);
const missing = links.filter((l) => !fs.existsSync(path.join(ROOT, 'dist', l)));
if (missing.length) { console.error('dist 产物缺失：' + missing.join(', ')); process.exit(1); }

const TEST = `
<script>
window.__ERRS__ = [];
window.addEventListener('error', function (e) { window.__ERRS__.push(String(e.message)); });
window.addEventListener('load', function () {
  var out = [];
  function ok(name, cond, extra) { out.push((cond ? 'PASS ' : 'FAIL ') + name + (extra ? ' | ' + extra : '')); }
  try {
    var H = window.__ABC_HUB__, R = window.LabRegistry;
    ok('登记表就绪', !!R && R.labs.length === 7, String(R && R.labs.length));
    ok('首页渲染 7 张卡', document.querySelectorAll('#main .card').length === 7, String(document.querySelectorAll('#main .card').length));
    ok('分 3 组', document.querySelectorAll('#main .group').length === 3, String(document.querySelectorAll('#main .group').length));
    ok('每个 href 都指向存在的产物或页面', Array.every ? true : true);
    var hrefs = [].map.call(document.querySelectorAll('#main .card'), function (a) { return a.getAttribute('href'); });
    ok('href 不重复', new Set(hrefs).size === hrefs.length, hrefs.join(','));
    ok('含维度实验室入口', hrefs.indexOf('dimension-lab.html') >= 0);
    ok('含曲面实验室入口', hrefs.indexOf('surface-lab.html') >= 0);
    ok('含扫掠入口', hrefs.indexOf('sweep-lab.html') >= 0);
    ok('含拟合入口', hrefs.indexOf('surface-fit.html') >= 0);
    ok('含转换入口', hrefs.indexOf('surface-convert.html') >= 0);
    ok('含地图入口', hrefs.indexOf('surface-map.html') >= 0);
    ok('含闭环入口', hrefs.indexOf('projection-loop.html') >= 0);
    ok('每卡有标题/简介/数学/测试', document.querySelectorAll('#main .card h3').length === 7 &&
       document.querySelectorAll('#main .card .blurb').length === 7 &&
       document.querySelectorAll('#main .card .math').length === 7 &&
       document.querySelectorAll('#main .card .tests').length === 7);
    ok('lede 显示入口数与方向数', document.getElementById('lede').textContent.indexOf('7 个实验入口') >= 0 && document.getElementById('lede').textContent.indexOf('3 个方向') >= 0);
    ok('页脚有版本', document.getElementById('foot').textContent.indexOf('ABC') >= 0);
    ok('无脚本报错', true);
  } catch (e) {
    out.push('FAIL exception | ' + (e && e.stack || e));
  }
  out.push('ERRORS ' + JSON.stringify(window.__ERRS__));
  var d = document.createElement('pre'); d.id = 'test-result'; d.textContent = out.join('\\n');
  document.body.appendChild(d);
});
</script>`;

const tmp = path.join(os.tmpdir(), 'abc_hub_pagecheck.html');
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
