/* app.js — 「投影与信息损失」闭环页面（无第三方库；所有函数在调用前定义）
 * 依赖：LoopGrade（core/loop-grade.js）、window.__LOOP_DATA__（由 build_loop.py 生成）
 *
 * 闭环 = 找路径 → 看节点（MathMap 定义 + 做实验）→ 做验证题 → 得到掌握等级与缺口。
 * 证据（每题作答/是否通过）只存在本机 localStorage，可导出/导入 JSON。
 */
(function () {
  'use strict';
  var LG = window.LoopGrade;
  var MF = window.MathFmt;
  var DATA = window.__LOOP_DATA__ || { loop: null, defs: {} };
  var LOOP = DATA.loop, DEFS = DATA.defs || {};
  var CONTENT = window.__LOOP_CONTENT__ || {};   // nodeId -> 五段式内容（content/N*.json）
  var STORE_KEY = 'abc-loop-projection-loss-v1';
  var LINKS = {
    // 维度实验室（带 hash 直达实验）与数学地图；单文件构建时由 build_loop.py 改写相对路径
    lab: '../../dist/dimension-lab.html',
    map: 'https://shenhunyan.github.io/math-map/math-map.html'   /* math-map 线上 Pages；归 math-map 自己发布，ABC 不复制它的单文件 */
  };
  var EXP_ZH = {};
  (LOOP.experiments || []).forEach(function (e) { EXP_ZH[e.id] = e.label; });
  var NODE_BY_ID = {};
  LOOP.nodes.forEach(function (n) { NODE_BY_ID[n.id] = n; });
  var TASK_BY_ID = {};
  LOOP.tasks.forEach(function (t) { TASK_BY_ID[t.id] = t; });
  var EDGE_ZH = {};
  (LOOP.edgeTypes || []).forEach(function (e) { EDGE_ZH[e.id] = e.zh; });

  var S = {
    tab: 'path',
    path: 'P1',
    results: {},      // taskId -> {answer, pass, mode, matched, ts}
    openAnswers: {},  // taskId -> bool
    filter: 'all',    // tasks 视图过滤：all / todo / pass / fail
    nodeOpen: null,
    nodeView: null,   // 正在学习页里看的节点 id（null = 看节点总表）
    practice: {}      // 小练作答： pid -> {answer, pass, detail}
  };

  /* ---------- 小工具 ---------- */
  function el(id) { return document.getElementById(id); }
  /* 文本 → HTML：$...$ 里的 LaTeX 排成课本风格的行内公式（MathML），其余部分照常转义 */
  function mtext(s) {
    var t = String(s === undefined || s === null ? '' : s);
    if (t.indexOf('$') < 0) return esc(t);
    var parts = t.split('$'), out = '';
    for (var i = 0; i < parts.length; i++) {
      if (i % 2 === 0) out += esc(parts[i]);
      else if (parts[i].trim()) out += '<span class="iminl">' + MF.toMathML(parts[i], false) + '</span>';
      else out += '$';
    }
    return out;
  }
  function esc(s) {
    return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) { var d = JSON.parse(raw); if (d && typeof d === 'object') { S.results = d.results || {}; if (d.path) S.path = d.path; if (d.practice) S.practice = d.practice; } }
    } catch (e) { /* 无 localStorage 或 JSON 坏 → 从空开始 */ }
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ results: S.results, path: S.path, practice: S.practice, v: 2 })); } catch (e) {}
  }
  function labLink(expId, preset) { return LINKS.lab + '#' + expId + (preset ? '/' + encodeURIComponent(preset) : ''); }
  /* 同时带 ?d= 与 #d/：预览面板里 hash 偶尔丢，MathMap 的引导脚本认 ?d= 兜底 */
  function mapLink(mathmapId) { return LINKS.map + '?d=' + encodeURIComponent(mathmapId) + '#d/' + encodeURIComponent(mathmapId); }
  function pct(a, b) { return b ? Math.round(100 * a / b) : 0; }

  function mastery() { return LG.computeMastery(LOOP, S.results); }
  function passedCount() { var c = 0; LOOP.tasks.forEach(function (t) { if (S.results[t.id] && S.results[t.id].pass) c++; }); return c; }
  function passedTasks() { var o = {}; LOOP.tasks.forEach(function (t) { o[t.id] = !!(S.results[t.id] && S.results[t.id].pass); }); return o; }

  /* 一个节点在「当前路径」里是否完成：它挂的所有题都通过 */
  function nodeDone(nodeId) {
    var n = NODE_BY_ID[nodeId];
    if (!n || !(n.tasks || []).length) return false;
    for (var i = 0; i < n.tasks.length; i++) {
      var r = S.results[n.tasks[i]];
      if (!r || !r.pass) return false;
    }
    return true;
  }

  /* ---------- 渲染：学习路径 ---------- */
  function renderPath() {
    var path = LOOP.paths.filter(function (p) { return p.id === S.path; })[0] || LOOP.paths[0];
    var html = '';
    html += '<div class="panel">';
    html += '<h2>选一条路走（三条路通往同一个地方，不是谁比谁正统）</h2>';
    html += '<div class="pathbtns">';
    LOOP.paths.forEach(function (p) {
      var all = {}, total = 0, done = 0;
      p.stages.forEach(function (st) { st.tasks.forEach(function (tid) { if (!all[tid]) { all[tid] = 1; total++; if (S.results[tid] && S.results[tid].pass) done++; } }); });
      html += '<button type="button" class="pathbtn' + (p.id === path.id ? ' on' : '') + '" data-path="' + esc(p.id) + '">' +
        '<b>' + esc(p.name) + ' <span class="tag">' + done + '/' + total + ' 题</span></b>' +
        '<span>' + esc(p.who) + '</span>' +
        '<span>' + esc(p.timeHint) + '</span></button>';
    });
    html += '</div>';
    html += '<p class="muted">这条路的终点：' + esc(path.goal) + '。做完一格，该格变绿；每格都能点进节点看定义、点进实验亲手拖。</p>';
    html += '</div>';

    html += '<div class="grid2">';
    html += '<div>' + path.stages.map(function (st, si) {
      var allDone = st.tasks.length > 0 && st.tasks.every(function (tid) { return S.results[tid] && S.results[tid].pass; });
      var doneN = st.tasks.filter(function (tid) { return S.results[tid] && S.results[tid].pass; }).length;
      var h = '<div class="stage' + (allDone ? ' done' : '') + '">';
      h += '<h4>' + esc(st.title) + ' <span class="tag ' + (allDone ? 'ok' : '') + '">' + doneN + '/' + st.tasks.length + '</span></h4>';
      if (st.nodes.length) {
        h += '<div>节点：' + st.nodes.map(function (nid) {
          var n = NODE_BY_ID[nid];
          return '<a class="tag b" href="#nodes/' + esc(nid) + '" data-goto-node="' + esc(nid) + '" style="text-decoration:none">' + esc(n.name) + '</a>';
        }).join('') + '</div>';
      }
      if (st.experiments.length) {
        h += '<div class="links">';
        st.experiments.forEach(function (eid) {
          h += '<a class="exp" href="' + esc(labLink(eid)) + '" target="_blank" rel="noopener">做实验 ' + esc(eid) + ' · ' + esc(EXP_ZH[eid] || '') + ' ↗</a>';
        });
        h += '</div>';
      }
      if (st.tasks.length) {
        h += '<div class="links">';
        st.tasks.forEach(function (tid) {
          var r = S.results[tid], t = TASK_BY_ID[tid];
          h += '<a href="#tasks/' + esc(tid) + '" data-goto-task="' + esc(tid) + '" style="' + (r && r.pass ? 'border-color:#bcd8c5;color:#2c6e49;background:#eef7f1' : '') + '">' +
            esc(tid) + ' · ' + esc(t.level) + (r && r.pass ? ' ✓' : '') + '</a>';
        });
        h += '</div>';
      }
      h += '</div>';
      return h;
    }).join('') + '</div>';

    html += '<div class="panel"><h3>这条路怎么用</h3>' +
      '<p class="muted">按顺序做：先点实验链接（新标签页打开维度实验室的对应实验，拖一拖），再回到 <b>验证</b> 做那一格的题；卡住再看 <b>知识节点</b> 里的 MathMap 定义。' +
      '判分只存在你本机（localStorage），不联网。</p>' +
      '<div class="statline"><span>已通过 <b>' + passedCount() + '</b> / ' + LOOP.tasks.length + ' 题</span>' +
      '<span>完成路径 <b>' + path.stages.filter(function (st) { return st.tasks.every(function (tid) { return S.results[tid] && S.results[tid].pass; }); }).length + '</b> / ' + path.stages.length + ' 格</span></div>' +
      '<div class="progressbar"><i style="width:' + pct(passedCount(), LOOP.tasks.length) + '%"></i></div></div>';
    html += '</div>';
    el('pane-path').innerHTML = html;
  }

  /* ---------- 渲染：节点学习页（五段式：直觉 / 讲解 / 例子 / 动手 / 小练 → 检验） ---------- */
  function practiceResult(p) {
    return S.practice[p.id] || null;
  }
  function studyHtml(nodeId) {
    var n = NODE_BY_ID[nodeId];
    if (!n) return '';
    var c = CONTENT[nodeId];
    var def = n.mathmap ? DEFS[n.mathmap] : null;
    var h = '';
    h += '<div class="studybar"><button type="button" class="btn small" id="btnStudyBack">← 回到节点表</button>' +
      '<span class="muted" style="margin-left:8px">' + esc(n.id) + (n.gap ? ' · 认知缺口（MathMap 暂无此词条）' : '') + '</span></div>';
    h += '<h2 class="studytitle">' + esc(n.name) + '</h2>';

    if (!c) {
      h += '<div class="panel"><p class="muted">这个节点的讲解还没写。' +
        '（先用实验 + 定义顶一下：往下有 MathMap 的定义与题目）</p></div>';
    }

    if (c) {
      if (c.status && c.status !== 'reviewed') {
        h += '<div class="draftnote">草稿 · 待审 · 样板节点（' + esc(c.statusNote || '') + '）</div>';
      }
      var order = c.sectionOrder || ['intuition', 'explain', 'example', 'hands', 'practice', 'check'];

      if (order.indexOf('intuition') >= 0 && c.intuition) {
        h += '<section class="sec" data-sec="intuition"><h3>① 先看懂它在说什么</h3><p class="lead">' + mtext(c.intuition) + '</p></section>';
      }
      if (order.indexOf('explain') >= 0 && c.explain && c.explain.length) {
        h += '<section class="sec" data-sec="explain"><h3>② 讲解</h3>';
        c.explain.forEach(function (e, i) {
          h += '<div class="para"><h4>' + esc(e.h) + '</h4><p>' + mtext(e.p) + '</p></div>';
        });
        h += '</section>';
      }
      if (order.indexOf('example') >= 0 && c.example) {
        var ex = c.example;
        h += '<section class="sec" data-sec="example"><h3>③ 例子</h3>';
        h += '<div class="exbox"><div class="exq"><b>' + mtext(ex.title || '例题') + '</b><br>' + mtext(ex.q || '') + '</div>';
        if (ex.steps && ex.steps.length) {
          h += '<ol class="steps">';
          ex.steps.forEach(function (st) { h += '<li>' + mtext(st) + '</li>'; });
          h += '</ol>';
        }
        if (ex.answer) h += '<p class="exans"><b>答：</b>' + mtext(ex.answer) + '</p>';
        h += '</div>';
      }
      if (order.indexOf('counterexample') >= 0 && c.counterexample) { /* 可选段 */ }
      if (c.counterexample) {
        h += '<div class="cex"><b>' + mtext(c.counterexample.title || '反例') + '</b><p>' + mtext(c.counterexample.p) + '</p></div>';
      }
      if (order.indexOf('hands') >= 0 && c.hands && c.hands.length) {
        h += '<section class="sec" data-sec="hands"><h3>④ 动手</h3>';
        c.hands.forEach(function (hd) {
          h += '<div class="hand"><b>' + mtext(hd.title) + '</b>' +
            '<span class="muted"> · 实验 ' + esc(hd.exp) + (hd.preset ? ' · 预设 ' + esc(hd.preset) : '') + '</span>' +
            '<p>' + mtext(hd.see) + '</p>' +
            '<a class="btn small" href="' + esc(labLink(hd.exp, hd.preset)) + '" target="_blank" rel="noopener">打开实验 ' + esc(hd.exp) + ' ↗</a></div>';
        });
        h += '</section>';
      }
      if (order.indexOf('practice') >= 0 && c.practice && c.practice.length) {
        h += '<section class="sec" data-sec="practice"><h3>⑤ 小练（送分题，答对再往下）</h3>';
        c.practice.forEach(function (p) {
          var r = practiceResult(p);
          var pass = !!(r && r.pass);
          h += '<div class="practice' + (pass ? ' pass' : '') + '" data-practice="' + esc(p.id) + '">' +
            '<div class="pmeta"><span class="tag">' + esc(p.type || '小练') + '</span>' + (pass ? '<span class="tag ok">答对</span>' : '') + '</div>' +
            '<div class="q">' + mtext(p.q) + '</div>' +
            '<input type="text" data-pin="' + esc(p.id) + '" placeholder="写下你的答案" value="' + esc(r && r.answer ? r.answer : '') + '">' +
            '<div class="row"><button type="button" class="btn primary small" data-pcheck="' + esc(p.id) + '">检查</button>' +
            '<button type="button" class="btn small" data-pexp="' + esc(p.id) + '">看解释</button></div>' +
            '<div class="fb ' + (r ? (pass ? 'ok' : 'bad') : '') + '" data-pfb="' + esc(p.id) + '">' + (r ? esc(r.detail || '') : '') + '</div>' +
            '<div class="ans" data-pexpbox="' + esc(p.id) + '"><b>答：</b>' + mtext(p.a) + (p.explain ? '<br><b>为什么：</b>' + mtext(p.explain) : '') + '</div>' +
            '</div>';
        });
        h += '</section>';
      }
      if (order.indexOf('check') >= 0 && n.tasks && n.tasks.length) {
        h += '<section class="sec" data-sec="check"><h3>⑥ 检验（致正式验证题）</h3><p class="muted">学完再考：下面这些题进「验证」页做，或直接点开。</p><div class="links">';
        n.tasks.forEach(function (tid) {
          var r = S.results[tid], t = TASK_BY_ID[tid];
          h += '<a href="#tasks/' + esc(tid) + '" data-goto-task="' + esc(tid) + '" class="tag ' + (r && r.pass ? 'ok' : '') + '" style="text-decoration:none">' +
            esc(tid) + ' · ' + esc(t.level) + ' · ' + esc(t.type) + (r && r.pass ? ' ✓' : '') + '</a>';
        });
        h += '</div></section>';
      }
    }

    /* 严谨定义：MathMap 原文（折叠在后面，不挡路） */
    h += '<details class="defold"><summary>MathMap 原文定义（严谨版）' + (def ? ' · ' + esc(def.key || '') : '') + '</summary><div class="deftext">';
    if (def) {
      if (def.e) h += '<p><span class="k">直观：</span>' + mtext(def.e) + '</p>';
      if (def.d) h += '<p><span class="k">定义：</span>' + mtext(def.d) + '</p>';
      if (def.t) h += '<p><span class="k">定理/要点：</span>' + mtext(def.t) + '</p>';
      if (def.w) h += '<p><span class="k">为什么学：</span>' + mtext(def.w) + '</p>';
      h += '<p class="muted">来源：<a href="' + esc(mapLink(n.mathmap)) + '" target="_blank" rel="noopener">' + esc(n.mathmap) + ' · ' + esc(def.key || '') + ' ↗</a></p>';
    } else {
      h += '<p>' + mtext(n.definition || '') + '</p>';
    }
    h += '</div></details>';
    return h;
  }

  /* 事件：学习页里的小练检查 / 展开解释 / 返回 */
  function wireStudy() {
    var pane = el('pane-nodes');
    var back = el('btnStudyBack');
    if (back) back.addEventListener('click', function () { S.nodeView = null; render(); });
    pane.querySelectorAll('button[data-pcheck]').forEach(function (b) {
      b.addEventListener('click', function () {
        var pid = b.getAttribute('data-pcheck');
        var nodeId = S.nodeView; var c = CONTENT[nodeId]; if (!c) return;
        var p = (c.practice || []).filter(function (x) { return x.id === pid; })[0]; if (!p) return;
        var inp = pane.querySelector('input[data-pin="' + pid + '"]');
        var ans = inp ? inp.value : '';
        var r = LG.grade(p, ans);
        S.practice[pid] = { answer: ans, pass: r.pass, detail: r.detail };
        save();
        var box = pane.querySelector('[data-practice="' + pid + '"]');
        if (box) {
          box.className = 'practice' + (r.pass ? ' pass' : '');
          var fb = box.querySelector('[data-pfb]');
          if (fb) { fb.className = 'fb ' + (r.pass ? 'ok' : 'bad'); fb.textContent = r.detail; }
        }
        updateHeadStats();
      });
    });
    pane.querySelectorAll('button[data-pexp]').forEach(function (b) {
      b.addEventListener('click', function () {
        var box = pane.querySelector('[data-pexpbox="' + b.getAttribute('data-pexp') + '"]');
        if (box) box.className = 'ans' + (box.className.indexOf('open') >= 0 ? '' : ' open');
      });
    });
    pane.querySelectorAll('a[data-goto-task]').forEach(function (a) {
      a.addEventListener('click', function (ev) { ev.preventDefault(); S.tab = 'tasks'; S.filter = 'all'; S.nodeView = null; render(); focusTask(a.getAttribute('data-goto-task')); });
    });
  }
  window.__studyWire = wireStudy;

  /* ---------- 渲染：知识节点 ---------- */
  function renderNodes() {
    if (S.nodeView && NODE_BY_ID[S.nodeView]) {
      var paneN = el('pane-nodes');
      paneN.innerHTML = '<div class="panel">' + studyHtml(S.nodeView) + '</div>';
      wireStudy();
      return;
    }
    var m = mastery();
    var html = '';
    html += '<div class="panel"><h2>16 个知识节点 <span class="muted" style="font-weight:400">（其中 15 个直接引用 MathMap v1.36 的 id；1 个是 MathMap 还没有的「投影」，标为缺口）</span></h2>';
    html += '<p class="muted">「掌握」一栏 = 该节点已通过题的最高等级。边 = 本闭环认为的依赖关系，按类型分：' +
      Object.keys(EDGE_ZH).filter(function (k) { return k !== 'concept'; }).map(function (k) { return esc(EDGE_ZH[k]) + '(' + esc(k) + ')'; }).join('、') + '。</p>';
    html += '<table><thead><tr><th>节点</th><th>为什么在这里</th><th>掌握</th><th>题目</th><th>实验</th><th>MathMap</th></tr></thead><tbody>';
    LOOP.nodes.forEach(function (n) {
      var mm = m[n.id];
      var def = n.mathmap ? DEFS[n.mathmap] : null;
      var edgeStr = (n.edges || []).length ? (n.edges || []).map(function (e) { return esc(NODE_BY_ID[e.to].name) + '←' + esc(EDGE_ZH[e.type] || e.type); }).join('；') : '';
      html += '<tr>';
      var hasC = !!CONTENT[n.id];
      html += '<td><b><a href="#nodes/' + esc(n.id) + '" data-open-node="' + esc(n.id) + '" style="color:inherit;text-decoration:none">' + esc(n.name) + '</a></b>' +
        (hasC ? ' <span class="tag a">有讲解</span>' : ' <span class="tag">讲解待补</span>') +
        '<br><span class="muted">' + esc(n.id) + (n.gap ? ' · <span class="tag a">认知缺口</span>' : '') + '</span>' +
        (edgeStr ? '<br><span class="muted" style="font-size:12px">依赖：' + edgeStr + '</span>' : '') + '</td>';
      html += '<td>' + mtext(n.why) + (def && def.e ? '<br><span class="muted">一句话：' + mtext(def.e) + '</span>' : '') + '</td>';
      html += '<td><span class="lv ' + mm.level + '">' + mm.level + '</span><br><span class="muted">' + mm.passed + '/' + mm.total + ' 题</span></td>';
      html += '<td>' + ((n.tasks || []).length ? (n.tasks).map(function (tid) {
        var r = S.results[tid], t = TASK_BY_ID[tid];
        return '<a href="#tasks/' + esc(tid) + '" data-goto-task="' + esc(tid) + '" class="tag ' + (r && r.pass ? 'ok' : '') + '" style="text-decoration:none">' + esc(tid) + ' ' + esc(t.level) + (r && r.pass ? ' ✓' : '') + '</a>';
      }).join('') : '<span class="muted">（无题：仅概念支撑）</span>') + '</td>';
      html += '<td>' + ((n.experiments || []).length ? (n.experiments).map(function (eid) {
        return '<a class="tag a" style="text-decoration:none" href="' + esc(labLink(eid)) + '" target="_blank" rel="noopener">' + esc(eid) + ' ↗</a>';
      }).join('') : '<span class="muted">—</span>') + '</td>';
      html += '<td>' + (n.mathmap
        ? '<a href="' + esc(mapLink(n.mathmap)) + '" target="_blank" rel="noopener">' + esc(n.mathmap) + ' ↗</a>' + (def ? '<br><span class="muted" style="font-size:12px">' + esc(def.key) + '</span>' : '')
        : '<span class="muted">待补定义</span>') + '</td>';
      html += '</tr>';
    });
    html += '</tbody></table></div>';

    /* 展开详情：定义全文 + 缺口节点的自拟定义 */
    html += '<div class="panel"><h2>定义（来自 MathMap 的原文，不复制到别处维护）</h2>';
    LOOP.nodes.forEach(function (n) {
      var def = n.mathmap ? DEFS[n.mathmap] : null;
      var open = S.nodeOpen === n.id ? ' open' : '';
      html += '<details class="nd" data-node="' + esc(n.id) + '"' + open + '><summary><b>' + esc(n.name) + '</b> <span class="muted">' + esc(n.id) + '</span></summary><div class="inner deftext">';
      html += '<p>' + mtext(n.why) + '</p>';
      if (def) {
        if (def.e) html += '<p><span class="k">直观：</span>' + mtext(def.e) + '</p>';
        if (def.d) html += '<p><span class="k">定义：</span>' + mtext(def.d) + '</p>';
        if (def.t) html += '<p><span class="k">定理/要点：</span>' + mtext(def.t) + '</p>';
        if (def.w) html += '<p><span class="k">为什么学：</span>' + mtext(def.w) + '</p>';
        html += '<p class="muted">MathMap：<a href="' + esc(mapLink(n.mathmap)) + '" target="_blank" rel="noopener">' + esc(n.mathmap) + ' · ' + esc(def.key || '') + ' ↗</a></p>';
      } else {
        html += '<p><span class="k">本闭环自拟的最小定义（MathMap 尚无此词条）：</span>' + mtext(n.definition) + '</p>';
        html += '<p class="muted">补进 MathMap 后，把 loop.json 里这个节点的 mathmap 改成真 id 即可。</p>';
      }
      if ((n.experiments || []).length) html += '<p class="muted">实验：' + n.experiments.map(function (eid) { return '<a href="' + esc(labLink(eid)) + '" target="_blank" rel="noopener">' + esc(eid) + ' ' + esc(EXP_ZH[eid] || '') + ' ↗</a>'; }).join('、') + '</p>';
      html += '</div></details>';
    });
    html += '</div>';
    el('pane-nodes').innerHTML = html;
    document.querySelectorAll('#pane-nodes a[data-goto-task]').forEach(function (a) {
      a.addEventListener('click', function (ev) { ev.preventDefault(); S.tab = 'tasks'; S.filter = 'all'; render(); focusTask(a.getAttribute('data-goto-task')); });
    });
    document.querySelectorAll('#pane-nodes a[data-open-node]').forEach(function (a) {
      a.addEventListener('click', function (ev) { ev.preventDefault(); S.nodeView = a.getAttribute('data-open-node'); render(); });
    });
    // 详情折叠块标题也加「打开学习页」
    LOOP.nodes.forEach(function (n) {
      var det = document.querySelector('#pane-nodes details.nd[data-node="' + n.id + '"] summary');
      if (!det) return;
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'btn small'; b.style.marginLeft = '8px';
      b.textContent = '进入学习页 →';
      b.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); S.nodeView = n.id; render(); });
      det.appendChild(b);
    });
  }

  /* ---------- 渲染：验证题 ---------- */
  function renderTasks() {
    var m = mastery();
    var pass = passedCount();
    var html = '';
    html += '<div class="panel"><h2>25 道分级验证题</h2>';
    html += '<div class="statline"><span>通过 <b>' + pass + '</b> / ' + LOOP.tasks.length + '</span>' +
      '<span>掌握等级：' + ['L0', 'L1', 'L2', 'L3', 'L4', 'L5', 'L6'].map(function (lv, i) {
        var c = LOOP.nodes.filter(function (n) { return m[n.id].level === lv; }).length;
        return '<b>' + lv + '</b> ×' + c;
      }).join(' ') + '</span></div>';
    html += '<div class="progressbar" style="margin-bottom:8px"><i style="width:' + pct(pass, LOOP.tasks.length) + '%"></i></div>';
    html += '<div class="chips" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px">' +
      [['all', '全部'], ['todo', '未通过'], ['pass', '已通过']].map(function (f) {
        return '<button type="button" class="btn small' + (S.filter === f[0] ? ' primary' : '') + '" data-filter="' + f[0] + '">' + f[1] + '</button>';
      }).join('') + '</div>';
    html += '<p class="muted">作答后点「检查」。关键词题按要点判（不要求一字不差）；数值题只要答案中出现落在容差内的数就算对（允许写过程）；「创造/开放」题需自报完成并对照参考答案自查。</p></div>';

    LOOP.tasks.forEach(function (t) {
      var r = S.results[t.id];
      if (S.filter === 'todo' && r && r.pass) return;
      if (S.filter === 'pass' && !(r && r.pass)) return;
      var pass0 = !!(r && r.pass);
      html += '<div class="task' + (pass0 ? ' pass' : (r ? ' fail' : '')) + '" data-task="' + esc(t.id) + '">';
      html += '<div class="meta"><span class="tag b">' + esc(t.id) + '</span><span class="tag">' + esc(t.level) + '</span><span class="tag">' + esc(t.type) + '</span>' +
        '<span class="tag">' + esc(NODE_BY_ID[t.node].name) + '</span>' +
        (t.exp ? '<a class="tag a" style="text-decoration:none" href="' + esc(labLink(t.exp)) + '" target="_blank" rel="noopener">去实验 ' + esc(t.exp) + ' ↗</a>' : '') +
        (pass0 ? '<span class="tag ok">已通过</span>' : '') + '</div>';
      html += '<div class="q">' + mtext(t.q) + '</div>';
      html += '<textarea data-ans="' + esc(t.id) + '" placeholder="写下你的答案">' + esc(r && r.answer ? r.answer : '') + '</textarea>';
      html += '<div class="row"><button type="button" class="btn primary" data-check="' + esc(t.id) + '">检查</button>' +
        '<button type="button" class="btn" data-answer="' + esc(t.id) + '">' + (S.openAnswers[t.id] ? '收起参考答案' : '看参考答案') + '</button>' +
        '<button type="button" class="btn" data-hint="' + esc(t.id) + '">提示</button>' +
        (t.accept.mode === 'manual' ? '<button type="button" class="btn" data-done="' + esc(t.id) + '">我已完成，自报通过</button>' : '') +
        '</div>';
      html += '<div class="fb ' + (r ? (pass0 ? 'ok' : 'bad') : '') + '" data-fb="' + esc(t.id) + '">' + (r ? esc(r.detail || '') : '') + '</div>';
      html += '<div class="ans' + (S.openAnswers[t.id] ? ' open' : '') + '" data-ansbox="' + esc(t.id) + '"><b>参考答案：</b>' + mtext(t.a) + '</div>';
      html += '<div class="ans" data-hintbox="' + esc(t.id) + '"><b>提示：</b>' + mtext(t.hint) + '</div>';
      html += '</div>';
    });
    el('pane-tasks').innerHTML = html;

    var pane = el('pane-tasks');
    pane.querySelectorAll('button[data-filter]').forEach(function (b) {
      b.addEventListener('click', function () { S.filter = b.getAttribute('data-filter'); renderTasks(); });
    });
    pane.querySelectorAll('button[data-check]').forEach(function (b) {
      b.addEventListener('click', function () { checkTask(b.getAttribute('data-check')); });
    });
    pane.querySelectorAll('button[data-done]').forEach(function (b) {
      b.addEventListener('click', function () { checkTask(b.getAttribute('data-done'), 'done'); });
    });
    pane.querySelectorAll('button[data-answer]').forEach(function (b) {
      b.addEventListener('click', function () {
        var tid = b.getAttribute('data-answer'); S.openAnswers[tid] = !S.openAnswers[tid];
        var box = pane.querySelector('[data-ansbox="' + tid + '"]');
        if (box) box.className = 'ans' + (S.openAnswers[tid] ? ' open' : '');
        b.textContent = S.openAnswers[tid] ? '收起参考答案' : '看参考答案';
      });
    });
    pane.querySelectorAll('button[data-hint]').forEach(function (b) {
      b.addEventListener('click', function () {
        var box = pane.querySelector('[data-hintbox="' + b.getAttribute('data-hint') + '"]');
        if (box) box.className = 'ans' + (box.className.indexOf('open') >= 0 ? '' : ' open');
      });
    });
  }
  function focusTask(tid) {
    render();
    setTimeout(function () {
      var node = document.querySelector('[data-task="' + tid + '"]');
      if (node) { node.scrollIntoView({ behavior: 'smooth', block: 'center' }); var ta = node.querySelector('textarea'); if (ta) ta.focus(); }
    }, 40);
  }
  function checkTask(tid, forced) {
    var t = TASK_BY_ID[tid]; if (!t) return;
    var pane = el('pane-tasks');
    var ta = pane.querySelector('[data-ans="' + tid + '"]');
    var ans = forced === 'done' ? 'done' : (ta ? ta.value : '');
    var r = LG.grade(t, ans);
    S.results[tid] = { answer: t.accept.mode === 'manual' ? 'done' : ans, pass: r.pass, mode: r.mode, matched: r.matched, detail: r.detail, ts: Date.now() };
    save();
    // 重画导致滚动位置跳：只在同一题上更新 DOM，不整页重绘
    var box = pane.querySelector('[data-task="' + tid + '"]');
    if (box) {
      box.className = 'task' + (r.pass ? ' pass' : ' fail');
      var fb = box.querySelector('[data-fb]');
      if (fb) { fb.className = 'fb ' + (r.pass ? 'ok' : 'bad'); fb.textContent = r.detail; }
      if (r.pass && !box.querySelector('.tag.ok')) {
        var meta = box.querySelector('.meta');
        var sp = document.createElement('span'); sp.className = 'tag ok'; sp.textContent = '已通过'; meta.appendChild(sp);
      } else if (!r.pass) {
        var okTag = box.querySelector('.tag.ok'); if (okTag) okTag.parentNode.removeChild(okTag);
      }
    }
    updateHeadStats();
  }

  /* ---------- 渲染：实验 ---------- */
  function renderExps() {
    var html = '<div class="panel"><h2>9 个实验（在维度实验室 v0.7 里，全部可拖）</h2>' +
      '<p class="muted">点「打开实验」会在新标签页打开维度实验室并直接切到对应实验（带 hash）。每个实验下拉能看到：它在本闭环里回答什么问题。</p>' +
      '<div class="expcards">';
    LOOP.experiments.forEach(function (e) {
      html += '<div class="expcard"><b>' + esc(e.label) + '</b><p>' + mtext(e.use) + '</p><a href="' + esc(labLink(e.id)) + '" target="_blank" rel="noopener">打开实验 ' + esc(e.id) + ' ↗</a></div>';
    });
    html += '</div></div>';
    el('pane-exps').innerHTML = html;
  }

  /* ---------- 渲染：我的证据 ---------- */
  function renderMe() {
    var m = mastery();
    var g = LG.gaps(LOOP, S.results);
    var html = '';
    html += '<div class="panel"><h2>我的证据（只存在本机浏览器）</h2>';
    html += '<div class="statline"><span>已通过 <b>' + passedCount() + '</b> / ' + LOOP.tasks.length + '</span>' +
      '<span>无题节点 <b>' + g.noTask.length + '</b></span><span>仅低阶（L1）节点 <b>' + g.lowOnly.length + '</b></span></div>';
    html += '<div class="mastery7">' + LOOP.masteryLevels.map(function (lv) {
      var c = LOOP.nodes.filter(function (n) { return m[n.id].level === lv.id; }).length;
      return '<div class="' + (lv.id === 'L6' ? '' : '') + '"><b>' + lv.id + '</b><br>' + esc(lv.name) + '<br>' + c + ' 个节点</div>';
    }).join('') + '</div>';
    html += '<div class="lbf"><span>七级掌握：' + LOOP.masteryLevels.map(function (lv) { return lv.id + ' ' + esc(lv.name); }).join(' · ') + '</span></div>';
    html += '<p class="muted">说明：掌握等级取「该节点已通过题的最高等级」；各能力可以不平衡（同一个节点可能 L4 推导过、L3 计算出错），证据逐题保存。</p>';
    html += '</div>';

    html += '<div class="grid2"><div class="panel"><h3>逐节点掌握</h3><table><thead><tr><th>节点</th><th>等级</th><th>通过</th></tr></thead><tbody>';
    LOOP.nodes.forEach(function (n) {
      html += '<tr><td>' + esc(n.name) + ' <span class="muted">' + esc(n.id) + '</span></td><td><span class="lv ' + m[n.id].level + '">' + m[n.id].level + '</span></td><td>' + m[n.id].passed + '/' + m[n.id].total + '</td></tr>';
    });
    html += '</tbody></table></div>';

    html += '<div class="panel"><h3>缺口清单</h3>';
    html += '<p class="muted">还没通过的题（' + g.todoTasks.length + '）：' + (g.todoTasks.length ? g.todoTasks.map(function (tid) { return '<a href="#tasks/' + esc(tid) + '" data-goto-task="' + esc(tid) + '">' + esc(tid) + '</a>'; }).join('、') : '无') + '</p>';
    html += '<p class="muted">没有验证题的节点：' + (g.noTask.length ? g.noTask.map(function (id) { return esc(NODE_BY_ID[id].name) + '(' + esc(id) + ')'; }).join('、') : '无') + '</p>';
    html += '<p class="muted">只有 L1 题的节点：' + (g.lowOnly.length ? g.lowOnly.map(function (id) { return esc(NODE_BY_ID[id].name) + '(' + esc(id) + ')'; }).join('、') : '无') + '</p>';
    html += '<h3>导出 / 导入证据</h3><div class="varrow"><button type="button" class="btn" id="btnExpEv">复制证据 JSON</button><button type="button" class="btn" id="btnImpEv">导入证据 JSON</button><button type="button" class="btn" id="btnResetEv">清空全部作答</button></div>';
    html += '<textarea id="evBox" style="width:100%;min-height:90px;margin-top:6px;border:1px solid var(--line);border-radius:8px;padding:6px 8px" placeholder="点「复制证据 JSON」把当前证据填进来；粘上别人（或自己之前）的证据后点「导入证据 JSON」"></textarea>';
    html += '<pre class="codebox" id="evOut" style="display:none;margin-top:6px"></pre>';
    html += '</div></div>';
    el('pane-me').innerHTML = html;

    el('btnExpEv').addEventListener('click', function () {
      var payload = { schemaVersion: '0.1.0', loop: LOOP.id, exportedAt: new Date().toISOString(), results: S.results };
      var txt = JSON.stringify(payload, null, 2);
      el('evBox').value = txt;
      try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt); } catch (e) {}
    });
    el('btnImpEv').addEventListener('click', function () {
      try {
        var d = JSON.parse(el('evBox').value);
        if (!d || !d.results || typeof d.results !== 'object') throw new Error('缺少 results 字段');
        S.results = d.results; save(); render();
      } catch (e) { alert('导入失败：' + e.message); }
    });
    el('btnResetEv').addEventListener('click', function () {
      if (!confirm('清空本机保存的全部作答与掌握等级？')) return;
      S.results = {}; save(); render();
    });
    el('pane-me').querySelectorAll('a[data-goto-task]').forEach(function (a) {
      a.addEventListener('click', function (ev) { ev.preventDefault(); S.tab = 'tasks'; S.filter = 'all'; render(); focusTask(a.getAttribute('data-goto-task')); });
    });
  }

  function updateHeadStats() {
    var h = el('hSub');
    if (h) h.textContent = '已通过 ' + passedCount() + '/' + LOOP.tasks.length + ' 题 · 证据存在本机浏览器，可导出 JSON';
  }

  /* ---------- 总渲染与事件 ---------- */
  function render() {
    document.querySelectorAll('.nav button[data-tab]').forEach(function (b) {
      b.className = b.getAttribute('data-tab') === S.tab ? 'on' : '';
    });
    document.querySelectorAll('.tabpane').forEach(function (p) { p.className = 'tabpane' + (p.id === 'pane-' + S.tab ? ' on' : ''); });
    if (S.tab === 'path') { renderPath(); bindPath(); }
    else if (S.tab === 'nodes') renderNodes();
    else if (S.tab === 'tasks') renderTasks();
    else if (S.tab === 'exps') renderExps();
    else if (S.tab === 'me') renderMe();
    updateHeadStats();
  }
  function bindPath() {
    var pane = el('pane-path');
    pane.querySelectorAll('button[data-path]').forEach(function (b) {
      b.addEventListener('click', function () { S.path = b.getAttribute('data-path'); save(); render(); });
    });
    pane.querySelectorAll('a[data-goto-node]').forEach(function (a) {
      a.addEventListener('click', function (ev) { ev.preventDefault(); S.tab = 'nodes'; S.nodeOpen = a.getAttribute('data-goto-node'); S.nodeView = a.getAttribute('data-goto-node'); render(); });
    });
    pane.querySelectorAll('a[data-goto-task]').forEach(function (a) {
      a.addEventListener('click', function (ev) { ev.preventDefault(); S.tab = 'tasks'; S.filter = 'all'; render(); focusTask(a.getAttribute('data-goto-task')); });
    });
  }

  function parseHash() {
    var h = (location.hash || '').replace(/^#/, '');
    if (!h) return;
    var parts = h.split('/');
    if (parts[0] === 'tasks' && TASK_BY_ID[parts[1]]) { S.tab = 'tasks'; S.filter = 'all'; setTimeout(function () { focusTask(parts[1]); }, 0); }
    else if (parts[0] === 'nodes') { S.tab = 'nodes'; S.nodeOpen = parts[1] || null; if (parts[1] && NODE_BY_ID[parts[1]]) S.nodeView = parts[1]; }
  }

  function init() {
    load();
    el('hTitle').textContent = LOOP.title;
    el('hGoal').textContent = LOOP.goal;
    el('lnkLab').href = LINKS.lab;
    el('lnkMap').href = LINKS.map;
    document.querySelectorAll('.nav button[data-tab]').forEach(function (b) {
      b.addEventListener('click', function () { S.tab = b.getAttribute('data-tab'); render(); });
    });
    parseHash();
    window.addEventListener('hashchange', function () { parseHash(); render(); });
    render();

    // 自动化钩子（page-check 用）
    window.__LOOP__ = {
      state: S, loop: LOOP, grade: LG.grade,
      mastery: mastery, passedCount: passedCount,
      setTab: function (t) { S.tab = t; render(); },
      render: render,
      answer: function (tid, ans) {
        S.tab = 'tasks'; render();
        var ta = document.querySelector('[data-ans="' + tid + '"]');
        if (ta) ta.value = ans;
        checkTask(tid);
        return S.results[tid];
      },
      exportEvidence: function () { return JSON.parse(JSON.stringify({ schemaVersion: '0.1.0', loop: LOOP.id, results: S.results })); },
      importEvidence: function (obj) { S.results = obj.results || {}; save(); render(); },
      reset: function () { S.results = {}; save(); render(); },
      links: LINKS, labLink: labLink, mapLink: mapLink,
      content: CONTENT,
      openNode: function (nid) { S.tab = 'nodes'; S.nodeView = nid; render(); },
      practice: function (pid, ans) {
        var c = CONTENT[S.nodeView]; if (!c) return null;
        var p = (c.practice || []).filter(function (x) { return x.id === pid; })[0]; if (!p) return null;
        var r = LG.grade(p, ans);
        S.practice[pid] = { answer: ans, pass: r.pass, detail: r.detail };
        save();
        var pane = el('pane-nodes');
        var box = pane.querySelector('[data-practice="' + pid + '"]');
        if (box) { box.className = 'practice' + (r.pass ? ' pass' : ''); var fb = box.querySelector('[data-pfb]'); if (fb) { fb.className = 'fb ' + (r.pass ? 'ok' : 'bad'); fb.textContent = r.detail; } }
        return r;
      }
    };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
