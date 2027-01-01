/* mathfmt.js — 把「课本/论文/手写风格」的 LaTeX 子集排成原生 MathML（无 DOM 依赖也可生成字符串）
 *
 * 为什么用 MathML：Chrome/Edge/Firefox/Safari 都原生支持，零依赖、离线可用（不引 MathJax/KaTeX）。
 * 字体走 "Cambria Math","STIX Two Math","Latin Modern Math","Times New Roman",serif，与论文/教科书手写体一致。
 *
 * 支持的 LaTeX 子集（够 ABC 用）：
 *   \frac{}{} \sqrt{} \sqrt[n]{}   ^ _  上下标（含 \sum_{}^{}）
 *   \text{} \mathrm{} \mathcal{} \mathbb{}（R→ℝ, N, Z, Q, C）\vec{} \bar{} \hat{} \| \|
 *   \left( \right) \left[ \right] \left\{ \right\} \left| \right| \cdot \times \pm \mp \le \ge \ne \approx \in \notin \to \mapsto \Rightarrow \iff
 *   \sum \prod \int \lim \infty \partial \nabla \perp \oplus \cong \simeq \equiv \subset \forall \exists \emptyset
 *   \cos \sin \tan \det \dim \ker \rank \span \max \min \exp \log \ln \mathrm{d}
 *   希腊字母 \alpha … \omega，\Gamma \Delta \Lambda \Pi \Sigma \Phi \Psi \Omega
 *   矩阵 \begin{pmatrix} a & b \\ c & d \end{pmatrix}
 *   换行 \\（在普通公式里不换行；矩阵内是行分隔），& 是列分隔
 *
 * 约定：未知命令按 \mathrm{原文} 输出（不抛错，绝不静默吞字符）；$ 不识别（调用方传裸 LaTeX）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MathFmt = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var SYMBOLS = {
    cdot: '·', times: '×', div: '÷', pm: '±', mp: '∓', le: '≤', ge: '≥', ne: '≠', neq: '≠', approx: '≈',
    in: '∈', notin: '∉', to: '→', rightarrow: '→', leftarrow: '←', leftrightarrow: '↔', mapsto: '↦', Rightarrow: '⇒', Leftrightarrow: '⇔', iff: '⇔',
    perp: '⊥', oplus: '⊕', cong: '≅', simeq: '≃', equiv: '≡', subset: '⊂', subseteq: '⊆', supset: '⊃',
    forall: '∀', exists: '∃', emptyset: '∅', varnothing: '∅', infty: '∞', partial: '∂', nabla: '∇',
    langle: '⟨', rangle: '⟩', lVert: '‖', rVert: '‖', Vert: '‖', lvert: '|', rvert: '|', ldots: '…', cdots: '⋯', dots: '…', quad: '\u2003', qquad: '\u2003\u2003',
    ',': '\u2009', ';': '\u2005', ':': '\u2005', '!': '', ' ': ' ',
    colon: ':', circ: '∘', degree: '°', prime: '′', mid: '|', parallel: '∥', angle: '∠', triangle: '△', square: '□',
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η',
    theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π',
    rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
    Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω'
  };
  var OPERATORS = { sum: '∑', prod: '∏', int: '∫', bigcup: '⋃', bigcap: '⋂' };
  var FUNCS = { cos: 1, sin: 1, tan: 1, cot: 1, sec: 1, csc: 1, arccos: 1, arcsin: 1, arctan: 1, det: 1, dim: 1, ker: 1, rank: 1, span: 1, max: 1, min: 1, exp: 1, log: 1, ln: 1, lim: 1, Pr: 1, sgn: 1, arg: 1 };
  var BB = { R: 'ℝ', N: 'ℕ', Z: 'ℤ', Q: 'ℚ', C: 'ℂ', P: 'ℙ', H: 'ℍ' };
  var CAL = { S: '𝒮', L: 'ℒ', P: '𝒫', F: 'ℱ', R: 'ℛ', D: '𝒟', E: 'ℰ', B: 'ℬ', M: 'ℳ', N: '𝒩', O: '𝒪', G: '𝒢' };

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  /* 词法：把 LaTeX 片段切成 token 流 */
  function lex(src) {
    var s = String(src === undefined || src === null ? '' : src), i = 0, out = [];
    while (i < s.length) {
      var ch = s[i];
      if (ch === '\\') {
        var m = /^\\([A-Za-z]+|\\)/.exec(s.slice(i));
        if (m) { out.push({ t: 'cmd', v: m[1] }); i += m[0].length; continue; }
        // 单字符控制符，如 \, \; \{ \} \| \%
        var c2 = s[i + 1];
        if (c2 === undefined) { i++; continue; }
        out.push({ t: 'sym', v: c2 });
        i += 2;
        continue;
      }
      if (ch === '{') { out.push({ t: 'open' }); i++; continue; }
      if (ch === '}') { out.push({ t: 'close' }); i++; continue; }
      if (ch === '^') { out.push({ t: 'sup' }); i++; continue; }
      if (ch === '_') { out.push({ t: 'sub' }); i++; continue; }
      if (ch === '&') { out.push({ t: 'amp' }); i++; continue; }
      if (ch === '$') { i++; continue; } // 宽容：$ 不识别
      if (/\s/.test(ch)) { i++; continue; }
      if (/[0-9]/.test(ch)) {
        var m2 = /^[0-9]+(?:\.[0-9]+)?/.exec(s.slice(i));
        out.push({ t: 'num', v: m2[0] }); i += m2[0].length; continue;
      }
      if (/[A-Za-z]/.test(ch)) { out.push({ t: 'letter', v: ch }); i++; continue; }
      out.push({ t: 'char', v: ch }); i++;
    }
    return out;
  }

  /* 解析器：token 数组 → 精简 AST。
   * 节点：{t:'mi'|'mn'|'mo'|'mtext'|'mfrac'|'msqrt'|'mroot'|'msub'|'msup'|'msubsup'|'munderover'|'mrow'|'mfenced'|'mtable'|'mspace'|'mstyle'} */
  function Parser(tokens) { this.tk = tokens; this.i = 0; this.n = tokens.length; }
  Parser.prototype.peek = function () { return this.tk[this.i]; };
  Parser.prototype.next = function () { return this.tk[this.i++]; };

  Parser.prototype.skipAmp = function () { while (this.peek() && this.peek().t === 'amp') this.i++; };

  /* 解析一组原子，直到遇到停止 token（'close' 或指定 cmd） */
  Parser.prototype.parseList = function (stop) {
    var items = [];
    while (this.i < this.n) {
      var t = this.peek();
      if (t.t === 'close') break;
      if (stop && t.t === 'cmd' && t.v === stop) break;
      if (t.t === 'amp') { this.i++; continue; }
      if (t.t === 'cmd' && t.v === '\\') { items.push({ t: 'mspace' }); this.i++; continue; }
      var a = this.parseScripted();
      if (a) items.push(a);
    }
    return items;
  };

  Parser.prototype.parseGroup = function () {
    // 若下一个是 { ... } 取整组；否则取单个原子
    if (this.peek() && this.peek().t === 'open') {
      this.i++;
      var list = this.parseList(null);
      if (this.peek() && this.peek().t === 'close') this.i++;
      return { t: 'mrow', items: list };
    }
    return this.parseAtom() || { t: 'mrow', items: [] };
  };

  Parser.prototype.parseScripts = function (base) {
    var sub = null, sup = null;
    for (;;) {
      var t = this.peek();
      if (!t) break;
      if (t.t === 'sub' && sub === null) { this.i++; sub = this.parseGroup(); continue; }
      if (t.t === 'sup' && sup === null) { this.i++; sup = this.parseGroup(); continue; }
      break;
    }
    // 同时带上下标的 ∑ 用 munderover，其余用 msubsup
    var isOp = base && base.t === 'mo' && (base.v === '∑' || base.v === '∏' || base.v === '∫' || base.t === 'mop');
    if (sub && sup) return { t: isOp ? 'munderover' : 'msubsup', base: base, sub: sub, sup: sup, op: isOp };
    if (sub) return { t: isOp ? 'munder' : 'msub', base: base, sub: sub, op: isOp };
    if (sup) return { t: isOp ? 'mover' : 'msup', base: base, sup: sup, op: isOp };
    return base;
  };

  Parser.prototype.parseScripted = function () {
    var a = this.parseAtom();
    if (!a) return null;
    // 后面可能跟 ^ _ （支持 x^2_1 的书写）
    if (this.peek() && (this.peek().t === 'sup' || this.peek().t === 'sub')) {
      // 若 base 是一个组（来自 {\cdot} 等），保持
      return this.parseScripts(a);
    }
    return a;
  };

  Parser.prototype.parseAtom = function () {
    var t = this.next();
    if (!t) return null;
    if (t.t === 'open') {
      var list = this.parseList(null);
      if (this.peek() && this.peek().t === 'close') this.i++;
      return { t: 'mrow', items: list };
    }
    if (t.t === 'num') return { t: 'mn', v: t.v };
    if (t.t === 'letter') return { t: 'mi', v: t.v };
    if (t.t === 'char') {
      // 一元负号/正号保持二元运算的正体
      return { t: 'mo', v: t.v };
    }
    if (t.t === 'sym') {
      if (t.v === '\\') return { t: 'mspace' };
      if (t.v === '{' || t.v === '}' || t.v === '|') return { t: 'mo', v: t.v === '|' ? '‖' : t.v };
      if (t.v === '%') return { t: 'mo', v: '%' };
      if (t.v === ',') return { t: 'mspace' };
      if (t.v === ' ') return { t: 'mspace' };
      return { t: 'mi', v: t.v };
    }
    if (t.t === 'cmd') return this.parseCommand(t.v);
    return null;
  };

  Parser.prototype.parseCommand = function (name) {
    var SYM = SYMBOLS, OPS = OPERATORS;
    if (name === 'xrightarrow' || name === 'xleftarrow') {
      var lbl = this.parseGroup();
      var arrow = name === 'xrightarrow' ? '\u2192' : '\u2190';
      return { t: 'mover', base: { t: 'mo', v: arrow, stretchy: true }, sup: lbl };
    }
    if (name === 'frac' || name === 'dfrac' || name === 'tfrac' || name === 'cfrac') {
      var a = this.parseGroup(), b = this.parseGroup();
      var fr = { t: 'mfrac', num: a, den: b };
      if (name === 'dfrac' || name === 'cfrac') fr.display = true;
      return fr;
    }
    if (name === 'sqrt') {
      var root = null;
      if (this.peek() && this.peek().t === 'char' && this.peek().v === '[') {
        // \sqrt[n]{x}
        this.i++;
        var rt = [];
        while (this.peek() && !(this.peek().t === 'char' && this.peek().v === ']')) rt.push(this.next());
        if (this.peek()) this.i++;
        root = new Parser(rt).parseList(null);
        if (!root.length) root = null; else if (root.length === 1) root = root[0];
        // 简化：此时 root 一直是节点；若数组则包 mrow
        if (root && root.length) root = { t: 'mrow', items: root };
      }
      var body = this.parseGroup();
      return root ? { t: 'mroot', base: body, root: root } : { t: 'msqrt', item: body };
    }
    if (name === 'text' || name === 'textrm' || name === 'mbox') {
      // 读原始文本（直到配对的 }）
      return this.parseTextGroup(name === 'text');
    }
    if (name === 'mathrm') { return { t: 'mstyle', style: 'mathrm', item: this.parseGroup() }; }
    if (name === 'mathcal') { return { t: 'mstyle', style: 'mathcal', item: this.parseGroup() }; }
    if (name === 'mathbb') { return { t: 'mstyle', style: 'mathbb', item: this.parseGroup() }; }
    if (name === 'mathbf' || name === 'boldsymbol' || name === 'bm') { return { t: 'mstyle', style: 'mathbf', item: this.parseGroup() }; }
    if (name === 'operatorname' || name === 'DeclareMathOperator') {
      // \operatorname{im} → 正体函数名（MathML <mo> 带适当的 operator 间距）
      var raw = this.parseTextGroup(false);
      return { t: 'mi', v: (raw && raw.v ? raw.v : ''), fn: true };
    }
    if (name === 'vec' || name === 'bar' || name === 'hat' || name === 'tilde') {
      var v = this.parseGroup();
      return { t: 'mover', base: v, sup: { t: 'mo', v: name === 'vec' ? '→' : name === 'bar' ? '¯' : name === 'hat' ? '^' : '~' }, accent: true };
    }
    if (name === 'left' || name === 'right' || name === 'big' || name === 'Big' || name === 'bigl' || name === 'bigr') {
      // \left( ... \right) ：这里只丢掉 left/right 修饰，括号本身作为 char 正常解析；
      // 为了让括号可以伸缩，收集到 \right 为止
      if (name === 'left') {
        var openTok = this.next();
        var inner = [];
        while (this.i < this.n) {
          var tk = this.peek();
          if (tk.t === 'cmd' && tk.v === 'right') break;
          if (tk.t === 'close') break;
          inner.push(this.parseScripted());
        }
        var closeCh = '';
        if (this.peek() && this.peek().t === 'cmd' && this.peek().v === 'right') { this.i++; var ctk = this.next(); closeCh = ctk ? ctk.v : ''; }
        return { t: 'mfenced', open: openCh(openTok), close: openCh(ctk), items: inner.filter(Boolean) };
      }
      if (name === 'right') { this.next(); return { t: 'mo', v: '' }; }
      this.next(); return null; // \big( 等：丢掉修饰，括号字符随后的 char 会被正常解析
    }
    if (name === 'begin') {
      var env = this.parseRawName();
      return this.parseMatrix(env);
    }
    if (name === 'end') { this.parseRawName(); return null; }
    if (name === 'pmod') { var pp = this.parseGroup(); return { t: 'mrow', items: [{ t: 'mo', v: '(' }, { t: 'mo', v: 'mod' }, { t: 'mspace' }, pp, { t: 'mo', v: ')' }] }; }
    if (name === 'mod') { return { t: 'mo', v: 'mod' }; }
    if (OPS[name]) return { t: 'mo', v: OPS[name], op: true };
    if (SYM[name] !== undefined) {
      var v2 = SYM[name];
      if (/^[A-Za-z]$/.test(v2)) return { t: 'mi', v: v2 };
      if (FUNCS[name]) return { t: 'mi', v: v2, fn: true };
      return { t: 'mo', v: v2 };
    }
    if (FUNCS[name]) return { t: 'mi', v: name, fn: true };
    // 未知命令：按正体原文输出（不吞字符）
    return { t: 'mi', v: name, roman: true };

    function openCh(tok) {
      if (!tok) return '';
      if (tok.t === 'char') return tok.v;
      if (tok.t === 'sym') return tok.v === '{' || tok.v === '}' ? tok.v : (tok.v === '|' ? '|' : tok.v);
      return '';
    }
  };

  Parser.prototype.parseRawName = function () {
    // 读 {pmatrix} 里的名字
    var name = '';
    if (this.peek() && this.peek().t === 'open') {
      this.i++;
      while (this.peek() && this.peek().t !== 'close') { var t = this.next(); name += (t.v || ''); }
      if (this.peek()) this.i++;
    } else if (this.peek()) {
      name = this.next().v || '';
    }
    return name;
  };

  Parser.prototype.parseTextGroup = function (keepSpace) {
    // text 内容：从原始串重新读会更准；这里 token 流已经去过空白，所以只能拼回
    var s = '';
    if (this.peek() && this.peek().t === 'open') {
      this.i++;
      var depth = 1;
      while (this.i < this.n && depth > 0) {
        var t = this.next();
        if (t.t === 'open') { depth++; s += '{'; continue; }
        if (t.t === 'close') { depth--; if (depth === 0) break; s += '}'; continue; }
        if (t.t === 'cmd') { s += '\\' + t.v; continue; }
        if (t.t === 'sym') { s += t.v; continue; }
        if (t.t === 'letter' || t.t === 'num' || t.t === 'char') { s += t.v; continue; }
        if (t.t === 'sup') { s += '^'; continue; }
        if (t.t === 'sub') { s += '_'; continue; }
      }
    }
    return { t: 'mtext', v: s.replace(/\\,/g, ' ').replace(/\\;/g, ' ') };
  };

  Parser.prototype.parseMatrix = function (env) {
    var rows = [], row = [];
    while (this.i < this.n) {
      var t = this.peek();
      if (t.t === 'cmd' && t.v === 'end') { this.i++; this.parseRawName(); break; }
      if (t.t === 'amp') { this.i++; continue; }
      if (t.t === 'cmd' && t.v === '\\') {
        this.i++; rows.push(row); row = []; continue;
      }
      if (t.t === 'close') { this.i++; continue; }
      var a = this.parseScripted();
      if (a) row.push(a);
    }
    if (row.length) rows.push(row);
    var del = { pmatrix: ['(', ')'], bmatrix: ['[', ']'], vmatrix: ['|', '|'], Bmatrix: ['{', '}'], matrix: ['', ''] }[env] || ['', ''];
    return { t: 'mtable', rows: rows, open: del[0], close: del[1] };
  };

  function E(n) {
    if (!n) return '';
    switch (n.t) {
      case 'mi':
        if (n.fn) return '<mo>' + esc(n.v) + '</mo>';   // 函数名/算子名：正体 + 运算符间距（\cos x 不会粘成 cosx）
        if (n.bold) return '<mi mathvariant="bold">' + esc(n.v) + '</mi>';
        if (n.roman) return '<mi mathvariant="normal">' + esc(n.v) + '</mi>';
        return '<mi>' + esc(n.v) + '</mi>';
      case 'mn': return '<mn>' + esc(n.v) + '</mn>';
      case 'mo': return n.stretchy ? '<mo stretchy="true">' + esc(n.v) + '</mo>' : '<mo>' + esc(n.v) + '</mo>';
      case 'mtext': return '<mtext>' + esc(n.v) + '</mtext>';
      case 'mspace': return '<mspace width="0.22em"/>';
      case 'mrow': return '<mrow>' + n.items.map(E).join('') + '</mrow>';
      case 'mfrac': return n.display ? '<mstyle displaystyle="true"><mfrac>' + E(n.num) + E(n.den) + '</mfrac></mstyle>' : '<mfrac>' + E(n.num) + E(n.den) + '</mfrac>';
      case 'msqrt': return '<msqrt>' + E(n.item) + '</msqrt>';
      case 'mroot': return '<mroot>' + E(n.base) + E(n.root) + '</mroot>';
      case 'msub': return '<msub>' + E(n.base) + E(n.sub) + '</msub>';
      case 'msup': return '<msup>' + E(n.base) + E(n.sup) + '</msup>';
      case 'msubsup': return '<msubsup>' + E(n.base) + E(n.sub) + E(n.sup) + '</msubsup>';
      case 'munder': return '<munder>' + E(n.base) + E(n.sub) + '</munder>';
      case 'mover': return (n.accent ? '<mover accent="true">' : '<mover>') + E(n.base) + E(n.sup) + '</mover>';
      case 'munderover': return '<munderover>' + E(n.base) + E(n.sub) + E(n.sup) + '</munderover>';
      case 'mfenced':
        return '<mrow><mo stretchy="true">' + esc(n.open) + '</mo>' + n.items.map(E).join('') + '<mo stretchy="true">' + esc(n.close) + '</mo></mrow>';
      case 'mstyle':
        var inner = n.item && n.item.t === 'mrow' ? n.item.items.map(function (x) { return style(x, n.style); }).join('') : style(n.item, n.style);
        return '<mrow>' + inner + '</mrow>';
      case 'mtable':
        var rowsHtml = n.rows.map(function (r) {
          return '<mtr>' + r.map(function (c) { return '<mtd>' + E(c) + '</mtd>'; }).join('') + '</mtr>';
        }).join('');
        var tbl = '<mtable>' + rowsHtml + '</mtable>';
        if (!n.open && !n.close) return tbl;
        return '<mrow><mo stretchy="true">' + esc(n.open) + '</mo>' + tbl + '<mo stretchy="true">' + esc(n.close) + '</mo></mrow>';
    }
    return '';
  }

  function style(n, st) {
    if (!n) return '';
    // 给一个子树里的字母加变体
    function walk(x) {
      if (!x) return x;
      if (x.t === 'mi' && !x.fn && !x.roman) {
        if (st === 'mathrm') return { t: 'mi', v: x.v, roman: true };
        if (st === 'mathbf') return { t: 'mi', v: x.v, bold: true };
        if (st === 'mathbb') return { t: 'mi', v: BB[x.v] || x.v, roman: true };
        if (st === 'mathcal') return { t: 'mi', v: CAL[x.v] || x.v, roman: true };
      }
      if (x.items) return { t: x.t, items: x.items.map(walk), open: x.open, close: x.close };
      if (x.num) return { t: x.t, num: walk(x.num), den: walk(x.den) };
      if (x.base) return Object.assign({}, x, { base: walk(x.base), sub: walk(x.sub), sup: walk(x.sup) });
      return x;
    }
    return E(walk(n));
  }

  function toMathML(latex, display) {
    var p = new Parser(lex(latex));
    var items = p.parseList(null);
    var inner;
    if (items.length === 1) inner = E(items[0]);
    else inner = '<mrow>' + items.map(E).join('') + '</mrow>';
    return '<math xmlns="http://www.w3.org/1998/Math/MathML" display="' + (display ? 'block' : 'inline') + '">' + inner + '</math>';
  }

  return { version: '0.1.0', lex: lex, toMathML: toMathML, SYMBOLS: SYMBOLS };
});
