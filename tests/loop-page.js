/* loop-page.js — 「投影与信息损失」闭环页面的无头 Chrome 断言（node ABC/tests/loop-page.js）
 * 注入 dist/projection-loop.html 的临时副本，读回结果。不依赖 Playwright；只要求本机 Chrome。 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist', 'projection-loop.html');
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const TEST = `
<script>
window.__ERRS__ = [];
window.addEventListener('error', function (e) { window.__ERRS__.push(String(e.message)); });
window.addEventListener('load', function () {
  var out = [];
  function ok(name, cond, extra) { out.push((cond ? 'PASS ' : 'FAIL ') + name + (extra ? ' | ' + extra : '')); }
  try {
    var L = window.__LOOP__, D = window.__LOOP_DATA__;
    // 初始状态：路径视图有 3 个路径按钮、当前路径 P1 有 6 个阶段
    ok('数据：16 节点 / 25 题 / 3 路径 / 9 实验', D.loop.nodes.length === 16 && D.loop.tasks.length === 25 && D.loop.paths.length === 3 && D.loop.experiments.length === 9,
       D.loop.nodes.length + '/' + D.loop.tasks.length + '/' + D.loop.paths.length + '/' + D.loop.experiments.length);
    ok('数据：引用 15 条 MathMap 定义（+1 个缺口节点自拟）', Object.keys(D.defs).length === 15, Object.keys(D.defs).length);
    ok('路径按钮渲染 3 个', document.querySelectorAll('#pane-path .pathbtn').length === 3);
    ok('P1 渲染 6 个阶段', document.querySelectorAll('#pane-path .stage').length === 6, document.querySelectorAll('#pane-path .stage').length);
    ok('阶段里有实验链接（带 hash 直达）', document.querySelectorAll('#pane-path a.exp').length >= 5, document.querySelectorAll('#pane-path a.exp').length);
    // 切到 P3
    L.state.path = 'P3'; L.render();
    ok('P3 渲染 5 个阶段', document.querySelectorAll('#pane-path .stage').length === 5);
    L.state.path = 'P1'; L.render();
    // 节点视图
    L.setTab('nodes');
    ok('节点视图：16 行表格', document.querySelectorAll('#pane-nodes tbody tr').length === 16);
    ok('节点视图：16 个定义折叠块', document.querySelectorAll('#pane-nodes details.nd').length === 16);
    ok('节点视图含「投影（正交投影）」缺口标记', document.querySelector('#pane-nodes').textContent.indexOf('认知缺口') >= 0);
    ok('节点视图含 MathMap 链接 def_215', !!document.querySelector('#pane-nodes a[href*="#d/def_215"]'));
    // 实验视图
    L.setTab('exps');
    ok('实验视图：9 张实验卡', document.querySelectorAll('#pane-exps .expcard').length === 9);
    ok('实验链接指向 dimension-lab.html#H', !!document.querySelector('#pane-exps a[href*="dimension-lab.html#H"]'));
    // 验证视图
    L.setTab('tasks');
    ok('验证视图：25 个题块', document.querySelectorAll('#pane-tasks .task').length === 25, document.querySelectorAll('#pane-tasks .task').length);
    // 答对 Q03（数值 0.5）
    var r1 = L.answer('Q03', '0.5');
    ok('Q03 答 0.5 通过', r1.pass === true, JSON.stringify(r1));
    ok('Q03 状态变为 pass 样式', document.querySelector('[data-task="Q03"]').className.indexOf('pass') >= 0);
    // 答错 Q03
    var r2 = L.answer('Q03', '0.6');
    ok('Q03 答 0.6 不通过', r2.pass === false, JSON.stringify(r2));
    // 过程写法也算对：「cos 60° = 0.5」
    var r2b = L.answer('Q03', 'cos 60° = 0.5');
    ok('Q03 过程写法（含 0.5）通过', r2b.pass === true, JSON.stringify(r2b));
    // 关键词题 Q04
    var r3 = L.answer('Q04', '压成一条线段，面积 0');
    ok('Q04 「线段」通过', r3.pass === true, JSON.stringify(r3));
    // 关键词 all 组：Q08 要「相关」+ 组合依据
    var r4 = L.answer('Q08', '线性相关，因为 (1,1,0) 是前两个相加');
    ok('Q08 相关+理由通过', r4.pass === true, JSON.stringify(r4));
    var r4b = L.answer('Q08', '线性相关');
    ok('Q08 只说「相关」不通过（缺理由）', r4b.pass === false, JSON.stringify(r4b));
    // 开放题 Q24：空答不过；自报完成过
    var r5 = L.answer('Q24', '');
    ok('Q24 空答不过', r5.pass === false);
    var r5b = L.answer('Q24', 'done');
    ok('Q24 自报完成通过（manual）', r5b.pass === true, JSON.stringify(r5b));
    // 掌握等级计算：Q03 通过（L3）+ Q04 通过（L2）→ N03 应为 L3
    var m = L.mastery();
    ok('N03 掌握到 L3', m.N03.level === 'L3' && m.N03.passed === 2, m.N03.level + '/' + m.N03.passed);
    ok('N01 仍为 L0（未答）', m.N01.level === 'L0');
    // 答对 Q17（L5）后 N01 → L5
    var r6 = L.answer('Q17', '不唯一，z 方向被投影丢掉了，对应核方向上的自由度');
    ok('Q17 通过（L5）', r6.pass === true, JSON.stringify(r6));
    ok('N01 掌握到 L5', L.mastery().N01.level === 'L5', L.mastery().N01.level);
    // 过滤
    L.state.filter = 'pass'; L.render();
    ok('过滤已通过后只剩 4 个题块', document.querySelectorAll('#pane-tasks .task').length === 4, document.querySelectorAll('#pane-tasks .task').length);
    L.state.filter = 'all'; L.render();
    // 我的证据：导出/导入往返
    L.setTab('me');
    ok('证据视图：七级条存在', document.querySelectorAll('#pane-me .mastery7 div').length === 7);
    var ev = L.exportEvidence();
    ok('证据 JSON 有 5 条记录（Q03/Q04/Q08/Q17/Q24）', Object.keys(ev.results).length === 5, Object.keys(ev.results).length);
    ok('证据 JSON 带 loop id', ev.loop === 'loop.projection-loss');
    L.reset();
    ok('清空后通过数 0', L.passedCount() === 0);
    L.importEvidence(ev);
    ok('导入后恢复（5 条记录，其中 4 条通过：Q08 末次为误答）', Object.keys(L.state.results).length === 5 && L.passedCount() === 4 && L.state.results.Q03.pass === true, 'records=' + Object.keys(L.state.results).length + ' passed=' + L.passedCount());
    // localStorage 持久化
    ok('本机存储已写入', localStorage.getItem('abc-loop-projection-loss-v1') !== null);
    // 公式排版：$...$ 段渲染为原生 MathML（不是代码）
    L.setTab('tasks');
    var mathEls = document.querySelectorAll('#pane-tasks math');
    ok('验证题里 $...$ 渲染成 MathML <math>', mathEls.length >= 20, mathEls.length + ' 个');
    var m0 = document.querySelector('#pane-tasks .q math');
    ok('MathML 元素有非零宽度（真实排版）', !!m0 && m0.getBoundingClientRect().width > 8, m0 ? m0.getBoundingClientRect().width.toFixed(1) + 'px' : 'none');
    ok('数学文本里没有残留 $ 定界符', document.querySelector('#pane-tasks .q').textContent.indexOf('$') < 0);
    L.setTab('nodes');
    ok('节点视图里 LaTeX 也渲染成 MathML', document.querySelectorAll('#pane-nodes math').length >= 5, document.querySelectorAll('#pane-nodes math').length + ' 个');

    // 学习页（五段式）—— 样板 N10
    ok('内容数据已注入（N10 有 content）', !!D && !!window.__LOOP_CONTENT__ && !!window.__LOOP_CONTENT__.N10, window.__LOOP_CONTENT__ ? Object.keys(window.__LOOP_CONTENT__).join(',') : 'none');
    L.openNode('N10');
    ok('学习页渲染出 N10 标题', document.querySelector('#pane-nodes .studytitle').textContent.indexOf('线性映射') >= 0);
    ok('六段都在（直觉/讲解/例子/动手/小练/检验）', ['intuition','explain','example','hands','practice','check'].every(function (k) { return !!document.querySelector('[data-sec="' + k + '"]'); }));
    ok('讲解有 5 段', document.querySelectorAll('[data-sec="explain"] .para').length === 5);
    ok('例题有分步', document.querySelectorAll('[data-sec="example"] .steps li').length >= 4);
    ok('反例段存在', !!document.querySelector('.cex'));
    ok('动手有 3 个实验预设链接', document.querySelectorAll('[data-sec="hands"] .hand a').length === 3);
    ok('实验链接带预设（#A/A_90）', document.querySelector('[data-sec="hands"] .hand a').getAttribute('href').indexOf('dimension-lab.html#A/A_90') >= 0, document.querySelector('[data-sec="hands"] .hand a').getAttribute('href'));
    ok('小练 3 题', document.querySelectorAll('[data-sec="practice"] .practice').length === 3);
    ok('学习页里 $...$ 已渲染成 MathML', document.querySelectorAll('#pane-nodes math').length >= 20, document.querySelectorAll('#pane-nodes math').length + ' 个');
    ok('学习页没有残留 $ 定界符', document.querySelector('#pane-nodes .studytitle').parentNode.textContent.indexOf('$') < 0);
    // 小练判分
    var pr1 = L.practice('D10-1', '是');
    ok('小练 D10-1 答「是」通过', pr1 && pr1.pass === true, JSON.stringify(pr1));
    var pr2 = L.practice('D10-2', 'z 轴');
    ok('小练 D10-2 答「z 轴」通过', pr2 && pr2.pass === true, JSON.stringify(pr2));
    var pr3 = L.practice('D10-3', '是');
    ok('小练 D10-3 答「是」不通过（是平移，不是线性）', pr3 && pr3.pass === false, JSON.stringify(pr3));
    var pr3b = L.practice('D10-3', '不是');
    ok('小练 D10-3 答「不是」通过', pr3b && pr3b.pass === true);
    // 未写内容的节点：显示「讲解待补」而不是空白
    L.openNode('N01');
    ok('未写内容的节点（N01）显示「讲解待补」', document.querySelector('#pane-nodes .panel').textContent.indexOf('讲解还没写') >= 0);
    L.state.nodeView = null; L.setTab('nodes'); L.render();
    ok('节点表里有「有讲解 / 讲解待补」标记', document.querySelector('#pane-nodes').textContent.indexOf('有讲解') >= 0 && document.querySelector('#pane-nodes').textContent.indexOf('讲解待补') >= 0);

    // 链接前缀：单文件版位于 ABC/dist/，维度实验室应是同目录 dimension-lab.html
    ok('单文件版实验链接前缀正确', L.labLink('A') === 'dimension-lab.html#A', L.labLink('A'));
    ok('MathMap 链接指向线上 Pages 且带 ?d= 兜底', L.mapLink('def_215') === 'https://shenhunyan.github.io/math-map/math-map.html?d=def_215#d/def_215', L.mapLink('def_215'));
    // 头部的「打开数学地图」也必须是同目录（预览只挂 ABC/dist/）
    var lnkMap = document.getElementById('lnkMap');
    ok('头部「打开数学地图」指向线上 Pages', lnkMap && lnkMap.getAttribute('href').indexOf('shenhunyan.github.io/math-map') >= 0, lnkMap && lnkMap.getAttribute('href'));
    ok('头部「打开维度实验室」指向同目录 dimension-lab.html', document.getElementById('lnkLab').getAttribute('href') === 'dimension-lab.html');
  } catch (e) {
    out.push('FAIL exception | ' + (e && e.stack || e));
  }
  out.push('ERRORS ' + JSON.stringify(window.__ERRS__));
  var d = document.createElement('pre'); d.id = 'test-result'; d.textContent = out.join('\\n');
  document.body.appendChild(d);
});
</script>`;

const tmp = path.join(os.tmpdir(), 'abc_projection_loop_pagecheck.html');
fs.writeFileSync(tmp, fs.readFileSync(DIST, 'utf8').replace('</body>', function () { return TEST + '</body>'; }), 'utf8');
const url = 'file:///' + tmp.replace(/\\/g, '/');
const r = spawnSync(CHROME, ['--headless=new', '--disable-gpu', '--virtual-time-budget=8000', '--dump-dom', url], { encoding: 'utf8', timeout: 90000 });
const dom = r.stdout || '';
const m = dom.match(/<pre id="test-result">([\s\S]*?)<\/pre>/);
if (!m) { console.error('未拿到测试结果。Chrome stderr:\n' + (r.stderr || '').slice(-800)); process.exit(1); }
const txt = m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
console.log(txt);
const lines = txt.split('\n');
const fails = lines.filter((l) => l.startsWith('FAIL') || (l.startsWith('ERRORS') && l !== 'ERRORS []'));
console.log('\n闭环页面检查：' + lines.filter((l) => l.startsWith('PASS')).length + ' 通过，' + fails.length + ' 失败');
if (fails.length) process.exit(1);
