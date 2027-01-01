# -*- coding: utf-8 -*-
"""从 math-map 抽一份 ABC 需要的最小快照 → ABC/data/mathmap-snapshot.json

为什么要快照：ABC 是独立项目，却被两处 math-map 依赖绑住——
  1) build_loop.py 每次从 math-map/data/defs.json 读 15 条定义正文（6.5KB）
  2) build_loop.py 把工作区根最新的 数学地图_v*.html（2.16MB）复制成 ABC/dist/math-map.html
第 1 条是「构建依赖」——math-map 一改 ABC 的构建就可能失败；第 2 条是「产物依赖」——把别人 2MB 的
单文件塞进自己的 dist，既会过期又让 ABC 的产物不再是 ABC 的。

本脚本抽「ABC 需要的」那一小片：闭环引用的 15 条定义正文 + 节点 id/标题。
之后 build_loop.py 可以读快照（不再必须读 math-map 工作树）；math-map 升级时重跑本脚本同步。

用法：
    python ABC/scripts/snapshot_mathmap.py            # 写快照
    python ABC/scripts/snapshot_mathmap.py --check    # 只校验快照是否与 math-map 当前一致（CI 用）
"""
import io
import json
import os
import sys

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))   # ABC/
ROOT = os.path.dirname(HERE)                                         # workspace
LOOP_JSON = os.path.join(HERE, 'loops', 'projection-loss', 'loop.json')
SNAP = os.path.join(HERE, 'data', 'mathmap-snapshot.json')
# math-map 的来源：优先 ABC/vendor/math-map（git submodule，只读上游），回退工作区根 math-map/
_SUB = os.path.join(ROOT, 'ABC', 'vendor', 'math-map')
_OLD = os.path.join(ROOT, 'math-map')
MM_DEFS = os.path.join(_SUB, 'data', 'defs.json') if os.path.exists(os.path.join(_SUB, 'data', 'defs.json')) else os.path.join(_OLD, 'data', 'defs.json')
MM_NODES = os.path.join(_SUB, 'data', 'nodes.json') if os.path.exists(os.path.join(_SUB, 'data', 'nodes.json')) else os.path.join(_OLD, 'data', 'nodes.json')

KEEP = ('d', 'e', 't', 's', 'w', 'l')


def load_loop_ids():
    loop = json.load(io.open(LOOP_JSON, encoding='utf-8'))
    return [n['mathmap'] for n in loop['nodes'] if n.get('mathmap')]


def build():
    ids = load_loop_ids()
    defs = json.load(io.open(MM_DEFS, encoding='utf-8'))['defs']
    nodes = json.load(io.open(MM_NODES, encoding='utf-8'))['nodes']
    by_id = {v['id']: (k, v) for k, v in defs.items()}
    out_defs = {}
    for i in ids:
        if i not in by_id:
            raise SystemExit('loop.json 引用了 math-map 里不存在的定义：%s' % i)
        k, v = by_id[i]
        rec = {'key': k}
        for f in KEEP:
            if f in v:
                rec[f] = v[f]
        out_defs[i] = rec
    need = set(ids)
    out_nodes = [{'id': n['id'], 'k': n.get('k', '')} for n in nodes if n.get('id') in need]
    if len(out_nodes) != len(need):
        raise SystemExit('nodes.json 里缺节点：%s' % (need - {n['id'] for n in out_nodes}))
    return {
        'schemaVersion': '0.1.0',
        'note': 'ABC 需要的 math-map 最小快照（闭环引用的 15 条定义正文 + 节点标题）。由 scripts/snapshot_mathmap.py 生成，不要手改。',
        'source': 'math-map@' + 'vendor/math-map (submodule) 或工作区 math-map/ · data/defs.json + nodes.json',
        'defs': out_defs,
        'nodes': out_nodes
    }


def main():
    snap = build()
    txt = json.dumps(snap, ensure_ascii=False, indent=1) + '\n'
    if '--check' in sys.argv:
        if not os.path.exists(SNAP):
            print('快照不存在：' + SNAP)
            sys.exit(1)
        cur = io.open(SNAP, encoding='utf-8').read()
        if cur != txt:
            print('快照与 math-map 当前数据不一致，请重跑 snapshot_mathmap.py')
            sys.exit(1)
        print('快照一致：%d 条定义 / %d 个节点' % (len(snap['defs']), len(snap['nodes'])))
        return
    os.makedirs(os.path.dirname(SNAP), exist_ok=True)
    io.open(SNAP, 'w', encoding='utf-8', newline='\n').write(txt)
    print('wrote', SNAP, len(txt), 'chars ·', len(snap['defs']), 'defs /', len(snap['nodes']), 'nodes')


if __name__ == '__main__':
    main()
