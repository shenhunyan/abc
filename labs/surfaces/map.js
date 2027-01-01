/* map.js — ABC-04 曲面分类地图界面（检索 + 卡片）
 * 依赖：SurfaceCatalog（core/surface-catalog.js）。无第三方库。
 * 事件用容器委托，只绑一次；chips 用 innerHTML 重绘，不重复绑监听。
 */
(function () {
  'use strict';
  var SC = window.SurfaceCatalog;
  function el(id) { return document.getElementById(id); }
  function on(e, ev, fn) { if (e) e.addEventListener(ev, fn); }
  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  var FAM_ZH = { quadric: '二次曲面', graph: '高度场', sweep: '扫掠生成', topology: '拓扑曲型', differential: '微分几何' };
  var CONS_ZH = { implicit: '隐式', graph: '高度场', sweep: '扫掠', revolve: '旋转', extrude: '拉伸', 'level-set': '等值面', loft: '放样', fractal: '分形' };
  var DEG_ZH = { '2': '2 次', '3': '3 次', '4': '4 次', 'null': '非代数' };
  var DEMO = {
    sphere: 'index.html#sphere', ellipsoid: 'index.html#ellipsoid', 'one-sheet': 'index.html#one',
    'two-sheet': 'index.html#two', cone: 'index.html#cone', 'elliptic-cylinder': 'index.html#cyl',
    'elliptic-paraboloid': 'index.html#parab', 'hyperbolic-paraboloid': 'index.html#saddle',
    gauss2d: 'index.html#gauss', 'cylinder-sweep': 'sweep.html', 'twisted-column': 'sweep.html#twisted-col',
    'helix-tube': 'sweep.html#helix-tube', torus: 'sweep.html#torus'
  };

  var F = { q: '', family: null, degree: null, closed: null, orientable: null, construction: null };

  function chip(attr, text, active) {
    return '<button type="button" ' + attr + (active ? ' class="on"' : '') + '>' + text + '</button>';
  }

  function renderChips() {
    var fac = SC.facets();
    var html = chip('data-family=""', '全部', !F.family);
    Object.keys(FAM_ZH).forEach(function (k) {
      if (fac.family[k]) html += chip('data-family="' + k + '"', FAM_ZH[k] + ' ' + fac.family[k], F.family === k);
    });
    el('famChips').innerHTML = html;

    var dh = chip('data-degree=""', '次数不限', F.degree === null);
    ['2', '3', '4', 'null'].forEach(function (d) {
      if (fac.degree[d]) dh += chip('data-degree="' + d + '"', DEG_ZH[d] + ' ' + fac.degree[d], String(F.degree) === d);
    });
    el('degChips').innerHTML = dh;

    var th = chip('data-closed=""', '闭合不限', F.closed === null);
    th += chip('data-closed="true"', '闭合 ' + SC.search({ closed: true }).length, F.closed === true);
    th += chip('data-closed="false"', '开 ' + SC.search({ closed: false }).length, F.closed === false);
    th += chip('data-orientable=""', '可定向不限', F.orientable === null);
    th += chip('data-orientable="true"', '可定向', F.orientable === true);
    th += chip('data-orientable="false"', '不可定向', F.orientable === false);
    el('topoChips').innerHTML = th;

    var ch = chip('data-construction=""', '生成方式不限', F.construction === null);
    Object.keys(CONS_ZH).forEach(function (k) {
      if (fac.construction[k]) ch += chip('data-construction="' + k + '"', CONS_ZH[k] + ' ' + fac.construction[k], F.construction === k);
    });
    el('consChips').innerHTML = ch;
  }

  function renderGrid() {
    var list = SC.items.filter(function (it) {
      if (F.family && it.family !== F.family) return false;
      if (F.degree !== null) {
        if (F.degree === 'null') { if (it.degree !== null) return false; }
        else if (String(it.degree) !== String(F.degree)) return false;
      }
      if (F.closed !== null && it.topology.closed !== F.closed) return false;
      if (F.orientable !== null && it.topology.orientable !== F.orientable) return false;
      if (F.construction && it.construction.indexOf(F.construction) < 0) return false;
      if (F.q) {
        var hay = (it.id + ' ' + it.zh + ' ' + it.en + ' ' + (it.implicit || '') + ' ' + (it.note || '') + ' ' + it.construction.join(' ')).toLowerCase();
        if (hay.indexOf(F.q.toLowerCase()) < 0) return false;
      }
      return true;
    });
    var html = '';
    list.forEach(function (it) {
      var t = it.topology || {};
      var tags = '';
      tags += '<span class="tag b">' + (FAM_ZH[it.family] || it.family) + '</span>';
      tags += '<span class="tag">' + (it.degree === null ? '非代数' : it.degree + ' 次') + '</span>';
      tags += '<span class="tag">' + (t.closed ? '闭合' : '开') + '</span>';
      if (t.orientable === false) tags += '<span class="tag a">不可定向</span>';
      if (t.genus !== null && t.genus !== undefined) tags += '<span class="tag">亏格 ' + t.genus + '</span>';
      it.construction.forEach(function (c) { tags += '<span class="tag">' + (CONS_ZH[c] || c) + '</span>'; });
      if (it.mathmap) tags += '<span class="tag b">MathMap ' + it.mathmap + '</span>';
      var demo = DEMO[it.id] ? '<a class="go" href="' + DEMO[it.id] + '">在实验室里看 →</a>' : '';
      html += '<article class="card" data-id="' + it.id + '">' +
        '<h3>' + esc(it.zh) + '</h3><p class="en">' + esc(it.en) + '</p>' +
        (it.implicit ? '<div class="eq">' + esc(it.implicit) + '</div>' : '') +
        '<p class="note">' + esc(it.note) + '</p>' +
        '<div class="tags">' + tags + '</div>' + demo +
        '</article>';
    });
    el('grid').innerHTML = html || '<p class="status">没有匹配的曲面。</p>';
    var fac = SC.facets();
    el('facets').textContent = '共 ' + SC.items.length + ' 个对象：' +
      Object.keys(fac.family).map(function (k) { return (FAM_ZH[k] || k) + ' ' + fac.family[k]; }).join(' · ') +
      '；当前显示 ' + list.length + ' 个。';
    el('status').textContent = '筛选：' +
      (F.q ? '关键词「' + F.q + '」 ' : '') +
      (F.family ? '族=' + FAM_ZH[F.family] + ' ' : '') +
      (F.degree !== null ? '次数=' + (F.degree === 'null' ? '非代数' : F.degree) + ' ' : '') +
      (F.closed !== null ? (F.closed ? '闭合 ' : '开 ') : '') +
      (F.orientable !== null ? (F.orientable ? '可定向 ' : '不可定向 ') : '') +
      (F.construction ? CONS_ZH[F.construction] + ' ' : '') + '· 再点一次已选标签可取消';
  }

  function bindChip(rootId, attr, apply) {
    on(el(rootId), 'click', function (ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest('button[' + attr + ']') : null;
      if (!b) return;
      apply(b.getAttribute(attr));
      renderChips(); renderGrid();
    });
  }

  function init() {
    on(el('q'), 'input', function () { F.q = el('q').value.trim(); renderGrid(); });
    bindChip('famChips', 'data-family', function (v) { F.family = (v && v !== F.family) ? v : null; });
    bindChip('degChips', 'data-degree', function (v) { F.degree = (!v || v === F.degree) ? null : v; });
    function toggleBool(cur, v) {
      /* v = 属性值；空字符串表示「不限」→ null；点已激活的同一选项 → 取消 */
      if (v === '') return null;
      var want = (v === 'true');
      return cur === want ? null : want;
    }
    bindChip('topoChips', 'data-closed', function (v) { F.closed = toggleBool(F.closed, v); });
    bindChip('topoChips', 'data-orientable', function (v) { F.orientable = toggleBool(F.orientable, v); });
    bindChip('consChips', 'data-construction', function (v) { F.construction = (v && v !== F.construction) ? v : null; });
    renderChips(); renderGrid();
    window.__ABC_MAP__ = { state: F, catalog: SC, render: renderGrid, search: SC.search };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
