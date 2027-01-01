/* hub.js — ABC 首页（从 LabRegistry 渲染）
 * 依赖：core/lab-registry.js。无第三方库。
 * 部署形态：开发版 labs/index.html 从 registry.href 取相对路径；
 * 单文件产物 dist/abc-hub.html 里把相对路径替换成同目录产物名（build_surface 负责改写）。
 */
(function () {
  'use strict';
  var R = window.LabRegistry;
  function el(id) { return document.getElementById(id); }
  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  function init() {
    var html = '';
    R.groups.forEach(function (g) {
      var items = R.byGroup(g.id);
      if (!items.length) return;
      html += '<section class="group"><h2>' + esc(g.zh) + '</h2><p class="gh">' + esc(g.en) + '</p><div class="grid">';
      items.forEach(function (it) {
        html += '<a class="card" data-id="' + it.id + '" href="' + it.href + '">' +
          '<span class="id">' + esc(it.id) + '</span>' +
          '<h3>' + esc(it.zh) + '</h3>' +
          '<p class="en">' + esc(it.en) + '</p>' +
          '<p class="blurb">' + esc(it.blurb) + '</p>' +
          '<p class="math">' + esc(it.math) + '</p>' +
          '<p class="tests">' + esc(it.tests) + '</p>' +
          '</a>';
      });
      html += '</div></section>';
    });
    el('main').innerHTML = html;
    el('lede').textContent = '共 ' + R.labs.length + ' 个实验入口 · ' + R.groups.length + ' 个方向 · 全部单文件离线，可双击运行。';
    el('foot').textContent = 'ABC v0.14 · ';
    window.__ABC_HUB__ = { registry: R, cards: R.labs.length };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
