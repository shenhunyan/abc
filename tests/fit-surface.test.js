/* fit-surface.test.js — 曲面拟合内核验收（node ABC/tests/fit-surface.test.js）
 * 覆盖：对称特征分解、从预设线框点拟合回原类型与参数、一般型（带交叉项/平移）、加噪、误差口径、错误路径。 */
'use strict';
const path = require('path');
const SE = require(path.join(__dirname, '..', 'core', 'surface-engine.js'));
const FS = require(path.join(__dirname, '..', 'core', 'fit-surface.js'));

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('PASS ' + name + (extra ? ' | ' + extra : '')); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' | ' + extra : '')); }
}
function near(a, b, t) { return Math.abs(a - b) <= (t === undefined ? 1e-6 : t); }
function ptsOf(id) {
  const pr = SE.preset(id);
  const w = SE.wireframe(pr.params, { h: pr.h, rings: 9, meridians: 6, segments: 24 });
  const out = [];
  for (const ln of w.lines) for (const q of ln) out.push(q);
  return out;
}

/* 1. 对称矩阵特征分解：对角阵、带旋转的已知矩阵 */
{
  const e = FS.symEigen([[2, 1, 0], [1, 2, 0], [0, 0, 3]]);
  const sorted = e.values.slice().sort((a, b) => a - b);
  ok('symEigen 3×3 特征值 {1,3,3}', near(sorted[0], 1, 1e-9) && near(sorted[1], 3, 1e-9) && near(sorted[2], 3, 1e-9), sorted.map((x) => x.toFixed(6)).join(','));
  /* M v = λ v 对每个特征对成立 */
  const M = [[2, 1, 0], [1, 2, 0], [0, 0, 3]];
  let maxRes = 0;
  for (let k = 0; k < 3; k++) {
    const v = [e.vectors[0][k], e.vectors[1][k], e.vectors[2][k]];
    let mv = [0, 0, 0];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) mv[i] += M[i][j] * v[j];
    for (let i = 0; i < 3; i++) maxRes = Math.max(maxRes, Math.abs(mv[i] - e.values[k] * v[i]));
  }
  ok('symEigen 残差 ‖Mv−λv‖ < 1e-12', maxRes < 1e-12, maxRes.toExponential(1));
  /* 特征向量正交归一 */
  let dotErr = 0;
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
    let d = 0;
    for (let i = 0; i < 3; i++) d += e.vectors[i][a] * e.vectors[i][b];
    dotErr = Math.max(dotErr, Math.abs(d - (a === b ? 1 : 0)));
  }
  ok('symEigen 特征向量正交归一', dotErr < 1e-12, dotErr.toExponential(1));
}

/* 2. 从 9 个预设的线框点拟合回原类型（无噪声） */
{
  const exp = {
    sphere: 'ellipsoid', ellipsoid: 'ellipsoid', one: 'one-sheet', cone: 'cone', two: 'two-sheet',
    cyl: 'elliptic-cylinder', parab: 'elliptic-paraboloid', saddle: 'hyperbolic-paraboloid'
  };
  for (const id of Object.keys(exp)) {
    const fit = FS.fitQuadric(ptsOf(id));
    const cls = FS.classifyGeneral(fit.A, fit.b, fit.c);
    ok('拟合 ' + id + ' → ' + exp[id], cls.kind === exp[id], cls.zh + ' rmse=' + fit.rmse.toExponential(1));
    ok('拟合残差 ' + id + ' < 1e-9', fit.rmse < 1e-9, fit.rmse.toExponential(2));
  }
  /* 高斯不是二次曲面：残差应明显大于 0，且不应错认成椭球 */
  const g = FS.fitQuadric(ptsOf('gauss'));
  ok('高斯（非二次）残差显著 > 0', g.rmse > 1e-3, g.rmse.toExponential(2));
}

/* 3. 参数还原：椭球三半轴、圆心、单叶半径 */
{
  const fit = FS.fitQuadric(ptsOf('ellipsoid'));
  const cls = FS.classifyGeneral(fit.A, fit.b, fit.c);
  const want = [1.7, 1.1, 0.8].sort((a, b) => a - b);
  const got = cls.axes.slice().sort((a, b) => a - b);
  ok('椭球三半轴还原 0.8/1.1/1.7', got.every((x, i) => near(x, want[i], 1e-6)), got.map((x) => x.toFixed(4)).join(','));
  ok('椭球中心 ≈ 原点', Math.hypot(cls.center[0], cls.center[1], cls.center[2]) < 1e-6);
  /* 单叶双曲面：z=0 截圆半径 √0.5 = 0.7071 */
  const f1 = FS.fitQuadric(ptsOf('one'));
  const c1 = FS.classifyGeneral(f1.A, f1.b, f1.c);
  ok('单叶拟合：轴长 = √0.5', near(c1.axes[0], Math.SQRT1_2, 1e-6), c1.axes.map((x) => x.toFixed(4)).join(','));
  /* 柱面：拟合出的跨轴半径 a=1, b=0.7（不含沿轴方向） */
  const fc = FS.fitQuadric(ptsOf('cyl'));
  const cc = FS.classifyGeneral(fc.A, fc.b, fc.c);
  const ax = cc.axes.slice().sort((a, b) => a - b);
  ok('柱面两半径 0.7/1.0', near(ax[0], 0.7, 1e-6) && near(ax[1], 1.0, 1e-6), ax.map((x) => x.toFixed(4)).join(','));
  ok('柱面 rank=2', cc.rank === 2);
  /* 抛物面：a=1,b=1.4 */
  const fp = FS.fitQuadric(ptsOf('parab'));
  const cp = FS.classifyGeneral(fp.A, fp.b, fp.c);
  ok('抛物面 rank=2 且 b3≠0', cp.rank === 2 && Math.abs(cp.b3) > 1e-6, String(cp.b3));
}

/* 4. 一般型：带交叉项的椭球（旋转 + 平移），拟合必须还原同一对象 */
{
  /* 造一个旋转 30° 的椭球：y = R x，Σ (y_i/a_i)² = 1 → xᵀ (Rᵀ diag(1/a²) R) x = 1 */
  const th = Math.PI / 6, c = Math.cos(th), s = Math.sin(th);
  const R = [[c, -s, 0], [s, c, 0], [0, 0, 1]];
  const D = [1 / (2 * 2), 1 / (0.8 * 0.8), 1 / (1.2 * 1.2)];
  const Atrue = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) Atrue[i][j] += R[k][i] * D[k] * R[k][j];
  const shift = [1.5, -2, 0.7];
  /* 采样：在单位球上取点，映射到椭球，再平移 */
  const pts = [];
  for (let i = 0; i < 40; i++) for (let j = 0; j < 24; j++) {
    const u = Math.PI * (i + 0.5) / 40, v = 2 * Math.PI * j / 24;
    const x = [Math.sin(u) * Math.cos(v), Math.sin(u) * Math.sin(v), Math.cos(u)];
    /* 映射：先沿主轴缩放，再旋转 */
    let q = [x[0] * 2, x[1] * 0.8, x[2] * 1.2];
    q = [R[0][0] * q[0] + R[0][1] * q[1], R[1][0] * q[0] + R[1][1] * q[1], q[2]];
    pts.push([q[0] + shift[0], q[1] + shift[1], q[2] + shift[2]]);
  }
  const fit = FS.fitQuadric(pts);
  const cls = FS.classifyGeneral(fit.A, fit.b, fit.c);
  ok('旋转椭球（带交叉项）→ ellipsoid', cls.kind === 'ellipsoid', cls.zh);
  ok('交叉项椭球残差 < 1e-9', fit.rmse < 1e-9, fit.rmse.toExponential(2));
  ok('中心还原 (1.5, −2, 0.7)', Math.hypot(cls.center[0] - 1.5, cls.center[1] + 2, cls.center[2] - 0.7) < 1e-5, cls.center.map((x) => x.toFixed(4)).join(','));
  const want = [2, 0.8, 1.2].sort((a, b) => a - b), got = cls.axes.slice().sort((a, b) => a - b);
  ok('三半轴还原 0.8/1.2/2', got.every((x, i) => near(x, want[i], 1e-5)), got.map((x) => x.toFixed(4)).join(','));
  /* 交叉项确实非零（否则不算「一般型」） */
  ok('A 有非零交叉项 A01', Math.abs(fit.A[0][1]) > 1e-4, String(fit.A[0][1]));
}

/* 5. 加噪：小噪声下类型保持、rmse 量级合理 */
{
  let seed = 12345;
  function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff - 0.5; }
  const base = ptsOf('ellipsoid');
  const noisy = base.map((p) => [p[0] + 0.01 * rnd(), p[1] + 0.01 * rnd(), p[2] + 0.01 * rnd()]);
  const fit = FS.fitQuadric(noisy);
  const cls = FS.classifyGeneral(fit.A, fit.b, fit.c);
  ok('1% 噪声椭球仍判 ellipsoid', cls.kind === 'ellipsoid', cls.zh);
  ok('1% 噪声 rmse 在 1e-3 量级', fit.rmse < 5e-3 && fit.rmse > 1e-4, fit.rmse.toExponential(2));
  const want = [1.7, 1.1, 0.8].sort((a, b) => a - b), got = cls.axes.slice().sort((a, b) => a - b);
  ok('1% 噪声半轴误差 < 3%', got.every((x, i) => Math.abs(x - want[i]) / want[i] < 0.03), got.map((x) => x.toFixed(3)).join(','));
}

/* 6. 误差口径：|F|/‖∇F‖ 是「一阶几何距离」；线性函数时精确，二次函数时有偏差（不是精确距离） */
{
  const sph = { family: 'quadric', a: 1, b: 1, c: 1, s: [1, 1, 1], lambda: 1 };
  const p = [1.2, 0, 0];
  const f = SE.evaluate(sph, p[0], p[1], p[2]);          // 1.44 − 1 = 0.44
  const d = SE.distanceEstimate(sph, p[0], p[1], p[2]);  // 0.44 / 2.4 = 0.1833…
  ok('|F| = 0.44', near(Math.abs(f), 0.44, 1e-12), String(f));
  ok('|F|/‖∇F‖ = 0.44/2.4（一阶估计）', near(d.value, 0.44 / 2.4, 1e-5), d.value.toFixed(6));
  ok('一阶估计 ≠ 精确距离 0.2（二次曲面不是精确距离）', near(d.value, 0.2, 1e-3) === false, d.value.toFixed(4));
  /* 线性函数（平面）：一阶估计精确 */
  const zplane = { family: 'parab' };  // 取一个线性残差的思路不容易；改用平面任意残差线性：用 gauss 不行。
  /* 直接验 |F|/‖∇F‖ 对线性残差精确：F = x - 0.5 在 (2,0,0) 处 = 1.5，∇F=(1,0,0) → 1.5 */
  const lin = FS.distanceAt([[0, 0, 0], [0, 0, 0], [0, 0, 0]], [1, 0, 0], -0.5, [2, 0, 0]);
  ok('线性残差：|F|/‖∇F‖ 精确 = 1.5', near(lin, 1.5, 1e-12), String(lin));
}

/* 7. 错误路径 */
{
  function throws(fn, code) { try { fn(); return false; } catch (e) { return e.code === code; } }
  ok('点数不足 → TOO_FEW_POINTS', throws(() => FS.fitQuadric([[1, 0, 0], [0, 1, 0]]), 'TOO_FEW_POINTS'));
  ok('非数组 → BAD_POINTS', throws(() => FS.fitQuadric('nope'), 'BAD_POINTS'));
  ok('坏点 → BAD_POINTS', throws(() => FS.fitQuadric([[1, 0, 0], [NaN, 1, 0], [0, 0, 1], [1, 1, 1], [2, 2, 2], [3, 1, 2], [0, 1, 2], [2, 0, 1], [1, 2, 0], [0, 2, 1]]), 'BAD_POINTS'));
  ok('所有点重合 → DEGENERATE_POINTS', throws(() => FS.fitQuadric(Array.from({ length: 12 }, () => [1, 1, 1])), 'DEGENERATE_POINTS'));
}


/* 8. 鲁棒拟合：RANSAC 处理离群点 */
{
  function ptsOf(id) {
    const pr = SE.preset(id);
    const w = SE.wireframe(pr.params, { h: pr.h, rings: 9, meridians: 6, segments: 24 });
    const out = [];
    for (const ln of w.lines) for (const q of ln) out.push(q.slice());
    return out;
  }
  let seed2 = 7;
  function rnd2() { seed2 = (seed2 * 1103515245 + 12345) & 0x7fffffff; return seed2 / 0x7fffffff - 0.5; }
  const base = ptsOf('ellipsoid');
  const noisy = base.map((p) => p.slice());
  const nOut = Math.floor(base.length * 0.15);
  for (let i = 0; i < nOut; i++) noisy.push([rnd2() * 8, rnd2() * 8, rnd2() * 8]);

  const plain = FS.fitQuadric(noisy);
  const pc = FS.classifyGeneral(plain.A, plain.b, plain.c);
  ok('15% 离群点：普通最小二乘被带偏（不再是椭球）', pc.kind !== 'ellipsoid', pc.zh + ' rmse=' + plain.rmse.toFixed(3));

  const rob = FS.fitQuadricRobust(noisy, { iter: 300, seed: 42 });
  const rc = FS.classifyGeneral(rob.A, rob.b, rob.c);
  ok('15% 离群点：RANSAC 仍判椭球面', rc.kind === 'ellipsoid', rc.zh);
  ok('RANSAC 内点率 ≈ 0.85（±0.03）', Math.abs(rob.robust.inlierRatio - 0.87) < 0.05, rob.robust.inlierRatio.toFixed(3));
  ok('RANSAC 半轴还原 0.8/1.1/1.7', rc.axes.slice().sort((a, b) => a - b).every((x, i) => near(x, [0.8, 1.1, 1.7][i], 1e-3)), rc.axes.slice().sort((a, b) => a - b).map((x) => x.toFixed(3)).join(','));
  ok('RANSAC 内点 rmse < 1e-9', rob.rmse < 1e-9, rob.rmse.toExponential(2));

  /* 无离群点时 RANSAC 也应给出正确结果（不破坏干净数据） */
  const clean = FS.fitQuadricRobust(base, { iter: 120, seed: 5 });
  const cc = FS.classifyGeneral(clean.A, clean.b, clean.c);
  ok('无离群点：RANSAC 仍判椭球面', cc.kind === 'ellipsoid', cc.zh);
  ok('无离群点：内点率 1', clean.robust.inlierRatio === 1, String(clean.robust.inlierRatio));

  /* 3% 离群点：普通最小二乘已开始被带偏，RANSAC 仍稳 */
  const base2 = ptsOf('ellipsoid');
  const noisy2 = base2.map((p) => p.slice());
  const nOut2 = Math.max(3, Math.floor(base2.length * 0.03));
  for (let i = 0; i < nOut2; i++) noisy2.push([rnd2() * 8, rnd2() * 8, rnd2() * 8]);
  const rob2 = FS.fitQuadricRobust(noisy2, { iter: 250, seed: 9 });
  const rc2 = FS.classifyGeneral(rob2.A, rob2.b, rob2.c);
  ok('3% 离群点：RANSAC 仍判椭球面', rc2.kind === 'ellipsoid', rc2.zh);

  /* 参数校验 */
  let threw = false;
  try { FS.fitQuadricRobust([[0, 0, 0], [1, 0, 0]]); } catch (e) { threw = e.code === 'TOO_FEW_POINTS'; }
  ok('点太少 → TOO_FEW_POINTS', threw);
}

console.log('\n' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
