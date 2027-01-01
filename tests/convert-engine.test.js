/* convert-engine.test.js — 表达转换内核验收（node ABC/tests/convert-engine.test.js）
 * 覆盖：三条路线、参数式残差、弦高误差、顶点残差、往返拟合、OBJ、错误路径。 */
'use strict';
const path = require('path');
const SE = require(path.join(__dirname, '..', 'core', 'surface-engine.js'));
const CV = require(path.join(__dirname, '..', 'core', 'convert-engine.js'));

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('PASS ' + name + (extra ? ' | ' + extra : '')); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' | ' + extra : '')); }
}
function near(a, b, t) { return Math.abs(a - b) <= (t === undefined ? 1e-9 : t); }
function P(id) { return SE.preset(id).params; }

/* 1. 路线表：哪些族能参数化 */
{
  const r1 = CV.routes(P('sphere'));
  ok('球面有参数式（ellipsoid 型）', r1.param === 'ellipsoid' && r1.graph === true);
  ok('椭球有参数式', CV.routes(P('ellipsoid')).param === 'ellipsoid');
  ok('抛物面有参数式（graph）', CV.routes(P('parab')).param === 'graph');
  ok('马鞍面有参数式（graph）', CV.routes(P('saddle')).param === 'graph');
  ok('高斯有参数式（graph）', CV.routes(P('gauss')).param === 'graph');
  ok('单叶双曲面不提供参数式（如实说明）', CV.routes(P('one')).param === null && CV.routes(P('one')).note.length > 0);
  ok('柱面不提供参数式', CV.routes(P('cyl')).param === null);
  ok('锥面不提供参数式', CV.routes(P('cone')).param === null);
}

/* 2. 参数式代回隐式的残差：代数恒等，应 ≈ 0 */
{
  for (const id of ['sphere', 'ellipsoid', 'parab', 'saddle', 'gauss']) {
    const r = CV.maxResidual(P(id), { nu: 24, nv: 24 });
    ok('参数残差 ' + id + ' < 1e-12', r !== null && r < 1e-12, r === null ? 'null' : r.toExponential(2));
  }
}

/* 3. 网格：顶点数、三角数、顶点残差、弦高 */
{
  const m = CV.sampleMesh(P('sphere'), { nu: 16, nv: 12 });
  ok('球面网格：顶点 17×12=204（v 闭合，不用 13）', m.vertices.length === 17 * 12, String(m.vertices.length));
  ok('球面网格：三角 16×12×2=384', m.tris.length === 16 * 12 * 2, String(m.tris.length));
  ok('球面网格：四边形 16×12=192', m.quads.length === 16 * 12);
  ok('顶点都在球面上（残差 < 1e-12）', CV.vertexResidual(m, P('sphere')) < 1e-12);
  /* 弦高：细分越多越小 */
  const c1 = CV.chordError(CV.sampleMesh(P('sphere'), { nu: 8, nv: 8 }), P('sphere'));
  const c2 = CV.chordError(CV.sampleMesh(P('sphere'), { nu: 32, nv: 32 }), P('sphere'));
  ok('球面弦高随细分下降（32 次 < 8 次）', c2 < c1, c1.toExponential(2) + ' → ' + c2.toExponential(2));
  ok('球面弦高 32 次 < 0.01', c2 < 0.01, c2.toExponential(2));
  /* 抛物面（graph）：u,v 不闭合 */
  const mp = CV.sampleMesh(P('parab'), { nu: 10, nv: 12 });
  ok('抛物面网格：顶点 11×13=143（不闭合）', mp.vertices.length === 11 * 13, String(mp.vertices.length));
  ok('抛物面顶点残差 < 1e-12', CV.vertexResidual(mp, P('parab')) < 1e-12);
}

/* 4. 方差与包围盒：网格应该罩住曲面本身的范围 */
{
  const m = CV.sampleMesh(P('ellipsoid'), { nu: 24, nv: 24 });
  const st = CV.stats(m);
  ok('椭球顶点数 25×24=600', st.vertices === 600, String(st.vertices));
  ok('包围盒 x 范围 ≈ ±1.7', near(st.bbox[0][0], -1.7, 1e-6) && near(st.bbox[0][1], 1.7, 1e-6), JSON.stringify(st.bbox[0]));
  ok('包围盒 y 范围 ≈ ±1.1', near(st.bbox[1][0], -1.1, 1e-6) && near(st.bbox[1][1], 1.1, 1e-6));
  ok('包围盒 z 范围 ≈ ±0.8', near(st.bbox[2][0], -0.8, 1e-6) && near(st.bbox[2][1], 0.8, 1e-6));
}

/* 5. 往返：网格 → 重新拟合二次曲面 → 与原对象同类同参数 */
{
  for (const id of ['sphere', 'ellipsoid', 'parab', 'saddle']) {
    const m = CV.sampleMesh(P(id), { nu: 16, nv: 16 });
    const rt = CV.roundTrip(m);
    const want = { sphere: 'ellipsoid', ellipsoid: 'ellipsoid', parab: 'elliptic-paraboloid', saddle: 'hyperbolic-paraboloid' }[id];
    ok('往返 ' + id + ' → ' + want, rt.cls.kind === want, rt.cls.zh);
    ok('往返 ' + id + ' rmse < 1e-9', rt.rmse < 1e-9, rt.rmse.toExponential(2));
  }
  /* 椭球半轴往返后仍还原 */
  const m = CV.sampleMesh(P('ellipsoid'), { nu: 20, nv: 20 });
  const rt = CV.roundTrip(m);
  const got = rt.cls.axes.slice().sort((a, b) => a - b), want = [0.8, 1.1, 1.7];
  ok('往返椭球半轴 0.8/1.1/1.7 还原', got.every((x, i) => near(x, want[i], 1e-4)), got.map((x) => x.toFixed(4)).join(','));
  /* 高斯不是二次：往返残差显著（这是「表达转换有损」的证据，不是 bug） */
  const mg = CV.sampleMesh(P('gauss'), { nu: 16, nv: 16 });
  const rtg = CV.roundTrip(mg);
  ok('高斯往返残差 > 1e-3（非二次，有损）', rtg.rmse > 1e-3, rtg.rmse.toExponential(2));
}

/* 6. OBJ 输出：顶点数、面数、格式 */
{
  const m = CV.sampleMesh(P('sphere'), { nu: 8, nv: 8 });
  const obj = CV.meshToObj(m, 'sphere');
  const lines = obj.split('\n');
  const vc = lines.filter((l) => l.indexOf('v ') === 0).length;
  const fc = lines.filter((l) => l.indexOf('f ') === 0).length;
  ok('OBJ 顶点行数 = 网格顶点数', vc === m.vertices.length, vc + ' vs ' + m.vertices.length);
  ok('OBJ 面行数 = 三角数', fc === m.tris.length, fc + ' vs ' + m.tris.length);
  ok('OBJ 面索引从 1 开始', lines.filter((l) => l.indexOf('f ') === 0)[0].split(' ')[1] === '1');
  ok('OBJ 可非空首行是注释', obj.split('\n')[0].indexOf('#') === 0);
}

/* 7. 错误路径 */
{
  function throws(fn, code) { try { fn(); return false; } catch (e) { return e.code === code; } }
  ok('无参数式族 sampleMesh → NO_PARAM_ROUTE', throws(() => CV.sampleMesh(P('one')), 'NO_PARAM_ROUTE'));
  ok('nu<2 → BAD_SAMPLES', throws(() => CV.sampleMesh(P('sphere'), { nu: 1, nv: 8 }), 'BAD_SAMPLES'));
  ok('小网格 roundTrip → BAD_MESH', throws(() => CV.roundTrip({ vertices: [[0, 0, 0]], tris: [] }), 'BAD_MESH'));
  ok('maxResidual 对无参数式族 → null', CV.maxResidual(P('cyl'), {}) === null);
}

console.log('\n' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
