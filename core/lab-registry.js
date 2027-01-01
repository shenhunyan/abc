/* lab-registry.js — ABC 实验登记表（数据，无 DOM）
 * 一个对象库，不是「一个首页写死一堆链接」：每个实验是一个条目，页面从它渲染。
 * 字段：id / zh / en / group / href（dev 相对路径）/ dist（单文件产物名）/ blurb / math / tests
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LabRegistry = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var GROUPS = [
    { id: 'dimension', zh: '维度与投影', en: 'Dimension' },
    { id: 'surface', zh: '曲面与实体', en: 'Surface' },
    { id: 'loop', zh: '学习闭环', en: 'Loop' }
  ];

  var LABS = [
    {
      id: 'ABC-03', zh: '维度实验室', en: 'Dimension Lab', group: 'dimension',
      href: 'dimensions/index.html', dist: 'dimension-lab.html',
      blurb: '改变维度与观察方向：升维、投影、截面、旋转。九个实验 A–I，对应 D01–D12。',
      math: '正交/透视投影 · Givens 旋转 · 傅里叶高维来源',
      tests: '103 条页面断言 · 14 条内核'
    },
    {
      id: 'ABC-04', zh: '曲面与实体实验室', en: 'Surface Lab', group: 'surface',
      href: 'surfaces/index.html', dist: 'surface-lab.html',
      blurb: '隐式曲面 F(x,y,z)=0：9 个二次曲面与高度场，拖动 λ 看连通性怎么变，切片读曲率。',
      math: 'Sylvester 惯性指数 · 水平截面五种判定 · 高斯曲率',
      tests: '79 条内核 · 32 条页面'
    },
    {
      id: 'ABC-04-sweep', zh: '形态生成器 · 扫掠', en: 'Sweep Lab', group: 'surface',
      href: 'surfaces/sweep.html', dist: 'sweep-lab.html',
      blurb: '截面 + 路径 + 扭转 + 缩放 → S(u,v)。什么时候管子会自己穿过去（折叠）？',
      math: '旋转最小标架 · 保形不变量 · s·κ>1 折叠判据',
      tests: '36 条内核 · 17 条页面'
    },
    {
      id: 'ABC-04-fit', zh: '曲面拟合 · 反求', en: 'Surface Fit', group: 'surface',
      href: 'surfaces/fit.html', dist: 'surface-fit.html',
      blurb: '给一堆散点，它可能是哪一个二次曲面？10 个系数齐次最小二乘 + RANSAC 抗离群。',
      math: 'Jacobi 特征分解 · 惯性指数分类 · 一阶几何距离',
      tests: '51 条内核 · 25 条页面'
    },
    {
      id: 'ABC-04-convert', zh: '表达转换 · 隐式/参数/网格', en: 'Conversion', group: 'surface',
      href: 'surfaces/convert.html', dist: 'surface-convert.html',
      blurb: '同一个曲面三种写法：F=0 → S(u,v) → 三角网格。转过去再转回来，误差是什么量级？',
      math: 'residual 1e-16 · 弦高 O(1/n²) · 往返有损',
      tests: '43 条内核 · 19 条页面'
    },
    {
      id: 'ABC-04-map', zh: '曲面分类地图', en: 'Surface Map', group: 'surface',
      href: 'surfaces/map.html', dist: 'surface-map.html',
      blurb: '20 个曲面对象 × 6 个维度标签：按族、次数、拓扑、生成方式交叉查。',
      math: '拓扑四元组 · 生成方式 · MathMap 回链',
      tests: '17 条页面'
    },
    {
      id: 'LOOP', zh: '闭环「投影与信息损失」', en: 'Projection Loop', group: 'loop',
      href: '../loops/projection-loss/index.html', dist: 'projection-loop.html',
      blurb: '16 个节点 / 25 道题 / 3 条路径：从定义到证据的完整学习闭环。',
      math: '引用 MathMap 定义 · 判分内核（keywords/number/manual）',
      tests: '14 条内核 · 58 条页面'
    }
  ];

  function byGroup(g) { return LABS.filter(function (x) { return x.group === g; }); }
  function get(id) { for (var i = 0; i < LABS.length; i++) if (LABS[i].id === id) return LABS[i]; return null; }

  return { version: '0.1.0', groups: GROUPS, labs: LABS, byGroup: byGroup, get: get };
});
