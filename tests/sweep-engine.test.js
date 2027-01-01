/* sweep-engine.test.js — ABC-04 形态生成器内核验收（node ABC/tests/sweep-engine.test.js）
 * 覆盖：标架（旋转最小）、扫掠保形不变量、折叠判据（s·κ>1）、弧长/周长/面积、表达式曲线、错误路径。 */
'use strict';
const path = require('path');
const SW = require(path.join(__dirname, '..', 'core', 'sweep-engine.js'));
const EC = require(path.join(__dirname, '..', 'core', 'expr-curve.js'));

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('PASS ' + name + (extra ? ' | ' + extra : '')); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' | ' + extra : '')); }
}
function near(a, b, t) { return Math.abs(a - b) <= (t === undefined ? 1e-6 : t); }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function nrm(a) { return Math.hypot(a[0], a[1], a[2]); }

/* 1. 标架：正交、单位、与切向正交 */
{
  for (const id of ['line', 'arc', 'helix', 'sbow', 'knot']) {
    const fr = SW.frames(SW.PATHS[id].fn, 24);
    let maxDot = 0, maxLen = 0, maxT = 0;
    for (const f of fr) {
      maxLen = Math.max(maxLen, Math.abs(nrm(f.e1) - 1), Math.abs(nrm(f.e2) - 1));
      maxDot = Math.max(maxDot, Math.abs(dot(f.e1, f.e2)), Math.abs(dot(f.e1, f.t)), Math.abs(dot(f.e2, f.t)));
      maxT = Math.max(maxT, Math.abs(nrm(f.t) - 1));
    }
    ok('标架正交归一 ' + id, maxLen < 1e-9 && maxDot < 1e-9 && maxT < 1e-9, 'len=' + maxLen.toExponential(1) + ' dot=' + maxDot.toExponential(1));
  }
  /* 直线：标架恒定（不扭转） */
  const fl = SW.frames(SW.PATHS.line.fn, 8);
  ok('直线标架恒定', fl.every((f) => near(f.e1[0], fl[0].e1[0], 1e-12) && near(f.e2[1], fl[0].e2[1], 1e-12)));
  /* 螺旋线：旋转最小标架下 e1 不应出现「突然翻转」；相邻帧内积 > 0 */
  const fh = SW.frames(SW.PATHS.helix.fn, 40);
  let minAdj = 2;
  for (let i = 1; i < fh.length; i++) minAdj = Math.min(minAdj, dot(fh[i].e1, fh[i - 1].e1));
  ok('螺旋线相邻帧 e1 连续（内积 > 0）', minAdj > 0.5, minAdj.toFixed(3));
}

/* 2. 扫掠保形不变量：|S(u,v) − γ(v)| = s(v)|C(u)| */
{
  for (const id of ['cylinder', 'torus', 'twisted-col', 'taper', 'helix-tube', 'folded', 'star-sweep']) {
    const cfg = SW.preset(id).cfg;
    const err = SW.shapeInvariant(Object.assign({ nv: 48, nu: 48 }, cfg));
    ok('保形不变量 ' + id, err < 1e-9, err.toExponential(1));
  }
  /* 扭转不改变到路径的距离：同一截面、扭转 0 与 1.3 rad → 径向距离逐点相同 */
  const a = SW.sample({ path: 'line', section: 'ellipse', twist: 0, nv: 10, nu: 20 });
  const b = SW.sample({ path: 'line', section: 'ellipse', twist: 1.3, nv: 10, nu: 20 });
  let mx = 0;
  for (let j = 0; j < 10; j++) for (let i = 0; i < 20; i++) {
    const da = nrm([a.grid[j][i][0], a.grid[j][i][1], 0]);
    const db = nrm([b.grid[j][i][0], b.grid[j][i][1], 0]);
    mx = Math.max(mx, Math.abs(da - db));
  }
  ok('扭转不改径向距离（等距变换）', mx < 1e-12, mx.toExponential(1));
}

/* 3. 圆柱 = 直线 × 圆：半径恒 1、高 1、侧面积 2π、周长 2π */
{
  const sm = SW.sample({ path: 'line', section: 'circle', nv: 2, nu: 512 });
  ok('圆柱面积 2π', near(SW.surfaceArea(sm), 2 * Math.PI, 2e-3), SW.surfaceArea(sm).toFixed(4));
  ok('圆周长 2π', near(SW.perimeter(SW.SECTIONS.circle.fn, 512), 2 * Math.PI, 1e-3));
  ok('直线段长 1', near(SW.arcLength(sm.pathPts), 1, 1e-9));
  let rmax = 0, rmin = 9;
  for (let i = 0; i < 512; i++) {
    const p = sm.grid[0][i]; const r = Math.hypot(p[0], p[1]);
    rmax = Math.max(rmax, r); rmin = Math.min(rmin, r);
  }
  ok('圆柱半径恒 1', near(rmax, 1, 1e-12) && near(rmin, 1, 1e-12));
}

/* 4. 圆环：圆弧（半径 1，半圈）× 圆（半径 1）→ 半圆环面积 = 2π²（一整圈的话 4π²） */
{
  const sm = SW.sample({ path: 'arc', section: 'circle', nv: 64, nu: 128 });
  const A = SW.surfaceArea(sm);
  ok('半圆环面积 ≈ 2π²', near(A, 2 * Math.PI * Math.PI, 0.03), A.toFixed(3) + ' vs ' + (2 * Math.PI * Math.PI).toFixed(3));
  ok('圆弧路径长 ≈ π', near(SW.arcLength(sm.pathPts), Math.PI, 1e-3), SW.arcLength(sm.pathPts).toFixed(4));
}

/* 5. 折叠判据：s·κ 的最大值 > 1 即标记折叠（管道内壁自交的经典条件） */
{
  const f1 = SW.foldCheck(SW.preset('cylinder').cfg);
  ok('圆柱不折叠（κ=0）', f1.folded === false && near(f1.value, 0, 1e-9));
  const f2 = SW.foldCheck(SW.preset('torus').cfg);
  ok('单位圆环 s·κ = 1（临界，不算折叠）', near(f2.value, 1, 1e-3) && f2.folded === false, f2.value.toFixed(3));
  const f3 = SW.foldCheck(SW.preset('folded').cfg);
  ok('folded 预设（s=1.6）判为折叠', f3.folded === true && f3.value > 1.1, f3.value.toFixed(3));
  const f4 = SW.foldCheck({ path: 'arc', section: 'circle', twist: 0, scale: 0.99 });
  ok('s=0.99 不折叠', f4.folded === false);
}

/* 6. 自交粗筛：朴素扫掠（大半径圆管）能被检出；正常圆柱不被误报 */
{
  const clean = SW.selfIntersections({ path: 'line', section: 'circle', nv: 16, nu: 32, eps: 0.08 });
  ok('圆柱无自交候选', clean.count === 0, String(clean.count));
  /* 螺旋管半径设到 0.5：相邻圈间距小 → 出现候选重合 */
  const bad = SW.selfIntersections({ path: 'helix', section: 'circle', twist: 0, scale: 0.95, nv: 64, nu: 32, eps: 0.08 });
  ok('大半径螺旋管检出候选重合', bad.count > 0, String(bad.count) + (bad.truncated ? ' (截断)' : ''));
}

/* 7. 表达式曲线：截面与路径都由受限表达式给出，与内置族一致 */
{
  const sec = EC.section(['cos(2*pi*u)', 'sin(2*pi*u)']);
  let mx = 0;
  for (let i = 0; i < 50; i++) { const a = sec(i / 50), b = SW.SECTIONS.circle.fn(i / 50); mx = Math.max(mx, Math.hypot(a[0] - b[0], a[1] - b[1])); }
  ok('表达式截面 = 内置圆', mx < 1e-12, mx.toExponential(1));
  const pth = EC.path(['cos(2*pi*v)', 'sin(2*pi*v)', 'v']);
  let mp = 0;
  for (let i = 0; i < 30; i++) { const a = pth(i / 30), b = SW.PATHS.helix.fn(i / 30); mp = Math.max(mp, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])); }
  ok('表达式路径 = 内置螺旋线', mp < 1e-12, mp.toExponential(1));
  /* 表达式曲线接进扫掠 */
  const sm = SW.sample({ path: pth, section: sec, twist: 0, scale: 0.4, nv: 24, nu: 24 });
  ok('表达式路径 + 表达式截面可扫掠', sm.grid.length === 24 && sm.grid[0].length === 24);
  /* 非法表达式要报错而不是静默 */
  let threw = false;
  try { EC.section(['cos(t)', 'nope(t)']); } catch (e) { threw = e.code === 'EXPR_CURVE_ERROR' || e.name === 'ExprError' || /unknown function/.test(e.message); }
  ok('未知函数报错', threw);
}

/* 8. 预设一致性 + 错误路径 */
{
  ok('11 个预设可扫掠', SW.PRESETS.length === 11 && SW.PRESETS.every((p) => !!SW.preset(p.id).cfg));
  let threw = false;
  try { SW.sample({ path: 'nope', section: 'circle' }); } catch (e) { threw = e.code === 'BAD_PATH'; }
  ok('未知路径 → BAD_PATH', threw);
  threw = false;
  try { SW.sample({ path: 'line', section: 'nope' }); } catch (e) { threw = e.code === 'BAD_SECTION'; }
  ok('未知截面 → BAD_SECTION', threw);
  threw = false;
  try { SW.frames(SW.PATHS.line.fn, 1); } catch (e) { threw = e.code === 'BAD_SAMPLES'; }
  ok('样本数 < 2 → BAD_SAMPLES', threw);
  ok('sample 返回 grid 维度正确', (() => { const s = SW.sample({ path: 'line', section: 'circle', nv: 12, nu: 8 }); return s.grid.length === 12 && s.grid[0].length === 8; })());
}


/* 9. 标架模式：Frenet 在拐点翻转，RMF 不翻转（这是「为什么用旋转最小标架」的数值证据） */
{
  const path = SW.PATHS.sbow.fn;
  function minAdj(fr) {
    let m = 2;
    for (let i = 1; i < fr.length; i++) {
      const d = fr[i].e1[0] * fr[i - 1].e1[0] + fr[i].e1[1] * fr[i - 1].e1[1] + fr[i].e1[2] * fr[i - 1].e1[2];
      m = Math.min(m, d);
    }
    return m;
  }
  const r = SW.frames(path, 80, 'rmf'), f = SW.frames(path, 80, 'frenet'), x = SW.frames(path, 80, 'fixed', [0, 0, 1]);
  ok('RMF 相邻帧不翻转（min dot > 0.9）', minAdj(r) > 0.9, minAdj(r).toFixed(3));
  ok('Frenet 在拐点翻转（min dot ≈ −1）', minAdj(f) < -0.9, minAdj(f).toFixed(3));
  ok('固定向量标架不翻转', minAdj(x) > 0.9, minAdj(x).toFixed(3));
  /* 三种标架下保形不变量都是 0（标架只改变姿态，不改变到路径的距离） */
  for (const m of ['rmf', 'frenet', 'fixed']) {
    const cfg = { path: 'helix', section: 'circle', twist: 0, scale: 0.35, frameMode: m, nv: 32, nu: 24 };
    const sm = SW.sample(cfg);
    ok('标架 ' + m + ' 下保形不变量仍为 0', SW.shapeInvariant(cfg, sm) < 1e-9, SW.shapeInvariant(cfg, sm).toExponential(1));
  }
}

/* 10. 曲线实验室接入：7 个截面 + 5 个路径可扫掠，曲线族本身闭合/不闭合如实标注 */
{
  const keys = Object.keys(SW.LAB_SECTIONS), pk = Object.keys(SW.LAB_PATHS);
  ok('接入 7 个曲线实验室截面', keys.length === 7, keys.join(','));
  ok('接入 5 个曲线实验室路径', pk.length === 5, pk.join(','));
  /* 每个新截面扫掠后保形不变量为 0（在各自缩放下） */
  for (const k of keys) {
    const cfg = { path: 'line', section: k, twist: 0, scale: 0.3, nv: 8, nu: 32 };
    const sm = SW.sample(cfg);
    const err = SW.shapeInvariant(cfg, sm);
    ok('截面 ' + k + ' 保形不变量 = 0', err < 1e-9, err.toExponential(1));
  }
  /* 新预设无形状错误；cusp-cycloid 故意折叠（κ→∞） */
  ok('cusp-cycloid 判为折叠（摆线尖点 κ→∞）', SW.foldCheck(SW.preset('cusp-cycloid').cfg).folded === true);
  ok('heart-tube 不折叠', SW.foldCheck(SW.preset('heart-tube').cfg).folded === false);
  ok('rose-tube 不折叠', SW.foldCheck(SW.preset('rose-tube').cfg).folded === false);
  ok('catenary-sweep 不折叠', SW.foldCheck(SW.preset('catenary-sweep').cfg).folded === false);
}

console.log('\n' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
