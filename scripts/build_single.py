# -*- coding: utf-8 -*-
"""把 ABC-03 维度实验室打成单文件离线 HTML（dist/dimension-lab.html）。

用法：
    python ABC/scripts/build_single.py

做的只有一件事：把 labs/dimensions/index.html 里对 core / app 的 <script src> 换成内联脚本。
源码仍按模块开发；发布物零依赖、双击可开。
"""
import os
import re

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(HERE, 'labs', 'dimensions', 'index.html')
OUT = os.path.join(HERE, 'dist', 'dimension-lab.html')


def main():
    html = open(SRC, encoding='utf-8').read()

    def inline(m):
        src = m.group(1)
        path = os.path.normpath(os.path.join(os.path.dirname(SRC), src))
        code = open(path, encoding='utf-8').read()
        # 防止脚本里出现 </script> 提前结束
        code = code.replace('</script', '<\\/script')
        return '<script>\n/* ' + os.path.basename(path) + ' */\n' + code + '\n</script>'

    out = re.sub(r'<script src="([^"]+)"></script>', inline, html)
    if '<script src=' in out:
        raise SystemExit('仍有未内联的 script src')
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write(out)
    print('built', OUT, len(out), 'chars')


if __name__ == '__main__':
    main()
