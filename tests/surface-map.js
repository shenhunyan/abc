/* surface-map.js — 曲面分类地图页面无头断言（node ABC/tests/surface-map.js） */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist', 'surface-map.html');
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const TEST = `
<script>
window.__ERRS__ = [];
window.addEventListener('error', function (e) { window.__ERRS__.push(String(e.message)); });
window.addEventListener('load', function () {
  var out = [];
  function ok(name, cond, extra) { out.push((cond ? 'PASS ' : 'FAIL ') + name + (extra ? ' | ' + extra : '')); }
  try {
    var M = window.__ABC_MAP__, C = M.catalog, S = M.state;
    ok('目录对象库就绪', !!C && C.items.length >= 18, String(C && C.items.length));
    ok('初始卡片渲染完整', document.querySelectorAll('#grid .card').length === C.items.length, String(document.querySelectorAll('#grid .card').length));
    ok('族筛选 chips 存在', document.querySelectorAll('#famChips button').length >= 5);
    ok('次数 chips 存在', document.querySelectorAll('#degChips button').length >= 4);
    ok('拓扑 chips 存在', document.querySelectorAll('#topoChips button').length >= 4);
    ok('生成方式 chips 存在', document.querySelectorAll('#consChips button').length >= 5);
    // 初始 facets 文案
    ok('facets 文案显示对象总数', document.getElementById('facets').textContent.indexOf('20') >= 0, document.getElementById('facets').textContent.slice(0, 40));
    // 点「二次曲面」→ 只剩 11（注意：chips 重绘后旧按钮引用失效，每次都要重新查）
    document.querySelector('#famChips button[data-family="quadric"]').click();
    ok('点二次曲面 → 11 张卡', document.querySelectorAll('#grid .card').length === 11, String(document.querySelectorAll('#grid .card').length));
    // 再点 → 取消
    document.querySelector('#famChips button[data-family="quadric"]').click();
    ok('再点取消 → 回到全部', document.querySelectorAll('#grid .card').length === C.items.length);
    // 闭合筛选
    document.querySelector('#topoChips button[data-closed="true"]').click();
    ok('闭合 → 只显示闭合曲面', [].every.call(document.querySelectorAll('#grid .card'), function (c) { return c.textContent.indexOf('闭合') >= 0; }));
    document.querySelector('#topoChips button[data-closed=""]').click();
    // 不可定向
    document.querySelector('#topoChips button[data-orientable="false"]').click();
    ok('不可定向 → 2 个（莫比乌斯带 + 克莱因瓶）', document.querySelectorAll('#grid .card').length === 2, String(document.querySelectorAll('#grid .card').length));
    ok('不可定向卡含莫比乌斯带', document.querySelector('#grid').textContent.indexOf('莫比乌斯带') >= 0);
    document.querySelector('#topoChips button[data-orientable=""]').click();
    // 搜索
    var q = document.getElementById('q'); q.value = '双曲'; q.dispatchEvent(new Event('input'));
    ok('搜索「双曲」→ 4 条（单叶/双叶/双曲柱/马鞍）', document.querySelectorAll('#grid .card').length === 4, String(document.querySelectorAll('#grid .card').length));
    q.value = ''; q.dispatchEvent(new Event('input'));
    // 生成方式：扫掠
    document.querySelector('#consChips button[data-construction="sweep"]').click();
    var n = document.querySelectorAll('#grid .card').length;
    ok('生成方式=扫掠 → 10 张', n === 10, String(n));
    document.querySelector('#consChips button[data-construction=""]').click();
    // 次数筛选（非代数）
    document.querySelector('#degChips button[data-degree="null"]').click();
    ok('次数=非代数 → 有卡片且不含球面', document.querySelectorAll('#grid .card').length >= 3 && document.querySelector('#grid').textContent.indexOf('球面') < 0);
    document.querySelector('#degChips button[data-degree=""]').click();
    // 卡片有「在实验室里看 →」入口
    ok('球面卡片有实验室入口链接', !!document.querySelector('#grid .card[data-id="sphere"] a.go'));
    // 卡片的 MathMap 标签
    ok('三次曲面卡有 MathMap def_030', (document.querySelector('#grid .card[data-id="cubic-surface"]') || {}).textContent.indexOf('def_030') >= 0);
  } catch (e) {
    out.push('FAIL exception | ' + (e && e.stack || e));
  }
  out.push('ERRORS ' + JSON.stringify(window.__ERRS__));
  var d = document.createElement('pre'); d.id = 'test-result'; d.textContent = out.join('\\n');
  document.body.appendChild(d);
});
</script>`;

const tmp = path.join(os.tmpdir(), 'abc_map_pagecheck.html');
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
