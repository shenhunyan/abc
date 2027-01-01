/* mathfmt.test.js — LaTeX 子集 → 原生 MathML 的转换测试（无依赖，node ABC/tests/mathfmt.test.js）
 * 只断言结构与文字（不依赖浏览器）；真实的 MathML 渲染由 page-check.js 的 DOM 断言 + 无头截图确认。 */
'use strict';
const assert = require('assert');
const path = require('path');
const MF = require(path.join(__dirname, '..', 'core', 'mathfmt.js'));

let passed = 0, failed = 0;
const fails = [];
function test(name, fn) { try { fn(); passed++; } catch (e) { failed++; fails.push(name + ' → ' + (e && e.message || e)); } }
function textOf(ml) { return ml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); }
function has(ml, frag, msg) { assert.ok(ml.indexOf(frag) >= 0, (msg || '') + ' 缺少 ' + frag + ' in ' + ml.slice(0, 160)); }

test('根元素：<math> 带 xmlns，display 可选 block/inline', () => {
  const a = MF.toMathML('x', false), b = MF.toMathML('x', true);
  has(a, '<math xmlns="http://www.w3.org/1998/Math/MathML" display="inline"');
  has(b, 'display="block"');
});

test('字母 → <mi>，数字 → <mn>，运算符 → <mo>', () => {
  const ml = MF.toMathML('x+1', false);
  has(ml, '<mi>x</mi><mo>+</mo><mn>1</mn>');
});

test('上标下标：x^2、b_1、双下标 x_i^2', () => {
  has(MF.toMathML('x^2', false), '<msup><mi>x</mi><mn>2</mn></msup>');
  has(MF.toMathML('b_1', false), '<msub><mi>b</mi><mn>1</mn></msub>');
  const both = MF.toMathML('x_i^2', false);
  has(both, '<msubsup><mi>x</mi><mi>i</mi><mn>2</mn></msubsup>');
});

test('\\frac：嵌套分母、行内/显示级', () => {
  const ml = MF.toMathML('\\frac{a}{b}', false);
  // parseGroup 把 {a} 包成 mrow；渲染里两个都是 mrow 也完全合法
  assert.ok(/<mfrac><mrow>(<mi>a<\/mi>|<mi>a<\/mi><\/mrow>)/.test(ml), '缺 mfrac: ' + ml);
  assert.ok(ml.indexOf('</mfrac>') >= 0);
  has(MF.toMathML('\\dfrac{a}{b}', true), 'displaystyle');
  has(MF.toMathML('\\frac{\\partial f}{\\partial x}', false), '<mo>∂</mo>');
});

test('\\sqrt 与 \\sqrt[n]{}', () => {
  has(MF.toMathML('\\sqrt{1-h^2}', false), '<msqrt>');
  has(MF.toMathML('\\sqrt{1-h^2}', false), '<msup><mi>h</mi><mn>2</mn></msup>');
  has(MF.toMathML('\\sqrt[3]{x}', false), '<mroot>');
});

test('希腊字母与常用符号（\\alpha \\pi \\Gamma \\cdot \\le \\in \\to \\infty \\partial \\perp \\cong）', () => {
  const ml = MF.toMathML('\\alpha\\pi\\Gamma\\cdot\\le\\in\\to\\infty\\partial\\perp\\cong', false);
  const t = textOf(ml);
  for (const ch of ['α', 'π', 'Γ', '·', '≤', '∈', '→', '∞', '∂', '⊥', '≅']) assert.ok(t.indexOf(ch) >= 0, '缺 ' + ch);
});

test('函数名正体：\\cos \\sin \\det \\dim \\ker \\rank；\\text 用 <mtext>', () => {
  const ml = MF.toMathML('\\cos t + \\sin t', false);
  has(ml, '<mo>cos</mo>');
  has(ml, '<mo>sin</mo>');
  has(MF.toMathML('\\dim\\ker P', false), 'ker');
  has(MF.toMathML('\\text{秩}=2', false), '<mtext>秩</mtext>');
});

test('\\mathbb{R} → ℝ、\\mathcal → 花体、\\mathbf{b} → bold', () => {
  has(MF.toMathML('\\mathbb{R}^n', false), '>ℝ<');
  has(MF.toMathML('\\mathbb{R}^n', false), '<msup>');
  has(MF.toMathML('\\mathbf{b}_1', false), 'mathvariant="bold"');
  has(MF.toMathML('\\mathcal{L}', false), '>ℒ<');
});

test('求和上下限：\\sum_{k\\in S} → <munder><mo>∑</mo>', () => {
  const ml = MF.toMathML('\\sum_{k\\in S} a_k', false);
  has(ml, '<munder>');
  has(ml, '>∑<');
  has(ml, '<mo>∈</mo>');
});

test('括号可伸缩：\\left( ... \\right) → mrow + stretchy mo', () => {
  const ml = MF.toMathML('\\left(\\frac{a}{b}\\right)', false);
  has(ml, 'stretchy="true"');
  has(ml, '<mfrac>');
});

test('矩阵 \\begin{matrix} a & b \\\\ c & d \\end{matrix} → <mtable> 两行两列', () => {
  const ml = MF.toMathML('\\begin{matrix}a&b\\\\c&d\\end{matrix}', true);
  has(ml, '<mtable>');
  const rows = ml.match(/<mtr>/g) || [];
  assert.strictEqual(rows.length, 2, '2 行，实际 ' + rows.length);
  assert.strictEqual((ml.match(/<mtd>/g) || []).length, 4, '4 个格子');
  has(MF.toMathML('\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}', true), '<mo stretchy="true">(</mo>');
});

test('\\xrightarrow{φ,θ} 带标注箭头；\\vec{v} 重音', () => {
  has(MF.toMathML('\\xrightarrow{\\varphi}', false), '<mover>');
  has(MF.toMathML('\\xrightarrow{\\varphi}', false), '→');
  has(MF.toMathML('\\vec{v}', false), 'accent="true"');
});

test('未知命令不吞字符（按正体输出原名）；$ 被忽略；不抛错', () => {
  const ml = MF.toMathML('\\weirdcmd x', false);
  has(ml, 'weirdcmd');
  has(ml, '<mi>x</mi>');
  assert.doesNotThrow(() => MF.toMathML('$x^2$', false));
  assert.doesNotThrow(() => MF.toMathML('', false));
  assert.doesNotThrow(() => MF.toMathML('\\frac{', false));
});

test('HTML 特殊字符被转义（不会注入标签）', () => {
  const ml = MF.toMathML('a<b', false);
  assert.ok(ml.indexOf('&lt;') >= 0, '应转义 <');
  assert.ok(ml.indexOf('<b') < 0, '不能出现真实标签 <b');
});

test('本库用到的全部实验公式都能转成非空 MathML', () => {
  const samples = [
    '\\Gamma(t)=(\\cos t,\\ \\sin t,\\ 0)\\ \\xrightarrow{\\ \\varphi,\\theta\\ }\\ (x,y)',
    '\\Gamma(t)=(\\cos t,\\ \\sin t,\\ a\\,t),\\quad t\\in[0,2\\pi\\cdot 2],\\quad a=0.35',
    '\\Gamma(t)=(\\cos t,\\ \\sin t,\\ \\cos 2t,\\ \\sin 2t)\\n\\mathbf{b}_1=(\\cos\\alpha,0,\\sin\\alpha,0)\\n\\mathbf{b}_2=(0,\\cos\\beta,0,\\sin\\beta)',
    '\\Gamma(t)=\\frac{1}{3}\\big((2+\\cos 3t)\\cos 2t,\\ (2+\\cos 3t)\\sin 2t,\\ \\sin 3t\\big)\\n t\\in[0,2\\pi]',
    '\\gamma(s)=(\\cos s,\\ \\sin s),\\quad \\Gamma(s)=(x(s),y(s),z(s))',
    'x_1^2+x_2^2+x_3^2+x_4^2\\le 1\\ \\cap\\ \\{x_4=h\\}:\\quad r=\\sqrt{1-h^2}',
    '\\sum_{i=1}^{5}x_i^2\\le 1\\ \\cap\\ \\{x_5=h\\}:\\quad r=\\sqrt{1-h^2}',
    '\\gamma_K(u)=c_0+\\sum_{k\\in S}(a_k\\cos 2\\pi k u+b_k\\sin 2\\pi k u)\\n u\\in[0,1),\\quad \\Gamma(u)=(v_1,\\dots,v_K)\\in\\mathbb{R}^{2K}',
    '\\Gamma_v=(x_1,x_2,x_3,x_4)\\in\\{-1,1\\}^4,\\quad 16\\text{ 顶点},\\ 32\\text{ 边}'
  ];
  for (const s of samples) {
    const ml = MF.toMathML(s.split(/\\n/)[0] || s, true);
    assert.ok(ml.length > 40 && ml.indexOf('<math') === 0, '无效输出：' + s.slice(0, 40));
    assert.ok(textOf(ml).length > 0, '空文本：' + s.slice(0, 40));
  }
});


test('\\operatorname{im} 与函数名用 <mo>（正体 + 运算符间距）', () => {
  const im = MF.toMathML('\\operatorname{im} T', false);
  assert.ok(im.indexOf('<mo>im</mo>') >= 0, 'im 应为 mo: ' + im);
  const ker = MF.toMathML('\\ker T', false);
  assert.ok(ker.indexOf('<mo>ker</mo>') >= 0, 'ker 应为 mo: ' + ker);
  const cos = MF.toMathML('\\cos t', false);
  assert.ok(cos.indexOf('<mo>cos</mo>') >= 0);
});

console.log('\nmathfmt 测试：' + passed + ' 通过，' + failed + ' 失败');
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
