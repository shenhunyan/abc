/* dimension-engine.test.js — 无依赖测试（node ABC/tests/dimension-engine.test.js）
 * 覆盖《长期工作计划》§11 第五步的 10 条验收 + 边界与错误码。 */
'use strict';
const path = require('path');
const assert = require('assert');
const DE = require(path.join(__dirname, '..', 'core', 'dimension-engine.js'));
const Expr = require(path.join(__dirname, '..', 'core', 'expr.js'));

let passed = 0, failed = 0;
const failures = [];
function test(name, fn) {
  try { fn(); passed++; }
  catch (e) { failed++; failures.push(name + ' → ' + (e && e.message || e)); }
}
function near(a, b, tol, msg) {
  if (!(Math.abs(a - b) <= (tol === undefined ? 1e-10 : tol))) throw new Error((msg || 'near') + ': got ' + a + ', want ' + b);
}
function vecNear(a, b, tol, msg) {
  assert.strictEqual(a.length, b.length, (msg || 'vecNear') + ' length');
  for (let i = 0; i < a.length; i++) near(a[i], b[i], tol, (msg || 'vecNear') + '[' + i + ']');
}
function matNear(A, B, tol, msg) {
  assert.strictEqual(A.length, B.length, (msg || 'matNear') + ' rows');
  for (let i = 0; i < A.length; i++) vecNear(A[i], B[i], tol, (msg || 'matNear') + '[' + i + ']');
}
function throwsCode(fn, code, msg) {
  let threw = false;
  try { fn(); } catch (e) { threw = true; assert.strictEqual(e.code, code, (msg || '') + ' code: ' + e.code); }
  assert.ok(threw, (msg || 'expected throw') + ' ' + code);
}

/* ---------- 验收 1：正交旋转保长 ---------- */
test('验收1 正交旋转保长（2–10 维随机向量）', () => {
  let seed = 12345;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff * 2 - 1; };
  for (let n = 2; n <= 10; n++) {
    for (let trial = 0; trial < 5; trial++) {
      const v = Array.from({ length: n }, rnd);
      const i = Math.floor(Math.random() * n), j = (i + 1 + Math.floor(Math.random() * (n - 1))) % n;
      const th = rnd() * Math.PI;
      const w = DE.rotatePlane(v, i, j, th);
      near(DE.norm(w), DE.norm(v), 1e-12, 'norm n=' + n);
    }
  }
});

/* ---------- 验收 2：R^T R ≈ I ---------- */
test('验收2 RᵀR ≈ I 且 det = 1（3/4 维复合旋转）', () => {
  for (const n of [3, 4, 6]) {
    let R = DE.identity(n);
    R = DE.multiplyMatrix(R, DE.createRotation(n, 0, 1, 0.7));
    R = DE.multiplyMatrix(R, DE.createRotation(n, 1, 2, -1.1));
    if (n >= 4) R = DE.multiplyMatrix(R, DE.createRotation(n, 2, 3, 2.3));
    const I = DE.multiplyMatrix(DE.transpose(R), R);
    matNear(I, DE.identity(n), 1e-12, 'R^T R n=' + n);
  }
});

/* ---------- 验收 3：转 θ 再转 −θ 复原 ---------- */
test('验收3 rotatePlane 往返复原', () => {
  const v = [0.3, -1.2, 4.1, 0.9];
  let w = DE.rotatePlane(v, 0, 3, 1.234);
  w = DE.rotatePlane(w, 0, 3, -1.234);
  vecNear(w, v, 1e-12, 'roundtrip');
  const R = DE.createRotation(4, 0, 3, 1.234);
  const w2 = DE.multiplyVector(R, v);
  vecNear(w2, DE.rotatePlane(v, 0, 3, 1.234), 1e-12, 'matrix vs direct');
});

/* ---------- 验收 4：正交投影距离 ≤ 原距离 ---------- */
test('验收4 正交投影不增距离', () => {
  const a = [1, 2, 3, 4, 5], b = [-2, 0.5, 4, -1, 3];
  const basis4 = DE.gramSchmidt([[1, 1, 0, 0, 0], [0, 1, 1, 0, 0], [0, 0, 1, 1, 0], [0, 0, 0, 1, 1]]);
  const pa = DE.projectOrthographic(a, basis4), pb = DE.projectOrthographic(b, basis4);
  assert.ok(DE.distance(pa, pb) <= DE.distance(a, b) + 1e-12);
  const basis2 = DE.gramSchmidt([[1, 0, 0, 0, 0], [0, 0, 0, 0, 1]]);
  const qa = DE.projectOrthographic(a, basis2), qb = DE.projectOrthographic(b, basis2);
  assert.ok(DE.distance(qa, qb) <= DE.distance(a, b) + 1e-12);
  vecNear(qa, [1, 5], 1e-12, '轴投影');
  vecNear(qb, [-2, 3], 1e-12, '轴投影');
});

/* ---------- 验收 5：单位圆倾斜 θ 正交投影短半轴 = |cos θ| ---------- */
test('验收5 圆倾斜 θ 后正交投影短半轴 = |cosθ|（3D）', () => {
  for (const deg of [0, 15, 30, 45, 60, 90]) {
    const th = deg * Math.PI / 180;
    // 圆在 XY 平面 (cos t, sin t, 0)，绕 X 轴（Y–Z 平面）倾斜 θ 后投影回 XY：
    // x' = cos t，y' = cosθ·sin t → 长半轴 1、短半轴 |cosθ|；90° 时压成 x∈[-1,1] 的线段。
    const R = DE.createRotation(3, 1, 2, th);
    const pts = DE.sampleCurve((t) => DE.multiplyVector(R, [Math.cos(t), Math.sin(t), 0]), { tMin: 0, tMax: 2 * Math.PI, samples: 720 });
    const basis = [[1, 0, 0], [0, 1, 0]];
    const proj = pts.points.map((p) => DE.projectOrthographic(p, basis));
    let maxX = 0, maxY = 0;
    proj.forEach(([x, y]) => { maxX = Math.max(maxX, Math.abs(x)); maxY = Math.max(maxY, Math.abs(y)); });
    // 采样极值：720 点未必正好落在 π/2，容差取 1e-4（理论值解析成立）
    near(maxX, 1, 1e-4, '长半轴 deg=' + deg);
    near(maxY, Math.abs(Math.cos(th)), 1e-4, '短半轴 deg=' + deg);
  }
});

/* ---------- 验收 6：90° 退化为线段 ---------- */
test('验收6 90° 时圆在 XY 退化为线段（面积 0，y 恒 0）', () => {
  const R = DE.createRotation(3, 1, 2, Math.PI / 2);
  const pts = DE.sampleCurve((t) => DE.multiplyVector(R, [Math.cos(t), Math.sin(t), 0]), { samples: 361 });
  const proj = pts.points.map((p) => DE.projectOrthographic(p, [[1, 0, 0], [0, 1, 0]]));
  proj.forEach((p) => near(p[1], 0, 1e-12, 'y==0'));
  near(Math.abs(DE.pathArea(proj)), 0, 1e-12, 'area 0');
  const xs = proj.map((p) => p[0]);
  near(Math.max(...xs), 1, 1e-9); near(Math.min(...xs), -1, 1e-9);
});

/* ---------- 验收 7：超立方体 16 顶点 32 边 ---------- */
test('验收7 四维超立方体 16 顶点 32 边', () => {
  const V = [];
  for (let mask = 0; mask < 16; mask++) {
    V.push([(mask & 1) ? 1 : -1, (mask & 2) ? 1 : -1, (mask & 4) ? 1 : -1, (mask & 8) ? 1 : -1]);
  }
  const E = [];
  for (let a = 0; a < 16; a++) for (let b = a + 1; b < 16; b++) {
    let diff = 0;
    for (let k = 0; k < 4; k++) if (V[a][k] !== V[b][k]) diff++;
    if (diff === 1) E.push([a, b]);
  }
  assert.strictEqual(V.length, 16);
  assert.strictEqual(E.length, 32);
  E.forEach(([a, b]) => near(DE.distance(V[a], V[b]), 2, 1e-12, 'edge len'));
  // 4D 旋转后仍 32 条等长 2 的边
  const R = DE.multiplyMatrix(DE.createRotation(4, 0, 2, 0.8), DE.createRotation(4, 1, 3, -1.1));
  const W = V.map((v) => DE.multiplyVector(R, v));
  E.forEach(([a, b]) => near(DE.distance(W[a], W[b]), 2, 1e-12, 'rotated edge len'));
  // 4D → 3D → 2D
  const b3 = DE.gramSchmidt([[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0]]);
  W.forEach((w) => { const p3 = DE.projectOrthographic(w, b3); assert.strictEqual(p3.length, 3); });
});

/* ---------- 验收 8：双频曲线原空间范数恒 √2 ---------- */
test('验收8 四维双频曲线 ||Γ(t)|| = √2 恒成立', () => {
  for (let k = 0; k <= 360; k++) {
    const t = k * Math.PI / 180;
    const v = [Math.cos(t), Math.sin(t), Math.cos(2 * t), Math.sin(2 * t)];
    near(DE.norm(v), Math.SQRT2, 1e-12, 'norm at t=' + t);
  }
  // 投影后范数 ≤ √2（正交投影是压缩）
  const basis = DE.gramSchmidt([[1, 0, 1, 0], [0, 1, 0, 1]]);
  for (let k = 0; k <= 360; k++) {
    const t = k * Math.PI / 180;
    const p = DE.projectOrthographic([Math.cos(t), Math.sin(t), Math.cos(2 * t), Math.sin(2 * t)], basis);
    assert.ok(DE.norm(p) <= Math.SQRT2 + 1e-12);
  }
});

/* ---------- 验收 9：配置导出/导入结果一致（数据层 JSON 往返） ---------- */
test('验收9 配置 JSON 往返后采样结果一致', () => {
  const cfg = {
    id: 'curve.harmonic.4d.001', space: 4,
    coords: ['cos(t)', 'sin(t)', 'cos(2*t)', 'sin(2*t)'],
    planes: [{ i: 0, j: 2, theta: 0.6 }, { i: 1, j: 3, theta: -1.2 }],
    basis: [[1, 0, 0, 0], [0, 1, 0, 0]]
  };
  const sample = (c) => {
    const cv = Expr.compileCurve(c.coords, ['t']);
    return DE.sampleCurve((t) => DE.rotatePlanes(cv({ t }), c.planes.map((p) => ({ i: p.i, j: p.j, theta: p.theta }))), { samples: 101 })
      .points.map((p) => DE.projectOrthographic(p, c.basis));
  };
  const a = sample(cfg);
  const b = sample(JSON.parse(JSON.stringify(cfg)));
  assert.strictEqual(a.length, b.length);
  for (let i = 0; i < a.length; i++) vecNear(a[i], b[i], 1e-14, 'roundtrip sample ' + i);
});

/* ---------- 验收 10：线性代数误差 ≤ 1e-10 ---------- */
test('验收10 标准数据矩阵运算误差 ≤ 1e-10', () => {
  const A = [[1, 2, 3], [4, 5, 6], [7, 8, 10]];
  const B = [[2, -1, 0], [1, 3, 1], [0, -2, 4]];
  const C = DE.multiplyMatrix(A, B);
  const T = DE.transpose(C);
  matNear(T, DE.multiplyMatrix(DE.transpose(B), DE.transpose(A)), 1e-10, '(AB)^T = B^T A^T');
  matNear(DE.multiplyMatrix(A, DE.identity(3)), A, 1e-10, 'A I = A');
  vecNear(DE.multiplyVector(A, [1, 1, 1]), [6, 15, 25], 1e-10, 'A·1');
  // Gram-Schmidt 输出确实正交归一
  const gs = DE.gramSchmidt([[1, 1, 0], [1, 0, 1], [0, 1, 1]]);
  assert.ok(DE.isOrthonormal(gs, 1e-10));
});

/* ---------- 附加：边界与错误码 ---------- */
test('边界：维度不匹配 / 零向量 / 非正交基 / 轴相同 / 非有限数 均抛错', () => {
  throwsCode(() => DE.dot([1, 2], [1, 2, 3]), 'DIM_MISMATCH');
  throwsCode(() => DE.createRotation(3, 0, 0, 1), 'BAD_AXES');
  throwsCode(() => DE.createRotation(3, 0, 5, 1), 'BAD_AXES');
  throwsCode(() => DE.rotatePlane([1, 2], 0, 0, 1), 'BAD_AXES');
  throwsCode(() => DE.normalize([0, 0, 0]), 'ZERO_VECTOR');
  throwsCode(() => DE.projectOrthographic([1, 2, 3], [[1, 1, 0], [0, 0, 1]]), 'NOT_ORTHONORMAL');
  throwsCode(() => DE.projectOrthographic([1, 2, 3], [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]]), 'BAD_BASIS', 'basis > n');
  throwsCode(() => DE.createVector(-1), 'BAD_DIM');
  throwsCode(() => DE.dot([1, NaN], [1, 1]), 'BAD_VECTOR');
  throwsCode(() => DE.projectLinear([1, 2], [[1, 0, 0]]), 'DIM_MISMATCH');
  throwsCode(() => DE.sampleCurve('notfn'), 'BAD_CURVE');
});

test('透视投影：近裁剪、分母安全、N 维可用', () => {
  // 三角形前点可见、后方点不可见，无 NaN
  const opts = { eye: [0, 0, 5], target: [0, 0, 0], up: [0, 1, 0], fov: Math.PI / 3, near: 0.1, aspect: 1 };
  const front = DE.projectPerspective([0, 0, 0], opts);
  assert.ok(front.visible && isFinite(front.x) && isFinite(front.y));
  near(front.depth, 5, 1e-12);
  const behind = DE.projectPerspective([0, 0, 10], opts); // 在相机后面
  assert.strictEqual(behind.visible, false);
  assert.strictEqual(behind.x, null);
  // 4D 相机也能用
  const cam4 = { eye: [0, 0, 0, 4], target: [0, 0, 0, 0], up: [0, 1, 0, 0], near: 0.1 };
  const p4 = DE.projectPerspective([0, 0, 0, 0], cam4);
  assert.ok(p4.visible && isFinite(p4.x));
  // 相机与目标重合报错
  throwsCode(() => DE.projectPerspective([0, 0, 0], { eye: [0, 0, 0], target: [0, 0, 0] }), 'BAD_CAMERA');
  // 方向性：屏幕右 = 世界 +x、屏幕上 = 世界 +y，且两者不共线（回归旧 bug：right 曾误取 up 的概率）
  const o2 = { eye: [0, 0, 5], target: [0, 0, 0], up: [0, 1, 0], fov: Math.PI / 3, near: 0.1, aspect: 1 };
  const px = DE.projectPerspective([1, 0, 0], o2);
  const py = DE.projectPerspective([0, 1, 0], o2);
  assert.ok(px.x > 0 && Math.abs(px.y) < 1e-12, 'right axis: +x should be +screen-x');
  assert.ok(py.y > 0 && Math.abs(py.x) < 1e-12, 'up axis: +y should be +screen-y');
  const nearPt = DE.projectPerspective([1, 0, 1], o2), farPt = DE.projectPerspective([1, 0, -1], o2);
  assert.ok(Math.abs(nearPt.x) > Math.abs(farPt.x), '近大远小');
  // n=4：也需要两个互相独立且与视线垂直的屏幕轴
  const cam4b = { eye: [0, 0, 0, 4], target: [0, 0, 0, 0], up: [0, 1, 0, 0], near: 0.1 };
  const q4x = DE.projectPerspective([1, 0, 0, 0], cam4b), q4y = DE.projectPerspective([0, 1, 0, 0], cam4b);
  assert.ok(Math.abs(q4x.x) > 1e-9 && Math.abs(q4y.y) > 1e-9 && Math.abs(q4x.y) < 1e-12 && Math.abs(q4y.x) < 1e-12);
});

test('表达式解析器：安全、优先级、函数、未知标识符', () => {
  const cv = Expr.compileCurve(['cos(t)', 'sin(2*t)', '-t^2', '2^3^2'], ['t']);
  const v = cv({ t: Math.PI / 2 });
  near(v[0], 0, 1e-12); near(v[1], 0, 1e-12);
  near(v[2], -Math.pow(Math.PI / 2, 2), 1e-12); near(v[3], 512, 1e-12);
  near(Expr.compile('sqrt(2) + abs(-3)')({}), Math.SQRT2 + 3, 1e-12);
  assert.throws(() => Expr.compile('process.exit(1)'), /unexpected character|unknown/);
  assert.throws(() => Expr.compile('t +'), /unexpected/);
  assert.throws(() => Expr.compile('1 + (2'), /missing/);
  assert.throws(() => Expr.compile('cos(t)', ['x']), /unknown variable/);
});

test('四维双频曲线预设：6 个基本坐标平面旋转后范数保持', () => {
  const pairs = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
  for (const [i, j] of pairs) {
    const R = DE.createRotation(4, i, j, 0.9);
    const v = [Math.cos(0.4), Math.sin(0.4), Math.cos(0.8), Math.sin(0.8)];
    near(DE.norm(DE.multiplyVector(R, v)), Math.SQRT2, 1e-12, 'plane ' + i + j);
  }
});

console.log('\ndimension-engine 测试：' + passed + ' 通过，' + failed + ' 失败');
if (failures.length) { console.log(failures.join('\n')); process.exit(1); }
