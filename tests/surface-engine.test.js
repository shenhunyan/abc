/* surface-engine.test.js — ABC-04 曲面内核数值验收（node ABC/tests/surface-engine.test.js）
 * 无 DOM：直接 require ../core/surface-engine.js。
 * 每组都覆盖一件数学事实：分类（Sylvester 惯性指数）、截面（圆/椭圆/双曲线/两条直线/点/空集）、线框残差、公式文本。 */
'use strict';
const path = require('path');
const SE = require(path.join(__dirname, '..', 'core', 'surface-engine.js'));

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('PASS ' + name + (extra ? ' | ' + extra : '')); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' | ' + extra : '')); }
}
function near(a, b, t) { return Math.abs(a - b) <= (t === undefined ? 1e-9 : t); }
function preset(id) { return SE.preset(id).params; }

/* 1. 9 个预设的分类 */
{
  const exp = {
    sphere: 'ellipsoid', ellipsoid: 'ellipsoid', one: 'one-sheet', cone: 'cone', two: 'two-sheet',
    cyl: 'elliptic-cylinder', parab: 'elliptic-paraboloid', saddle: 'hyperbolic-paraboloid', gauss: 'gaussian'
  };
  for (const id of Object.keys(exp)) {
    const c = SE.classify(preset(id));
    ok('分类 ' + id + ' → ' + exp[id], c.kind === exp[id], c.zh);
  }
}

/* 2. Sylvester 惯性定理：同一套 s 换 λ 的符号，分类由 (p,q) 与 λ 的符号共同决定 */
{
  const s = [1, 1, -1];
  const c = (lam) => SE.classify({ family: 'quadric', a: 1, b: 1, c: 1, s: s, lambda: lam }).kind;
  ok('s=(1,1,−1)：λ>0 → 单叶', c(0.5) === 'one-sheet');
  ok('s=(1,1,−1)：λ=0 → 锥面', c(0) === 'cone');
  ok('s=(1,1,−1)：λ<0 → 双叶', c(-0.5) === 'two-sheet');
  const s2 = [1, 1, 1];
  const c2 = (lam) => SE.classify({ family: 'quadric', a: 1, b: 1, c: 1, s: s2, lambda: lam }).kind;
  ok('s=(1,1,1)：λ>0 → 椭球面', c2(0.5) === 'ellipsoid');
  ok('s=(1,1,1)：λ=0 → 点（退化）', c2(0) === 'point');
  ok('s=(1,1,1)：λ<0 → 空集', c2(-0.5) === 'empty');
  const s3 = [1, -1, -1];
  ok('s=(1,−1,−1)：λ<0 按符号换向后 → 单叶', SE.classify({ family: 'quadric', a: 1, b: 1, c: 1, s: s3, lambda: -0.5 }).kind === 'one-sheet');
  ok('s=(1,−1,−1)：λ>0 → 双叶', SE.classify({ family: 'quadric', a: 1, b: 1, c: 1, s: s3, lambda: 0.5 }).kind === 'two-sheet');
  /* 惯性指数本身不随 λ 变 */
  const c4 = SE.classify({ family: 'quadric', a: 1, b: 1, c: 1, s: s, lambda: 0.5 });
  ok('惯性指数 (p,q) = (2,1)', c4.p === 2 && c4.q === 1);

  /* 整体乘 −1 不改变点集：s → −s，λ → −λ 分类相同 */
  for (const lam of [0.5, -0.5, 0]) {
    const a = SE.classify({ family: 'quadric', a: 1, b: 1, c: 1, s: [1, 1, -1], lambda: lam }).kind;
    const b = SE.classify({ family: 'quadric', a: 1, b: 1, c: 1, s: [-1, -1, 1], lambda: -lam }).kind;
    ok('整体乘 −1 分类不变（λ=' + lam + '）', a === b, a + ' vs ' + b);
  }
}

/* 3. 水平截面：与手算公式一致 */
{
  let s = SE.slice(preset('sphere'), 0.3);
  ok('球面 z=0.3 → 圆 r=√0.91', s.kind === 'ellipse' && near(s.a, Math.sqrt(1 - 0.09)) && near(s.b, Math.sqrt(1 - 0.09)));
  s = SE.slice(preset('cyl'), 0);
  ok('椭圆柱面 z=0 → 椭圆 a=1, b=0.7', s.kind === 'ellipse' && near(s.a, 1) && near(s.b, 0.7));
  ok('椭圆柱面 z=H+0.1 → 空集', SE.slice(preset('cyl'), 1.3).kind === 'empty');
  s = SE.slice(preset('parab'), 0.6);
  ok('椭圆抛物面 z=0.6 → 椭圆 a=a0√0.6, b=b0√0.6（a0=1, b0=1.4）', s.kind === 'ellipse' && near(s.a, preset('parab').a * Math.sqrt(0.6)) && near(s.b, preset('parab').b * Math.sqrt(0.6)));
  s = SE.slice(preset('saddle'), 0.4);
  ok('双曲抛物面 z=0.4 → 双曲线（实轴沿 x，a=b=√0.4）', s.kind === 'hyperbola' && s.along === 'x' && near(s.a, Math.sqrt(0.4)) && near(s.b, Math.sqrt(0.4)));
  ok('双曲抛物面 z=0 → 两条直线（退化）', SE.slice(preset('saddle'), 0).kind === 'lines');
  s = SE.slice(preset('saddle'), -0.4);
  ok('双曲抛物面 z=−0.4 → 双曲线（实轴沿 y）', s.kind === 'hyperbola' && s.along === 'y');
  /* 单叶双曲面：始终是椭圆；λ=0.5 时 z=0 半径 √0.5，|z| 增大半径变大 */
  s = SE.slice(preset('one'), 0);
  ok('单叶双曲面 z=0 → 圆 r=√0.5', s.kind === 'ellipse' && near(s.a, Math.SQRT1_2));
  const r1 = SE.slice(preset('one'), 1).a, r2 = SE.slice(preset('one'), 1.5).a;
  ok('单叶双曲面：|z| 增大半径变大（r1<r2）', r1 < r2);
  /* 双叶双曲面：|z| 小于阈值时无截线，等于阈值一个点，大于阈值是圆 */
  ok('双叶 |z|=0.5 → 空集', SE.slice(preset('two'), 0.5).kind === 'empty');
  ok('双叶 |z|=√0.5 → 一个点', SE.slice(preset('two'), Math.sqrt(0.5)).kind === 'point');
  s = SE.slice(preset('two'), 1);
  ok('双叶 z=1 → 圆 r=√0.5', s.kind === 'ellipse' && near(s.a, Math.SQRT1_2));
  /* 锥面：顶点处退化 */
  ok('锥面 z=0 → 一个点（顶点）', SE.slice(preset('cone'), 0).kind === 'point');
  s = SE.slice(preset('cone'), 0.5);
  ok('锥面 z=0.5 → 圆 r=0.5', s.kind === 'ellipse' && near(s.a, 0.5));
  /* 高斯：等密度线是椭圆 (x/σx)²+(y/σy)² = 2ln(A/h) */
  s = SE.slice(preset('gauss'), 0.4);
  const t = 2 * Math.log(preset('gauss').A / 0.4);
  ok('高斯 z=0.4 → 椭圆 a=σx√t, b=σy√t', s.kind === 'ellipse' && near(s.a, preset('gauss').sx * Math.sqrt(t)) && near(s.b, preset('gauss').sy * Math.sqrt(t)));
  ok('高斯 z=A → 一个点（峰顶）', SE.slice(preset('gauss'), preset('gauss').A).kind === 'point');
  ok('高斯 z>A → 空集', SE.slice(preset('gauss'), preset('gauss').A + 0.1).kind === 'empty');
  ok('高斯 z→0 以下（h≤0）→ 空集', SE.slice(preset('gauss'), 0).kind === 'empty');
}

/* 4. 线框：所有采样点都在曲面上（|F| < 1e-9），且线与线之间不空 */
{
  for (const id of ['sphere', 'ellipsoid', 'one', 'cone', 'two', 'cyl', 'parab', 'saddle', 'gauss']) {
    const p = preset(id);
    const w = SE.wireframe(p, { h: SE.preset(id).h });
    let maxR = 0, n = 0;
    for (const ln of w.lines) for (const pt of ln) { maxR = Math.max(maxR, Math.abs(SE.evaluate(p, pt[0], pt[1], pt[2]))); n++; }
    ok('线框残差 ' + id, n > 20 && maxR < 1e-9, 'pts=' + n + ' max=' + maxR.toExponential(2));
    ok('线框含环与经线 ' + id, w.rings.length > 0 || w.meridians.length > 0);
  }
  /* 单叶双曲面：h=0 时高亮截面环存在且半径 = √0.5 */
  const w = SE.wireframe(preset('one'), { h: 0 });
  ok('单叶 h=0 有高亮截面环', !!w.sliceRing && w.sliceRing.length > 10);
  const rr = Math.hypot(w.sliceRing[0][0], w.sliceRing[0][1]);
  ok('高亮环半径 √0.5', near(rr, Math.SQRT1_2), rr.toFixed(6));
  /* 双叶：h=0 时有截面环吗？没有（截面为空） */
  const w2 = SE.wireframe(preset('two'), { h: 0 });
  ok('双叶 h=0 无截面环（空集不画）', !w2.sliceRing);
  /* 锥面 h=0：截面是一个点，不是环 */
  const w3 = SE.wireframe(preset('cone'), { h: 0 });
  ok('锥面 h=0 无截面环（退化点）', !w3.sliceRing);
}

/* 5. slicePoints：椭圆闭合环、双曲线两支、直线两条、点与空集 */
{
  const sp = SE.slicePoints(preset('sphere'), 0, { samples: 32 });
  ok('slicePoints 椭圆 → 1 条闭合环 33 点', sp.lines.length === 1 && sp.lines[0].length === 33);
  const last = sp.lines[0][sp.lines[0].length - 1], first = sp.lines[0][0];
  ok('环首尾闭合', near(last[0], first[0]) && near(last[1], first[1]));
  const sh = SE.slicePoints(preset('saddle'), 0.4, { samples: 48 });
  ok('slicePoints 双曲线 → 两支', sh.lines.length === 2 && sh.lines[0].length === 25);
  const sz = SE.slicePoints(preset('saddle'), 0, { samples: 16, extent: 2 });
  ok('slicePoints 两条直线', sz.lines.length === 2 && sz.kind === 'lines');
  const em = SE.slicePoints(preset('two'), 0, {});
  ok('slicePoints 空集 → 无线', em.lines.length === 0 && em.kind === 'empty');
  const pt = SE.slicePoints(preset('cone'), 0, {});
  ok('slicePoints 点 → 1 条 1 点', pt.lines.length === 1 && pt.lines[0].length === 1);
}

/* 6. 公式文本 */
{
  ok('latex 球面族', SE.latex(preset('sphere')).indexOf('\\frac{x^2}{a^2}') === 0);
  ok('latex 单叶含负号', SE.latex(preset('one')).indexOf('-\\frac{z^2}{c^2}') >= 0);
  ok('latex 马鞍面含减号', SE.latex(preset('saddle')).indexOf('-') >= 0);
  ok('latex 高斯含 exp', SE.latex(preset('gauss')).indexOf('\\exp') >= 0);
  const sl = SE.sliceLatex(preset('sphere'), 0.3);
  ok('sliceLatex 椭圆', sl.indexOf('=1') > 0 && sl.indexOf('\\frac{x^2}') === 0, sl);
  ok('sliceLatex 空集 → \\emptyset', SE.sliceLatex(preset('two'), 0) === '\\emptyset');
}

/* 7. 错误路径：非法参数抛带 code 的 Error */
{
  function throws(fn, code) {
    try { fn(); return false; } catch (e) { return e.code === code; }
  }
  ok('未知族 → BAD_FAMILY', throws(() => SE.normalize({ family: 'x' }), 'BAD_FAMILY'));
  ok('半轴非正 → BAD_PARAMS', throws(() => SE.normalize({ family: 'quadric', a: -1, b: 1, c: 1, s: [1, 1, 1] }), 'BAD_PARAMS'));
  ok('符号非 ±1 → BAD_PARAMS', throws(() => SE.normalize({ family: 'quadric', a: 1, b: 1, c: 1, s: [2, 1, 1] }), 'BAD_PARAMS'));
  ok('未知预设 → BAD_PRESET', throws(() => SE.preset('nope'), 'BAD_PRESET'));
  ok('h 非数 → BAD_H', throws(() => SE.slice(preset('sphere'), NaN), 'BAD_H'));
  ok('normalize 不修改入参', (() => { const p = { family: 'parab', a: 1, b: 2 }; SE.normalize(p); return p.Z === undefined; })());
}

console.log('\n' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
