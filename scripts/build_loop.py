# -*- coding: utf-8 -*-
"""构建「投影与信息损失」闭环页面：

1. 读 ABC/loops/projection-loss/loop.json（数据源：节点 / 边 / 路径 / 25 道题）
2. 定义正文的取法（按优先级）：
   a) ABC/data/mathmap-snapshot.json —— ABC 自己的最小快照（推荐；不再依赖 math-map 工作树）
   b) math-map/data/defs.json        —— 工作树还在时回退（兼容旧环境）
   任一存在即可构建；两者都没有才报错。
3. 写出 ABC/loops/projection-loss/loop-data.js（开发版 index.html 直接引用）
4. 把 index.html 的 <script src> 全部内联 → ABC/dist/projection-loop.html（单文件离线）
5. 不再把 math-map 的 2.16MB 单文件复制进 ABC/dist。
   闭环页里的 MathMap 链接仍指向 dist 同目录的 `math-map.html`（这是给用户看的跳转目标，
   不是 ABC 的构建输入）。需要离线可点的完整版时，把 math-map 的发布产物放进 dist 即可，
   或改用线上 https://shenhunyan.github.io/math-map/ （见 README「与 math-map 的边界」）。

用法：python ABC/scripts/build_loop.py
"""
import io
import json
import os
import re
import glob
import shutil
import sys

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # ABC/
ROOT = os.path.dirname(HERE)                                        # workspace
LOOP_DIR = os.path.join(HERE, 'loops', 'projection-loss')
LOOP_JSON = os.path.join(LOOP_DIR, 'loop.json')
INDEX = os.path.join(LOOP_DIR, 'index.html')
DATA_JS = os.path.join(LOOP_DIR, 'loop-data.js')
OUT = os.path.join(HERE, 'dist', 'projection-loop.html')
OUT_MM = os.path.join(HERE, 'dist', 'math-map.html')          # 仅用于兼容旧调用，不再写
MM_DEFS = os.path.join(HERE, 'vendor', 'math-map', 'data', 'defs.json')  # 回退源（submodule）
MM_DEFS_OLD = os.path.join(ROOT, 'math-map', 'data', 'defs.json')       # 再回退（工作区根）
MM_DEFS_OLD2 = os.path.join(os.path.dirname(HERE), 'math-map', 'data', 'defs.json')  # 独立仓库时的兄弟目录
SNAPSHOT = os.path.join(HERE, 'data', 'mathmap-snapshot.json')  # 首选源


def pick_latest_mathmap():
    """挑最新的「数学地图_vX.Y.html」（按版本号数值排序，不看 mtime——旧文件可能被复制过）。"""
    cands = []
    for p in glob.glob(os.path.join(ROOT, '数学地图_v*.html')):
        m = re.search(r'数学地图_v(\d+)\.(\d+)(?:\.(\d+))?\.html$', os.path.basename(p))
        if not m:
            continue
        key = (int(m.group(1)), int(m.group(2)), int(m.group(3) or 0))
        cands.append((key, p))
    if not cands:
        return None
    cands.sort()
    return cands[-1][1]


# 挂在 MathMap 单文件末尾的引导脚本：从 ?d=/def_NNN（或 ?c= 格 / ?r= 成果）打开对应节点。
# 出处：预览面板/某些宿主会剥掉 URL 的 hash，只留 query；MathMap 自己只认 #d/<id>。
MM_BOOT = r"""
<script>
(function () {
  try {
    var q = location.search || '';
    var m = /[?&]([dcr])=([^&]+)/.exec(q);
    if (!m) return;
    var kind = m[1], id = decodeURIComponent(m[2] || '');
    if (!id) return;
    var tries = 0;
    function go() {
      tries++;
      try {
        if (typeof KM !== 'undefined' && KM.openNodeRef && KM.openNodeRef(kind, id)) return;
      } catch (e) {}
      if (tries < 40) setTimeout(go, 150);
    }
    if (document.readyState === 'complete') setTimeout(go, 200);
    else window.addEventListener('load', function () { setTimeout(go, 200); });
  } catch (e) {}
})();
</script>
"""


def copy_mathmap_single():
    src = pick_latest_mathmap()
    if not src:
        print('  ! 没找到 数学地图_v*.html，跳过 MathMap 单文件复制')
        return None
    html = io.open(src, encoding='utf-8').read()
    # 单文件里导航是 href="math-map/xxx.html"（相对根目录版），放到同目录后改成同目录名字
    # 字符串替换而不是正则，避免转义坑
    for name in ('index.html', 'math-map.html', 'variations.html', 'fitting-lab.html', 'diagnose.html'):
        html = html.replace('href="math-map/%s"' % name, 'href="%s"' % name)
    # ?d=/… 引导脚本：只加一份，重复构建不重复注入
    if 'var m = /[?&]([dcr])=([^&]+)/.exec(q);' not in html:
        if '</body>' in html:
            html = html.replace('</body>', MM_BOOT + '\n</body>', 1)
        else:
            html = html + '\n' + MM_BOOT
    with io.open(OUT_MM, 'w', encoding='utf-8', newline='\n') as f:
        f.write(html)
    print('built', OUT_MM, len(html), 'chars  (from', os.path.basename(src) + ')')
    return src

KEEP = ('k', 'e', 'd', 't', 's', 'w', 'l')


def load_defs():
    """返回 ({id: {'key':…, 'd':…}}, 来源说明)。优先快照，回退 vendor submodule，再回退工作区根。"""
    if os.path.exists(SNAPSHOT):
        snap = json.load(io.open(SNAPSHOT, encoding='utf-8'))
        return snap.get('defs', {}), 'ABC/data/mathmap-snapshot.json'
    src = next((p for p in (MM_DEFS, MM_DEFS_OLD, MM_DEFS_OLD2) if os.path.exists(p)), None)
    if src is None:
        raise SystemExit('找不到 math-map 定义：既没有 data/mathmap-snapshot.json 也没有 vendor/math-map 或 math-map/data/defs.json。'
                         '先跑 python ABC/scripts/snapshot_mathmap.py')
    defs = json.load(io.open(src, encoding='utf-8'))['defs']
    by_id = {}
    for k, v in defs.items():
        rec = {'key': k}
        for f in KEEP:
            if f in v:
                rec[f] = v[f]
        by_id[v['id']] = rec
    return by_id, src


def build_data():
    loop = json.load(io.open(LOOP_JSON, encoding='utf-8'))
    defs, src = load_defs()
    out = {}
    for n in loop['nodes']:
        mid = n.get('mathmap')
        if not mid:
            continue
        if mid not in defs:  # 不静默跳过：引用错了要立刻看到
            raise SystemExit('loop.json 引用了不存在的 MathMap 定义：%s（节点 %s）' % (mid, n['id']))
        out[mid] = defs[mid]
    return {'loop': loop, 'defs': out}


def build_content():
    """content/<nodeId>.json → {nodeId: 内容}。缺文件不是错：页面会显示「讲解待补」。"""
    d = os.path.join(LOOP_DIR, 'content')
    out = {}
    if not os.path.isdir(d):
        return out
    for fn in sorted(os.listdir(d)):
        if not fn.endswith('.json'):
            continue
        node = fn[:-5]
        try:
            out[node] = json.load(io.open(os.path.join(d, fn), encoding='utf-8'))
        except Exception as e:
            raise SystemExit('content/%s 读不了：%s' % (fn, e))
    return out


def main():
    data = build_data()
    txt = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
    txt = txt.replace('</', '<\\/')
    content = build_content()
    ctxt = json.dumps(content, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    with io.open(DATA_JS, 'w', encoding='utf-8', newline='\n') as f:
        f.write('/* 由 ABC/scripts/build_loop.py 生成，改数据请改 loop.json / content/*.json 后重跑；不要手改本文件 */\n')
        f.write('window.__LOOP_DATA__ = ' + txt + ';\n')
        f.write('window.__LOOP_CONTENT__ = ' + ctxt + ';\n')

    html = io.open(INDEX, encoding='utf-8').read()

    def inline(m):
        src = m.group(1)
        path = os.path.normpath(os.path.join(LOOP_DIR, src))
        code = io.open(path, encoding='utf-8').read().replace('</script', '<\\/script')
        return '<script>\n/* ' + os.path.basename(path) + ' */\n' + code + '\n</script>'

    out = re.sub(r'<script src="([^"]+)"></script>', inline, html)
    if '<script src=' in out:
        raise SystemExit('仍有未内联的 script src')
    # 单文件版与 dimension-lab.html 同在 ABC/dist/：实验链接改同目录名；
    # math-map 链接指向线上 Pages（不再复制它的单文件进 ABC/dist）。
    out = out.replace("lab: '../../dist/dimension-lab.html'", "lab: 'dimension-lab.html'")
    out = out.replace("map: '../../../math-map/math-map.html'", "map: 'https://shenhunyan.github.io/math-map/math-map.html'")
    out = out.replace('id="lnkLab" href="../../dist/dimension-lab.html"', 'id="lnkLab" href="dimension-lab.html"')
    out = out.replace('href="../../labs/index.html"', 'href="abc-hub.html"')
    # 头部静态链接（「打开数学地图」）也要指向同目录
    out = out.replace('id="lnkMap" href="../../../math-map/math-map.html"', 'id="lnkMap" href="math-map.html"')
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with io.open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write(out)
    print('built', DATA_JS, os.path.getsize(DATA_JS), 'bytes')
    print('built', OUT, len(out), 'chars')
    if '--with-mathmap' in sys.argv:
        copy_mathmap_single()   # 仅显式要求时才复制（默认不把别人 2MB 的东西塞进自己的 dist）
    else:
        print('  (skip copy_mathmap_single：math-map 链接走线上 Pages；加 --with-mathmap 才会复制其单文件)')


if __name__ == '__main__':
    main()
