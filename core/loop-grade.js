/* loop-grade.js — 闭环验证题的本地评分内核（无 DOM，Node / 浏览器通用）
 *
 * 三种判分方式（写在每题的 accept.mode 里）：
 *   keywords : 关键词命中——any 中任意一个出现；all 中每组至少一个出现（组内是「或」）
 *   number   : 从作答里抽出所有数，任意一个与 value 相差 ≤ tol 就通过（允许写中间步骤，如「5 − 2 = 3」）
 *   manual   : 不自动判分，作答 = 'done' 才算通过（自报，页面会提示）
 *
 * 文本归一化：全角转半角、小写、压缩空白；同时保留「去空白版」用于「4 1 1 2」这类写法。
 * 这是学习自检工具，不是防作弊考试：判定结果只用于「给当前掌握等级一个证据」。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LoopGrade = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var FULL = { '，': ',', '。': '.', '：': ':', '；': ';', '（': '(', '）': ')', '！': '!', '？': '?', '、': ',', '　': ' ', '−': '-', '–': '-', '—': '-', '×': 'x', '＝': '=', '＜': '<', '＞': '>' };
  var POW = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };

  function normalize(s) {
    var t = String(s === undefined || s === null ? '' : s);
    var out = '';
    for (var i = 0; i < t.length; i++) {
      var ch = t[i];
      if (FULL[ch] !== undefined) out += FULL[ch];
      else if (POW[ch] !== undefined) out += POW[ch];
      else out += ch;
    }
    return out.toLowerCase().replace(/\s+/g, ' ').trim();
  }
  function squash(s) { return normalize(s).replace(/\s+/g, ''); }

  /* 去掉 LaTeX 排版记号，只留可读的纯文本（判分用）：
   *   $x$ → x；\alpha → α；\frac{a}{b} → a/b；\sqrt{2} → √2；\mathbb{R} → R；\, \; \quad → 空格
   * 这样页面能用课本公式显示，而判分仍按人写的文字比对。 */
  var TEX_SYM = {
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π', sigma: 'σ',
    phi: 'φ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Sigma: 'Σ', Omega: 'Ω', to: '→', rightarrow: '→',
    leftarrow: '←', Rightarrow: '⇒', Leftrightarrow: '⇔', times: '×', cdot: '·', div: '÷', le: '≤', ge: '≥',
    ne: '≠', neq: '≠', approx: '≈', in: '∈', notin: '∉', perp: '⊥', cong: '≅', equiv: '≡', subset: '⊂',
    infty: '∞', partial: '∂', nabla: '∇', perp2: '⊥', lvert: '|', rvert: '|', vert: '|', langle: '⟨', rangle: '⟩',
    dots: '…', cdots: '⋯', ldots: '…', quad: ' ', qquad: '  ', textbackslash: '\\',
    lVert: '‖', rVert: '‖', Vert: '‖', lvert: '|', rvert: '|', perp: '⊥'
  };
  function plain(input) {
    var s = String(input === undefined || input === null ? '' : input);
    s = s.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, ' $1/$2 ');
    s = s.replace(/\\sqrt\s*\{([^{}]*)\}/g, '√$1');
    s = s.replace(/\\sqrt\s*([0-9A-Za-z])/g, '√$1');
    s = s.replace(/\\(?:mathbb|mathrm|mathbf|text|textrm|operatorname|mathcal|boldsymbol|bm)\s*\{([^{}]*)\}/g, '$1');
    s = s.replace(/\\(left|right|big|Big|bigl|bigr)(?![A-Za-z])/g, '');
    s = s.replace(/\\[,;:]/g, ' ');
    s = s.replace(/\\,|\\;|\\!|\\ /g, ' ');
    s = s.replace(/\\([A-Za-z]+)/g, function (m, name) {
      if (TEX_SYM[name] !== undefined) return TEX_SYM[name];
      // 未知命令（dim、rank、ker、circ 等）：保留词本身并补一个空格，避免与相邻字母粘连
      return ' ' + name + ' ';
    });
    s = s.replace(/\^\s*\\?circ\b/g, '°');
    s = s.replace(/\^\s*(\\?prime)/g, '′');
    s = s.replace(/\^\s*2/g, '²').replace(/\^\s*3/g, '³');
    var SUBU = '₀₁₂₃₄₅₆₇₈₉';
    s = s.replace(/_(\d)/g, function (m, d) { return SUBU[+d]; });
    s = s.replace(/[\^_]/g, function (m) { return ' '; });
    s = s.replace(/[{}$]/g, '');
    return s.replace(/\s+/g, ' ').trim();
  }

  function contains(text, kw) {
    var a = normalize(text), b = normalize(kw);
    if (!b) return false;
    if (a.indexOf(b) >= 0 || squash(text).indexOf(squash(kw)) >= 0) return true;
    var pa = normalize(plain(text)), pb = normalize(kw);
    return pa.indexOf(pb) >= 0 || squash(pa).indexOf(squash(pb)) >= 0;
  }

  /* 抽取文本中的全部十进制数（允许负号、小数）。中文数字不识别。 */
  function numbers(text) {
    var s = String(text === undefined || text === null ? '' : text).replace(/[−–—]/g, '-');
    var out = [], m, re = /-?\d+(?:\.\d+)?/g;
    while ((m = re.exec(s))) out.push(parseFloat(m[0]));
    return out;
  }
  function firstNumber(text) {
    var a = numbers(text);
    return a.length ? a[0] : null;
  }

  var LEVELS = ['L0', 'L1', 'L2', 'L3', 'L4', 'L5', 'L6'];

  /* grade(task, answer) → { pass, mode, matched, detail } */
  function grade(task, answer) {
    if (!task || !task.accept) return { pass: false, mode: 'none', matched: [], detail: '无判分规则' };
    var acc = task.accept, mode = acc.mode, raw = answer === undefined || answer === null ? '' : String(answer);

    if (mode === 'manual') {
      var done = raw === 'done';
      return { pass: done, mode: mode, matched: [], detail: done ? '已自报完成（需对照参考答案自查）' : '未自报完成' };
    }

    if (mode === 'number') {
      var nums = numbers(plain(raw));
      if (!nums.length) return { pass: false, mode: mode, matched: [], detail: '没有读到数字' };
      var tol = typeof acc.tol === 'number' ? acc.tol : 0;
      // 自检工具：作答里任意一个数落在容差内就算对（允许写出中间步骤，如「5 − 2 = 3」）
      for (var i = 0; i < nums.length; i++) {
        if (Math.abs(nums[i] - acc.value) <= tol) {
          return { pass: true, mode: mode, matched: [String(nums[i])], detail: '匹配 ' + nums[i] + '（要求 ' + acc.value + ' ± ' + tol + '）' };
        }
      }
      return { pass: false, mode: mode, matched: [], detail: '读到 ' + nums.join(', ') + '，都不在 ' + acc.value + ' ± ' + tol };
    }

    if (mode === 'keywords') {
      if (!raw.trim()) return { pass: false, mode: mode, matched: [], detail: '未作答' };
      // alt：若干「备选写法」，每组内所有关键词都出现就算过（用在一串答案的简写，如「4,1,1,2」）
      if (Array.isArray(acc.alt)) {
        for (var a = 0; a < acc.alt.length; a++) {
          var grpAlt = acc.alt[a], allHit = true, hits = [];
          for (var q = 0; q < grpAlt.length; q++) {
            if (contains(raw, grpAlt[q])) hits.push(grpAlt[q]); else { allHit = false; break; }
          }
          if (allHit) return { pass: true, mode: mode, matched: hits, detail: '命中备选写法：' + hits.join(' ') };
        }
      }
      var matched = [], missing = [];
      var any = acc.any || [];
      if (any.length) {
        var hitAny = false;
        for (var i = 0; i < any.length; i++) if (contains(raw, any[i])) { matched.push(any[i]); hitAny = true; break; }
        if (!hitAny) return { pass: false, mode: mode, matched: [], detail: '未命中要点关键词（any）' };
      }
      var all = acc.all || [];
      for (var g = 0; g < all.length; g++) {
        var grp = all[g], hitG = false;
        for (var j = 0; j < grp.length; j++) if (contains(raw, grp[j])) { matched.push(grp[j]); hitG = true; break; }
        if (!hitG) missing.push(grp[0]);
      }
      if (missing.length) return { pass: false, mode: mode, matched: matched, detail: '还缺要点：' + missing.join(' / ') };
      if (!any.length && !all.length) return { pass: false, mode: mode, matched: [], detail: '题目没有关键词规则' };
      return { pass: true, mode: mode, matched: matched, detail: '命中：' + matched.join('、') };
    }

    return { pass: false, mode: mode, matched: [], detail: '未知判分方式 ' + mode };
  }

  /* 由「每题是否通过」算每个节点的掌握等级：该节点通过的题里最高 level。
   * 返回 { nodeId: { level:'L2', passed:2, total:3, tasks:{Q01:true…} } } */
  function computeMastery(loop, results) {
    var out = {};
    (loop.nodes || []).forEach(function (node) { out[node.id] = { level: 'L0', passed: 0, total: 0, tasks: {} }; });
    var byId = {};
    (loop.tasks || []).forEach(function (t) { byId[t.id] = t; });
    (loop.nodes || []).forEach(function (node) {
      (node.tasks || []).forEach(function (tid) {
        var t = byId[tid];
        if (!t) return;
        out[node.id].total++;
        var passed = !!(results && results[tid] && results[tid].pass);
        out[node.id].tasks[tid] = passed;
        if (passed) {
          out[node.id].passed++;
          if (LEVELS.indexOf(t.level) > LEVELS.indexOf(out[node.id].level)) out[node.id].level = t.level;
        }
      });
    });
    return out;
  }

  /* 缺口清单：未通过的题 + 无题的节点 + 只有低阶题（<L2）的节点 */
  function gaps(loop, results) {
    var mastered = computeMastery(loop, results);
    var noTask = [], lowOnly = [], todoTasks = [];
    (loop.nodes || []).forEach(function (n) {
      var m = mastered[n.id];
      if (m.total === 0) noTask.push(n.id);
      else if (LEVELS.indexOf(m.level) < 2) lowOnly.push(n.id);
    });
    (loop.tasks || []).forEach(function (t) {
      if (!(results && results[t.id] && results[t.id].pass)) todoTasks.push(t.id);
    });
    return { noTask: noTask, lowOnly: lowOnly, todoTasks: todoTasks };
  }

  return {
    version: '0.1.0',
    LEVELS: LEVELS,
    normalize: normalize, plain: plain, contains: contains, firstNumber: firstNumber, numbers: numbers,
    grade: grade, computeMastery: computeMastery, gaps: gaps
  };
});
