# -*- coding: utf-8 -*-
"""把 ABC-04 曲面实验室打成单文件离线 HTML（dist/surface-lab.html）。

用法：
    python ABC/scripts/build_surface.py

做的事只有一件：把 labs/surfaces/index.html 里对 core / app 的 <script src> 换成内联脚本。
源码仍按模块开发；发布物零依赖、双击可开。
"""
import os
import re

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(HERE, 'labs', 'surfaces', 'index.html')
OUT = os.path.join(HERE, 'dist', 'surface-lab.html')
SRC_SWEEP = os.path.join(HERE, 'labs', 'surfaces', 'sweep.html')
OUT_SWEEP = os.path.join(HERE, 'dist', 'sweep-lab.html')
SRC_MAP = os.path.join(HERE, 'labs', 'surfaces', 'map.html')
OUT_MAP = os.path.join(HERE, 'dist', 'surface-map.html')
SRC_FIT = os.path.join(HERE, 'labs', 'surfaces', 'fit.html')
OUT_FIT = os.path.join(HERE, 'dist', 'surface-fit.html')
SRC_CONVERT = os.path.join(HERE, 'labs', 'surfaces', 'convert.html')
OUT_CONVERT = os.path.join(HERE, 'dist', 'surface-convert.html')
SRC_HUB = os.path.join(HERE, 'labs', 'index.html')
OUT_HUB = os.path.join(HERE, 'dist', 'abc-hub.html')


# dist 单文件之间的互链：开发版相对路径 → dist 同目录产物名
DIST_LINKS = [
    ('href="../index.html"', 'href="abc-hub.html"'),
    ('href="index.html#', 'href="surface-lab.html#'),
    ('href="index.html"', 'href="surface-lab.html"'),
    ('href="sweep.html#', 'href="sweep-lab.html#'),
    ('href="sweep.html"', 'href="sweep-lab.html"'),
    ('href="fit.html"', 'href="surface-fit.html"'),
    ('href="convert.html"', 'href="surface-convert.html"'),
    ('href="map.html"', 'href="surface-map.html"'),
    ('href="../dimensions/index.html"', 'href="dimension-lab.html"'),
]


def build(src, out):
    html = open(src, encoding='utf-8').read()

    def inline(m):
        rel = m.group(1)
        path = os.path.normpath(os.path.join(os.path.dirname(src), rel))
        code = open(path, encoding='utf-8').read()
        # 防止脚本里出现 </script> 提前结束
        code = code.replace('</script', '<\\/script')
        return '<script>\n/* ' + os.path.basename(path) + ' */\n' + code + '\n</script>'

    out_html = re.sub(r'<script src="([^"]+)"></script>', inline, html)
    if '<script src=' in out_html:
        raise SystemExit('仍有未内联的 script src')
    if not out.endswith('abc-hub.html'):
        for a, b in DIST_LINKS:
            out_html = out_html.replace(a, b)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, 'w', encoding='utf-8', newline='\n') as f:
        f.write(out_html)
    print('built', out, len(out_html), 'chars')


def build_hub():
    """首页：内联脚本 + 把 registry 里的 href 换成 dist 同目录产物名。"""
    html = open(SRC_HUB, encoding='utf-8').read()

    def inline(m):
        rel = m.group(1)
        path = os.path.normpath(os.path.join(os.path.dirname(SRC_HUB), rel))
        code = open(path, encoding='utf-8').read().replace('</script', '<\\/script')
        return '<script>\n/* ' + os.path.basename(path) + ' */\n' + code + '\n</script>'

    out_html = re.sub(r'<script src="([^"]+)"></script>', inline, html)
    # registry: href 换成 dist 名（单文件产物都在同一目录）
    out_html = re.sub(r"href: '([^']+)', dist: '([^']+)'", lambda m: "href: '%s', dist: '%s'" % (m.group(2), m.group(2)), out_html)
    if '<script src=' in out_html:
        raise SystemExit('hub 仍有未内联的 script src')
    os.makedirs(os.path.dirname(OUT_HUB), exist_ok=True)
    with open(OUT_HUB, 'w', encoding='utf-8', newline='\n') as f:
        f.write(out_html)
    print('built', OUT_HUB, len(out_html), 'chars')
    # 站点根：https://<user>.github.io/abc/ 需要 index.html（否则 404），复制一份首页
    with open(os.path.join(os.path.dirname(OUT_HUB), 'index.html'), 'w', encoding='utf-8', newline='\n') as f:
        f.write(out_html)
    print('built', os.path.join(os.path.dirname(OUT_HUB), 'index.html'), len(out_html), 'chars')


def main():
    build(SRC, OUT)
    build(SRC_SWEEP, OUT_SWEEP)
    build(SRC_MAP, OUT_MAP)
    build(SRC_FIT, OUT_FIT)
    build(SRC_CONVERT, OUT_CONVERT)
    build_hub()


if __name__ == '__main__':
    main()
