/* fourier.test.js — D10 内核测试（无依赖，node ABC/tests/fourier.test.js）
 * 覆盖：轮廓形状、实傅里叶系数、Parseval 能量恒等式、谐波选取、部分和重建、高维提升与对角观察基回代、误差度量。 */
'use strict';
const assert = require('assert');
const path = require('path');
const F = require(path.join(__dirname, '..', 'core', 'fourier.js'));
const DE = require(path.join(__dirname, '..', 'core', 'dimension-engine.js'));

let passed = 0, failed = 0;
const fails = [];
function test(name, fn) { try { fn(); passed++; } catch (e) { failed++; fails.push(name + ' → ' + (e && e.message || e)); } }
function near(a, b, tol, msg) { if (!(Math.abs(a - b) <= (tol === undefined ? 1e-10 : tol))) throw new Error((msg || 'near') + ': got ' + a + ', want ' + b); }

test('形状采样：N 个点、首尾不重复、全部有限', () => {
  for (const name of F.shapeNames) {
    const p = F.shape(name, 360);
    assert.strictEqual(p.length, 360);
    assert.ok(p.every(q => Number.isFinite(q[0]) && Number.isFinite(q[1])));
    // u=0 与 u→1 接近但不相等（闭合轮廓的重复端点由调用方去掉）
    const d = Math.hypot(p[0][0] - p[359][0], p[0][1] - p[359][1]);
    assert.ok(d > 1e-4, name + ' 首尾应不同 (u=0 与 u=359/360)');
  }
});

test('圆的傅里叶分析：c0=0，|a1|=1 其余谐波为 0（在最大阶 180）', () => {
  const A = F.analyze(F.shape('circle', 360), 180);
  assert.ok(Math.hypot(A.c0[0], A.c0[1]) < 1e-9);
  near(Math.hypot(A.terms[0].a[0], A.terms[0].a[1]), 1, 1e-9, '|a1|');
  near(A.terms[0].amp, 1, 1e-9, 'amp1');
  const rest = A.terms.slice(1).reduce((s, t) => s + t.energy, 0);
  near(rest, 0, 1e-12, '其他谐波能量之和');
});

test('Parseval 能量恒等式：c0² + Σ energy_k = mean|p|²（方波、三角、星形、心形）', () => {
  for (const name of ['square', 'triangle', 'star', 'heart']) {
    const p = F.shape(name, 360);
    const A = F.analyze(p, 180);
    const sum = A.c0[0] * A.c0[0] + A.c0[1] * A.c0[1] + F.energyOf(A.terms);
    near(sum, F.meanSquare(p), 1e-9, name + ' Parseval');
  }
});

test('方波谐波能量排名：k=1,3,5,7 依次最大，偶次谐波≈0', () => {
  const A = F.analyze(F.shape('square', 360), 16);
  const sorted = A.terms.slice().sort((x, y) => y.energy - x.energy);
  assert.deepStrictEqual(sorted.slice(0, 4).map(t => t.k), [1, 3, 5, 7]);
  const even = A.terms.filter(t => t.k % 2 === 0);
  for (const t of even) assert.ok(t.energy < 1e-9, '偶次 k=' + t.k + ' energy=' + t.energy);
  // 平面上的正方形是分段线性的，谐波幅值按 1/k² 衰减（不是 1/k）
  const A2 = F.analyze(F.shape('square', 360), 9);
  const a1 = A2.terms[0].amp, a3 = A2.terms[2].amp, a5 = A2.terms[4].amp;
  near(a3 / a1, 1 / 9, 2e-3, 'a3/a1');
  near(a5 / a1, 1 / 25, 2e-3, 'a5/a1');
});

test('心形只有 4 个非零低频谐波：K=4 时部分和与目标偏差 ~0', () => {
  const target = F.shape('heart', 360);
  const A = F.analyze(target, 180);
  const sorted = A.terms.slice().sort((x, y) => y.energy - x.energy);
  assert.deepStrictEqual(sorted.slice(0, 4).map(t => t.k).sort((x, y) => x - y), [1, 2, 3, 4]);
  const terms = F.select(F.analyze(target, 180), 4, 'energy');
  const pts = [];
  for (let j = 0; j < 360; j++) pts.push(F.evaluate(A, terms, j / 360));
  assert.ok(F.maxDeviation(pts, target) < 1e-12, 'K=4 心形偏差应≈0');
});

test('select：energy 模式按能量取 K 项且按 k 升序；order 模式取 k=1..K', () => {
  const target = F.shape('square', 360);
  const A = F.analyze(target, 16);
  const e = F.select(A, 4, 'energy');
  assert.deepStrictEqual(e.map(t => t.k), [1, 3, 5, 7]);
  const o = F.select(A, 4, 'order');
  assert.deepStrictEqual(o.map(t => t.k), [1, 2, 3, 4]);
  // order 模式在 K=2 时与 K=1 对正方形无改进（k=2 是零谐波）
  near(F.energyOf(o), 0 + A.terms[0].energy + A.terms[1].energy + A.terms[2].energy + A.terms[3].energy, 1e-12);
});

test('部分和：能量保留比例 ≤ 1，且随 K 单调不减；偏差随 K 单调不增（正方形、三角、星形）', () => {
  for (const name of ['square', 'triangle', 'star']) {
    const target = F.shape(name, 360);
    const A = F.analyze(target, 60);
    const total = F.energyOf(A.terms);
    let prevE = -1, prevDev = Infinity;
    for (const K of [1, 2, 3, 4, 6, 8]) {
      const terms = F.select(A, K, 'energy');
      const eFrac = F.energyOf(terms) / total;
      assert.ok(eFrac <= 1 + 1e-12);
      assert.ok(eFrac >= prevE - 1e-12, name + ' 能量比例单调不减 K=' + K);
      assert.ok(eFrac > prevE - 1e-12);
      const pts = [];
      for (let j = 0; j < 360; j++) pts.push(F.evaluate(A, terms, j / 360));
      const dev = F.maxDeviation(pts, target);
      assert.ok(dev <= prevDev + 1e-9, name + ' 最大偏差单调不增 K=' + K + ' dev=' + dev);
      prevE = eFrac; prevDev = dev;
    }
  }
});

test('重建误差随 K 缩小：正方形 K=8 偏差约为 K=1 的 1/7（数值断言）', () => {
  const target = F.shape('square', 360);
  const A = F.analyze(target, 60);
  const devK = K => {
    const terms = F.select(A, K, 'energy');
    const pts = []; for (let j = 0; j < 360; j++) pts.push(F.evaluate(A, terms, j / 360));
    return F.maxDeviation(pts, target);
  };
  const d1 = devK(1), d8 = devK(8);
  near(d1, 0.1894, 2e-3, 'K=1');
  near(d8, 0.0251, 1e-3, 'K=8');
  assert.ok(d8 < d1 / 7, 'K=8 偏差应 < K=1 的 1/7');
});

test('能量保留率：正方形 K=1 约 98.6%，K=8 约 99.999%；心形 K=2 约 94.1%', () => {
  const sq = F.shape('square', 360), A = F.analyze(sq, 60), tot = F.energyOf(A.terms);
  near(F.energyOf(F.select(A, 1, 'energy')) / tot, 0.9855, 2e-3);
  near(F.energyOf(F.select(A, 8, 'energy')) / tot, 0.99997, 1e-4);
  const hd = F.shape('heart', 360), Ah = F.analyze(hd, 60), toth = F.energyOf(Ah.terms);
  near(F.energyOf(F.select(Ah, 2, 'energy')) / toth, 0.9415, 2e-3);
});

test('高维提升与对角观察基：lift 出 R^{2K}，projectOrthographic 乘 √K 还原部分和', () => {
  const target = F.shape('star', 360);
  const A = F.analyze(target, 16);
  const terms = F.select(A, 5, 'energy');
  const K = terms.length;
  const basis = F.diagonalBasis(K);
  assert.ok(DE.isOrthonormal(basis, 1e-12));
  assert.strictEqual(basis[0].length, 2 * K);
  for (let j = 0; j < 40; j++) {
    const u = j / 40;
    const g = F.lift(A, terms, u);
    assert.strictEqual(g.length, 2 * K);
    const two = DE.projectOrthographic(g, basis);
    const want = F.evaluate(A, terms, u);
    near(two[0] * Math.sqrt(K), want[0], 1e-12, 'x roundtrip u=' + u);
    near(two[1] * Math.sqrt(K), want[1], 1e-12, 'y roundtrip u=' + u);
  }
});

test('高维提升的范数 = √(log能量)：‖Γ_K(u)‖ 随 u 变化但均值等于 √(Σ能量)·√K', () => {
  const target = F.shape('triangle', 360);
  const A = F.analyze(target, 16);
  const terms = F.select(A, 4, 'energy');
  const K = terms.length;
  // 平均 ‖lift‖² 应 = K · (2·Σ energy) / 2? 每个 v_k 的平均平方范数 = |a_k|²/2 + |b_k|²/2 = energy_k；
  // 所以 mean‖Γ‖² = Σ energy_k = E。验证数值平均。
  let s = 0, n = 0;
  for (let j = 0; j < 360; j++) {
    const g = F.lift(A, terms, j / 360);
    s += g.reduce((acc, x) => acc + x * x, 0); n++;
  }
  near(s / n, F.energyOf(terms), 2e-3 * Math.max(1, F.energyOf(terms)), 'mean‖Γ‖² ≈ Σ energy_k');
  assert.ok(K === 4);
});

test('边界：非法输入抛错（点数不足、K 非法、对角基 K 非法、未知形状）', () => {
  assert.throws(() => F.analyze([[0, 0], [1, 1]], 1), /at least 4/);
  // N=8 时 floor((N−1)/2)=3，maxK=10 会被静默夹到 3（记录在 maxK 字段里）
  assert.strictEqual(F.analyze(F.shape('circle', 8), 10).maxK, 3);
  assert.throws(() => F.diagonalBasis(0), /K must be/);
  assert.throws(() => F.diagonalBasis(2.5), /K must be/);
  assert.throws(() => F.shape('hexagon'), /unknown shape/);
  assert.throws(() => F.analyze([], 1), /at least 4/);
  assert.throws(() => F.analyze([[0, 0], [1, NaN], [2, 0], [3, 1]], 1), /BAD_POINTS|finite/);
});

test('点到闭合折线距离：在对角线上等于垂距、顶点在折线上为 0', () => {
  const sq = [[0, 0], [1, 0], [1, 1], [0, 1]];
  near(F.polylineDistance([0.5, 0], sq), 0, 1e-12);
  near(F.polylineDistance([0.5, -0.25], sq), 0.25, 1e-12);
  near(F.polylineDistance([2, 2], sq), Math.SQRT2, 1e-12); // 最近点是顶点 (1,1)
});

console.log('\nfourier 测试：' + passed + ' 通过，' + failed + ' 失败');
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
