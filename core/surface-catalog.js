/* surface-catalog.js — ABC-04 曲面分类地图（数据 + 检索，无 DOM，Node / 浏览器通用）
 *
 * 「对象库」而不是「一张表」：同一个曲面是一个对象，多个维度是它的标签。
 * 每条：{ id, zh, en, family, degree, topology, construction, implicit, mathmap, note }
 *   family       ：quadric（二次）| graph（高度场）| sweep（扫掠生成）| topology（拓扑）| differential（微分几何）
 *   degree       ：代数次数（1/2/3/4/…/null 表示超越或非代数）
 *   topology     ：{ closed, genus, orientable, compact }  —— 拓扑四元组（未知写 null）
 *   construction ：生成方式，数组：implicit / graph / sweep / revolve / extrude / loft / level-set / fractal
 *   implicit     ：隐式方程文本（没有写 null）
 *   mathmap      ：MathMap 定义 id（没有写 null）
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SurfaceCatalog = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var ITEMS = [
    /* ---- 二次曲面（对角型 / 一般型） ---- */
    { id: 'sphere', zh: '球面', en: 'Sphere', family: 'quadric', degree: 2,
      topology: { closed: true, genus: 0, orientable: true, compact: true },
      construction: ['implicit', 'revolve', 'sweep'], implicit: 'x²+y²+z²=λ', mathmap: 'def_143',
      note: '椭球面 a=b=c 的特例；唯一一个处处 K>0 且常数的闭曲面' },
    { id: 'ellipsoid', zh: '椭球面', en: 'Ellipsoid', family: 'quadric', degree: 2,
      topology: { closed: true, genus: 0, orientable: true, compact: true },
      construction: ['implicit', 'revolve', 'sweep'], implicit: 'x²/a²+y²/b²+z²/c²=1', mathmap: null,
      note: 'Σ 的特征值给主轴、特征向量给方向（正态分布的等密度面就是它）' },
    { id: 'one-sheet', zh: '单叶双曲面', en: 'One-sheet hyperboloid', family: 'quadric', degree: 2,
      topology: { closed: true, genus: null, orientable: true, compact: false },
      construction: ['implicit', 'sweep'], implicit: 'x²/a²+y²/b²−z²/c²=1', mathmap: null,
      note: '直纹面：两族直线都能铺满它；λ 拖到 0 变锥面' },
    { id: 'two-sheet', zh: '双叶双曲面', en: 'Two-sheet hyperboloid', family: 'quadric', degree: 2,
      topology: { closed: true, genus: null, orientable: true, compact: false },
      construction: ['implicit'], implicit: 'x²/a²+y²/b²−z²/c²=−1', mathmap: null,
      note: '两片互不相连；|z|<√λ 时水平截面为空' },
    { id: 'cone', zh: '二次锥面', en: 'Quadric cone', family: 'quadric', degree: 2,
      topology: { closed: true, genus: null, orientable: true, compact: false },
      construction: ['implicit', 'revolve'], implicit: 'x²/a²+y²/b²−z²/c²=0', mathmap: null,
      note: '顶点是奇点（非正则）；是 λ=0 的临界情形' },
    { id: 'elliptic-cylinder', zh: '椭圆柱面', en: 'Elliptic cylinder', family: 'quadric', degree: 2,
      topology: { closed: false, genus: null, orientable: true, compact: false },
      construction: ['implicit', 'extrude', 'sweep'], implicit: 'x²/a²+y²/b²=1', mathmap: null,
      note: '沿生成线平移对称；不是高度场（z 不出现）' },
    { id: 'hyperbolic-cylinder', zh: '双曲柱面', en: 'Hyperbolic cylinder', family: 'quadric', degree: 2,
      topology: { closed: false, genus: null, orientable: true, compact: false },
      construction: ['implicit', 'extrude'], implicit: 'x²/a²−y²/b²=1', mathmap: null,
      note: '秩 2 的退化二次曲面；与抛物柱面同属「柱」' },
    { id: 'parabolic-cylinder', zh: '抛物柱面', en: 'Parabolic cylinder', family: 'quadric', degree: 2,
      topology: { closed: false, genus: null, orientable: true, compact: false },
      construction: ['implicit', 'extrude', 'graph'], implicit: 'y=x²/a²', mathmap: null,
      note: '可写为高度场 z=f(x) 与 y 无关系；沿 y 平移' },
    { id: 'elliptic-paraboloid', zh: '椭圆抛物面', en: 'Elliptic paraboloid', family: 'graph', degree: 2,
      topology: { closed: false, genus: null, orientable: true, compact: false },
      construction: ['implicit', 'graph'], implicit: 'z=x²/a²+y²/b²', mathmap: null,
      note: 'K ≥ 0（顶点处 K=0）；唯一的无界「碗」' },
    { id: 'hyperbolic-paraboloid', zh: '双曲抛物面（马鞍面）', en: 'Hyperbolic paraboloid', family: 'graph', degree: 2,
      topology: { closed: false, genus: null, orientable: true, compact: false },
      construction: ['implicit', 'graph'], implicit: 'z=x²/a²−y²/b²', mathmap: null,
      note: 'K<0；z=0 截线是一对相交直线（直纹面之另一族）' },
    /* ---- 高次 / 超越（代数次数、拓扑已知的） ---- */
    { id: 'torus', zh: '圆环面', en: 'Torus', family: 'quadric', degree: 4,
      topology: { closed: true, genus: 1, orientable: true, compact: true },
      construction: ['revolve', 'sweep', 'implicit'], implicit: '(√(x²+y²)−R)²+z²=r²', mathmap: 'def_143',
      note: '亏格 1 的最简闭曲面；是「圆绕圆」的旋转体（旋转+扫掠都能得到）' },
    { id: 'cubic-surface', zh: '三次曲面', en: 'Cubic surface', family: 'quadric', degree: 3,
      topology: { closed: false, genus: null, orientable: true, compact: false },
      construction: ['implicit'], implicit: 'F₃(x,y,z)=0', mathmap: 'def_030',
      note: '27 条直线（Cayley–Salmon 定理）；研究级对象' },
    { id: 'quartic-surface', zh: '四次曲面', en: 'Quartic surface', family: 'quadric', degree: 4,
      topology: { closed: true, genus: null, orientable: true, compact: true },
      construction: ['implicit'], implicit: 'F₄(x,y,z)=0', mathmap: 'def_026',
      note: 'K3 曲面是其中一类（典范类平凡）' },
    /* ---- 扫掠生成（v0.12 的可生成族） ---- */
    { id: 'cylinder-sweep', zh: '（扫掠）圆柱面', en: 'Swept cylinder', family: 'sweep', degree: 2,
      topology: { closed: false, genus: null, orientable: true, compact: false },
      construction: ['sweep', 'extrude'], implicit: null, mathmap: null,
      note: '直线路径 × 圆截面（扫掠的退化情形 = 拉伸）' },
    { id: 'twisted-column', zh: '（扫掠）扭转柱面', en: 'Twisted column', family: 'sweep', degree: null,
      topology: { closed: false, genus: null, orientable: true, compact: false },
      construction: ['sweep'], implicit: null, mathmap: null,
      note: '直线路径 × 方截面 + 扭转 θ(v)：θ 每加 90°，截面看起来多转一个直角；保形不变量仍为 0' },
    { id: 'helix-tube', zh: '（扫掠）螺旋管', en: 'Helical tube', family: 'sweep', degree: null,
      topology: { closed: false, genus: null, orientable: true, compact: false },
      construction: ['sweep'], implicit: null, mathmap: null,
      note: '螺旋路径 × 圆截面；半径过大时相邻圈相碰（s·κ>1 或自交粗筛）' },
    { id: 'moebius', zh: '莫比乌斯带', en: 'Möbius strip', family: 'topology', degree: null,
      topology: { closed: false, genus: null, orientable: false, compact: true },
      construction: ['sweep'], implicit: null, mathmap: 'def_037',
      note: '不可定向；扭转 180° 的带子首尾相接（扫掠的「扭转」在拓扑上的后果）' },
    { id: 'klein', zh: '克莱因瓶（三维浸入）', en: 'Klein bottle (immersion in R³)', family: 'topology', degree: null,
      topology: { closed: true, genus: null, orientable: false, compact: true },
      construction: ['sweep'], implicit: null, mathmap: null,
      note: '不可定向、无边界；在 R³ 里必然自交（浸入不是嵌入）' },
    { id: 'minimal', zh: '极小曲面', en: 'Minimal surface', family: 'differential', degree: null,
      topology: { closed: false, genus: null, orientable: true, compact: false },
      construction: ['implicit', 'level-set'], implicit: 'H=0（平均曲率为零）', mathmap: null,
      note: '悬链面、螺旋面、Schwarz P 等；H=0 是变分条件，不是代数方程' },
    { id: 'gauss2d', zh: '二维正态密度曲面', en: '2D Gaussian density surface', family: 'graph', degree: null,
      topology: { closed: false, genus: null, orientable: true, compact: false },
      construction: ['graph', 'level-set'], implicit: 'z=A exp(−x²/2σx² − y²/2σy²)', mathmap: null,
      note: '高度场；等密度线是椭圆 (x/σx)²+(y/σy)²=2ln(A/h)（h≥A 空集）' }
  ];

  /* 维度标签：默认 8 个维度，属性越全越靠左 */
  var DIMS = ['family', 'degree', 'topology', 'construction', 'implicit', 'mathmap'];

  function norm(s) { return String(s === undefined || s === null ? '' : s).toLowerCase(); }

  /* 按标签筛选：filter = { q, family, degree, closed, orientable, construction, mathmap }，全部为「与」 */
  function search(filter) {
    var f = filter || {}, q = norm(f.q);
    return ITEMS.filter(function (it) {
      if (f.family && it.family !== f.family) return false;
      if (f.degree !== undefined && f.degree !== null && f.degree !== '' && String(it.degree) !== String(f.degree)) return false;
      if (f.closed !== undefined && it.topology.closed !== f.closed) return false;
      if (f.orientable !== undefined && it.topology.orientable !== f.orientable) return false;
      if (f.genus !== undefined && it.topology.genus !== f.genus) return false;
      if (f.construction && it.construction.indexOf(f.construction) < 0) return false;
      if (f.implicit === true && !it.implicit) return false;
      if (q) {
        var hay = norm(it.id + ' ' + it.zh + ' ' + it.en + ' ' + (it.implicit || '') + ' ' + (it.note || '') + ' ' + it.construction.join(' '));
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
  }

  function get(id) {
    for (var i = 0; i < ITEMS.length; i++) if (ITEMS[i].id === id) return ITEMS[i];
    return null;
  }

  function facets() {
    var fam = {}, deg = {}, cons = {};
    ITEMS.forEach(function (it) {
      fam[it.family] = (fam[it.family] || 0) + 1;
      var d = String(it.degree);
      deg[d] = (deg[d] || 0) + 1;
      it.construction.forEach(function (c) { cons[c] = (cons[c] || 0) + 1; });
    });
    return { family: fam, degree: deg, construction: cons };
  }

  return { version: '0.1.0', items: ITEMS, dims: DIMS, search: search, get: get, facets: facets };
});
