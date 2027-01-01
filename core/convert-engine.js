/* convert-engine.js — ABC-04 表达转换内核（无 DOM，Node / 浏览器通用）
 *
 * 三条表达：隐式 F(x,y,z)=0  →  参数式 S(u,v)  →  三角网格（顶点+面片）
 * 只对「本引擎能写出闭式参数式」的族做转换，写不出来就如实返回 null，不硬造。
 *
 * 误差口径（三种，必须分清，不许混着报）：
 *   residual   ：参数点代回隐式的残差 max |F(S(u,v))|      —— 应为 0（代数恒等）
 *   chord      ：三角面片到真实曲面的最大一阶距离           —— |F(面片中心)| / ‖∇F‖
 *   roundtrip  ：网格顶点 → 重新拟合二次曲面 → 与原参数比   —— 只对二次曲面成立
 *
 * 约定：所有参数对象同 surface-engine；弧度；返回的 mesh 顶点为 number[3] 数组。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./surface-engine.js'), require('./fit-surface.js'));
  else root.ConvertEngine = factory(root.SurfaceEngine, root.FitSurface);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (SE, FS) {
  'use strict';

  function fail(msg, code) { var e = new Error(msg); e.code = code || 'CONVERT_ERROR'; throw e; }

  /* ---------- 有哪些转换路线 ---------- */
  /* 返回 { families, implicit, param, graph }：param 指出参数式类型或 null */
  function routes(p) {
    var q = SE.normalize(p);
    var out = { family: q.family, implicit: true, param: null, graph: false, note: '' };
    if (q.family === 'quadric') {
      if (q.s[0] === 1 && q.s[1] === 1 && q.s[2] === 1) {
        if (q.lambda > 0) { out.param = 'ellipsoid'; out.graph = true; out.note = '椭球型：S(u,v)=(a sin u cos v, b sin u sin v, c cos u)，u∈[0,π], v∈[0,2π]'; }
        else { out.note = 'λ ≤ 0：退化为点或空集，无参数式'; }
      } else {
        out.note = '双曲面/锥面：可按 z 分层参数化，但 (u,v) 不是单一正则片 → 不在本版转换范围内';
      }
    } else if (q.family === 'parab' || q.family === 'saddle' || q.family === 'gauss') {
      out.param = 'graph'; out.graph = true; out.note = '高度场：S(u,v)=(u, v, f(u,v))';
    } else {
      out.note = '柱面/其它族：本版未提供闭式参数式';
    }
    return out;
  }

  /* ---------- 参数式：返回 { fn, uMin, uMax, vMin, vMax, closedU, closedV } ---------- */
  function paramRoute(p) {
    var q = SE.normalize(p);
    var r = routes(q);
    if (!r.param) return null;
    if (r.param === 'ellipsoid') {
      return {
        kind: 'ellipsoid',
        uMin: 0, uMax: Math.PI, vMin: 0, vMax: Math.PI * 2, closedU: false, closedV: true,
        fn: function (u, v) {
          var su = Math.sin(u), cu = Math.cos(u);
          return [q.a * su * Math.cos(v), q.b * su * Math.sin(v), q.c * cu];
        }
      };
    }
    /* graph：椭圆抛物面 / 马鞍面 / 高斯 */
    var X, Y, f;
    if (q.family === 'parab') { X = 1.5 * q.a; Y = 1.5 * q.b; f = function (x, y) { return x * x / (q.a * q.a) + y * y / (q.b * q.b); }; }
    else if (q.family === 'saddle') { X = q.X; Y = q.X; f = function (x, y) { return x * x / (q.a * q.a) - y * y / (q.b * q.b); }; }
    else { X = q.span * q.sx; Y = q.span * q.sy; f = function (x, y) { return q.A * Math.exp(-(x * x) / (2 * q.sx * q.sx) - (y * y) / (2 * q.sy * q.sy)); }; }
    return {
      kind: 'graph', closedU: false, closedV: false,
      uMin: -X, uMax: X, vMin: -Y, vMax: Y,
      fn: function (u, v) { return [u, v, f(u, v)]; }
    };
  }

  /* ---------- 采样成三角网格 ---------- */
  /* nu = u 方向段数（顶点 nu+1 个），nv = v 方向段数（v 闭合时 nv 个顶点，否则 nv+1） */
  function sampleMesh(p, opts) {
    var o = opts || {}, nu = o.nu || 32, nv = o.nv || 32;
    if (!(nu >= 2) || !(nv >= 2)) fail('sampleMesh: nu,nv must be ≥ 2', 'BAD_SAMPLES');
    var pr = paramRoute(p);
    if (!pr) fail('sampleMesh: 该族没有闭式参数式', 'NO_PARAM_ROUTE');
    var nvPts = pr.closedV ? nv : nv + 1, nuPts = nu + 1;
    var verts = [], grid = [];
    for (var i = 0; i < nuPts; i++) {
      var u = pr.uMin + (pr.uMax - pr.uMin) * i / nu;
      var row = [];
      for (var j = 0; j < nvPts; j++) {
        var v = pr.vMin + (pr.vMax - pr.vMin) * j / nv;
        var P = pr.fn(u, v);
        row.push(verts.length);
        verts.push(P);
      }
      grid.push(row);
    }
    var quads = [], tris = [];
    for (var i2 = 0; i2 < nu; i2++) {
      for (var j2 = 0; j2 < nv; j2++) {
        var jn = pr.closedV ? (j2 + 1) % nvPts : j2 + 1;
        var a = grid[i2][j2], b = grid[i2 + 1][j2], c = grid[i2 + 1][jn], d = grid[i2][jn];
        quads.push([a, b, c, d]);
        tris.push([a, b, c]);
        tris.push([a, c, d]);
      }
    }
    return { kind: pr.kind, nu: nu, nv: nv, vertices: verts, quads: quads, tris: tris, closedV: pr.closedV };
  }

  /* ---------- 误差 1：参数点代回隐式的残差 ---------- */
  function maxResidual(p, opts) {
    var o = opts || {}, nu = o.nu || 48, nv = o.nv || 48;
    var pr = paramRoute(p);
    if (!pr) return null;
    var mx = 0;
    for (var i = 0; i <= nu; i++) {
      var u = pr.uMin + (pr.uMax - pr.uMin) * i / nu;
      for (var j = 0; j <= nv; j++) {
        var v = pr.vMin + (pr.vMax - pr.vMin) * j / nv;
        var P = pr.fn(u, v);
        mx = Math.max(mx, Math.abs(SE.evaluate(p, P[0], P[1], P[2])));
      }
    }
    return mx;
  }

  /* ---------- 误差 2：弦高（三角面片中心到真实曲面的一阶距离） ---------- */
  function chordError(mesh, p) {
    var mx = 0;
    for (var t = 0; t < mesh.tris.length; t++) {
      var tri = mesh.tris[t];
      var A = mesh.vertices[tri[0]], B = mesh.vertices[tri[1]], C = mesh.vertices[tri[2]];
      var c = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3, (A[2] + B[2] + C[2]) / 3];
      var d = SE.distanceEstimate(p, c[0], c[1], c[2]);
      if (d && isFinite(d.value)) mx = Math.max(mx, d.value);
    }
    return mx;
  }

  /* 顶点到隐式的残差（应为 0，因为顶点就在曲面上——作为自检） */
  function vertexResidual(mesh, p) {
    var mx = 0;
    for (var i = 0; i < mesh.vertices.length; i++) {
      var v = mesh.vertices[i];
      mx = Math.max(mx, Math.abs(SE.evaluate(p, v[0], v[1], v[2])));
    }
    return mx;
  }

  /* ---------- 误差 3：网格 → 重新拟合二次曲面（往返） ---------- */
  /* 只对二次曲面族成立；高斯等非二次族返回 null。
   * 返回 { fit, cls, sameFamily, axes, center } —— 由调用方和原参数对照。 */
  function roundTrip(mesh) {
    if (!mesh || !mesh.vertices || mesh.vertices.length < 10) fail('roundTrip: mesh too small', 'BAD_MESH');
    var fit = FS.fitQuadric(mesh.vertices);
    var cls = FS.classifyGeneral(fit.A, fit.b, fit.c);
    return { fit: fit, cls: cls, rmse: fit.rmse };
  }

  /* ---------- OBJ 文本（给外部工具用） ---------- */
  function meshToObj(mesh, name) {
    var out = ['# ABC-04 convert — ' + (name || mesh.kind) + ' (nu=' + mesh.nu + ', nv=' + mesh.nv + ')'];
    var i, v;
    for (i = 0; i < mesh.vertices.length; i++) {
      v = mesh.vertices[i];
      out.push('v ' + trim(v[0]) + ' ' + trim(v[1]) + ' ' + trim(v[2]));
    }
    for (i = 0; i < mesh.tris.length; i++) {
      var t = mesh.tris[i];
      out.push('f ' + (t[0] + 1) + ' ' + (t[1] + 1) + ' ' + (t[2] + 1));
    }
    return out.join('\n');
  }
  function trim(x) { return (Math.round(x * 1e6) / 1e6).toString(); }

  /* ---------- 顶点统计 ---------- */
  function stats(mesh) {
    var xs = [], ys = [], zs = [];
    for (var i = 0; i < mesh.vertices.length; i++) { var p = mesh.vertices[i]; xs.push(p[0]); ys.push(p[1]); zs.push(p[2]); }
    var bb = [[Math.min.apply(null, xs), Math.max.apply(null, xs)], [Math.min.apply(null, ys), Math.max.apply(null, ys)], [Math.min.apply(null, zs), Math.max.apply(null, zs)]];
    return { vertices: mesh.vertices.length, quads: mesh.quads.length, tris: mesh.tris.length, nu: mesh.nu, nv: mesh.nv, bbox: bb };
  }

  return {
    version: '0.1.0',
    routes: routes,
    paramRoute: paramRoute,
    sampleMesh: sampleMesh,
    maxResidual: maxResidual,
    chordError: chordError,
    vertexResidual: vertexResidual,
    roundTrip: roundTrip,
    meshToObj: meshToObj,
    stats: stats
  };
});
