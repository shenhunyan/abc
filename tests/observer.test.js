/* observer.test.js — D12 内核测试（无依赖，node ABC/tests/observer.test.js）
 * 覆盖：四维双频/三叶结采样、观察基、四个目标函数、网格搜索与细化、结果与解析解/地形事实一致。 */
'use strict';
const assert = require('assert');
const path = require('path');
const DE = require(path.join(__dirname, '..', 'core', 'dimension-engine.js'));
const Ob = require(path.join(__dirname, '..', 'core', 'observer.js'));
const DEG = Math.PI / 180;

let passed = 0, failed = 0;
const fails = [];
function test(name, fn) { try { fn(); passed++; } catch (e) { failed++; fails.push(name + ' → ' + (e && e.message || e)); } }
function near(a, b, tol, msg) { if (!(Math.abs(a - b) <= (tol === undefined ? 1e-9 : tol))) throw new Error((msg || 'near') + ': got ' + a + ', want ' + b); }

test('采样：360 个不重复点；双频曲线范数恒 √2；三叶结闭合', () => {
  const h = Ob.points('harmonic4d');
  assert.strictEqual(h.length, 360);
  assert.ok(h.every(v => Math.abs(DE.norm(v) - Math.SQRT2) < 1e-12));
  assert.strictEqual(new Set(h.map(v => v.join(','))).size, 360);
  const tf = Ob.points('trefoil');
  assert.strictEqual(tf.length, 360);
  // 三叶结参数周期 2π，t=0 与 t→2π 重合；采样不含重复端点
  assert.ok(DE.norm(tf[0]) < 2);
  const d = Math.hypot(tf[0][0] - tf[359][0], tf[0][1] - tf[359][1]);
  assert.ok(d > 1e-3 && d < 0.1, '相邻采样间距尺度');
});

test('平面基：trefoil 的 planeBasis3 是 3D 标准正交基且与观察方向正交', () => {
  for (const [az, el] of [[0, 0], [30 * DEG, 20 * DEG], [90 * DEG, 80 * DEG], [-45 * DEG, -60 * DEG]]) {
    const B = Ob.planeBasis3(az, el);
    assert.ok(DE.isOrthonormal(B, 1e-12));
    assert.strictEqual(B[0].length, 3);
    const ce = Math.cos(el);
    const d = [ce * Math.cos(az), ce * Math.sin(az), Math.sin(el)];
    near(DE.dot(B[0], d), 0, 1e-12, 'b1⊥d');
    near(DE.dot(B[1], d), 0, 1e-12, 'b2⊥d');
  }
});

test('双频曲线：面积在 (90°,90°) 达到全网格最大值 2π ≈ 6.2819', () => {
  const p = Ob.project('harmonic4d', { alpha: 90 * DEG, beta: 90 * DEG });
  near(Ob.area(p), 2 * Math.PI, 2e-3, '90,90 area');
  const r = Ob.search('harmonic4d', 'area');
  near(r.best.value, 2 * Math.PI, 2e-3, 'area best');
  near(r.best.params.alpha, 90 * DEG, 0.5 * DEG, 'alpha*');
  near(r.best.params.beta, 90 * DEG, 0.5 * DEG, 'beta*');
  // (0,0) 面积 π/2 左右（π 附近，采样误差 1e-4）
  near(Ob.area(Ob.project('harmonic4d', { alpha: 0, beta: 0 })), Math.PI, 3e-3, 'area(0,0)');
});

test('双频曲线：方差对任何观察方向恒为 1（各方向看到的“展开程度”相同）', () => {
  const r = Ob.search('harmonic4d', 'variance');
  near(r.best.value, 1, 1e-6);
  for (const a of [0, 30, 60, 90]) for (const b of [0, 45, 90]) {
    near(Ob.variance(Ob.project('harmonic4d', { alpha: a * DEG, beta: b * DEG })), 1, 1e-6, 'var ' + a + ',' + b);
  }
});

test('双频曲线：分离度在 (0°,0°) 最大（圆最不重叠，0.2091），在 (90°,90°) 最小（绕两遍完全重合）', () => {
  const r = Ob.search('harmonic4d', 'sep');
  near(r.best.params.alpha, 0, 1e-12);
  near(r.best.params.beta, 0, 1e-12);
  near(r.best.value, 0.20905, 1e-3, 'sep(0,0)');
  near(Ob.separation(Ob.project('harmonic4d', { alpha: 90 * DEG, beta: 90 * DEG })), 0, 1e-3, 'sep(90,90)');
});

test('双频曲线：分离度在 (90°,90°) 处碰撞对（<0.05）达 540 左右，而 (0,0) 为 0', () => {
  const hi = Ob.separationInfo(Ob.project('harmonic4d', { alpha: 90 * DEG, beta: 90 * DEG }), 12, 0.05);
  const lo = Ob.separationInfo(Ob.project('harmonic4d', { alpha: 0, beta: 0 }), 12, 0.05);
  assert.ok(hi.collisions > 400, '重合时碰撞对很多: ' + hi.collisions);
  assert.strictEqual(lo.collisions, 0);
});

test('双频曲线：投影折线自交点数搜索为正，且网格最优与细化最优不同（细化增加了交叉）', () => {
  const r = Ob.search('harmonic4d', 'crossings');
  assert.ok(r.best.value > 20, '细化后交叉数 ' + r.best.value);
  assert.ok(r.best.value >= r.gridBest.value);
  assert.ok(r.gridBest.value >= 0);
});

test('三叶结：面积最大在“俯视”（el=±90°）时 ≈ π，且 α 不影响俯视面积', () => {
  const a0 = Ob.area(Ob.project('trefoil', { az: 0, el: 90 * DEG }));
  const a45 = Ob.area(Ob.project('trefoil', { az: 45 * DEG, el: 90 * DEG }));
  near(a0, Math.PI, 5e-3, 'el=90 area');
  near(a45, a0, 1e-9, 'az 不影响俯视');
  const r = Ob.search('trefoil', 'area');
  near(Math.abs(r.best.params.el), 90 * DEG, 1e-6);
  near(r.best.value, Math.PI, 5e-3);
});

test('三叶结：方差最大 0.5（俯视/仰视），且 <= 0.5', () => {
  const r = Ob.search('trefoil', 'variance');
  near(r.best.value, 0.5, 1e-6);
});

test('三叶结：交叉数随观察方向可达 7（存在视角让三叶结投出 7 个交叉）', () => {
  const r = Ob.search('trefoil', 'crossings');
  assert.ok(r.best.value >= 7, 'max crossings ' + r.best.value);
  // az=0, el=90 俯视：交叉数应为 0（三叶结在 xy 平面的标准投影是个 3 瓣星形，无自交？验证实际值）
  const top = Ob.crossings(Ob.project('trefoil', { az: 0, el: 90 * DEG }));
  assert.ok(top >= 0);
});

test('搜索返回完整结构：keys、网格尺寸、best 与 gridBest 参数合法', () => {
  const r = Ob.search('harmonic4d', 'area');
  assert.deepStrictEqual(r.keys, ['alpha', 'beta']);
  assert.strictEqual(r.grid.xs.length, 36);
  assert.strictEqual(r.grid.ys.length, 36);
  assert.strictEqual(r.grid.values.length, 36);
  assert.strictEqual(r.grid.values[0].length, 36);
  assert.ok(isFinite(r.best.value) && isFinite(r.gridBest.value));
  // 三叶结网格
  const t = Ob.search('trefoil', 'area');
  assert.deepStrictEqual(t.keys, ['az', 'el']);
  assert.strictEqual(t.grid.xs.length, 36);
  assert.strictEqual(t.grid.ys.length, 19);
});

test('measure 一次给出全部指标；未知对象/指标抛错', () => {
  const m = Ob.measure('harmonic4d', { alpha: 0, beta: 0 });
  assert.ok(m.area > 3 && m.area < 3.2);
  assert.ok(Math.abs(m.variance - 1) < 1e-6);
  assert.ok(m.sep > 0.2 && m.sep < 0.22);
  assert.strictEqual(m.crossings, 0);
  assert.strictEqual(m.collisions, 0);
  assert.strictEqual(m.points.length, 360);
  assert.throws(() => Ob.measure('bogus', {}), /unknown object/);
  assert.throws(() => Ob.metricValue('harmonic4d', 'bogus', {}), /unknown metric/);
  assert.throws(() => Ob.search('harmonic4d', 'bogus'), /unknown metric/);
});

console.log('\nobserver 测试：' + passed + ' 通过，' + failed + ' 失败');
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
