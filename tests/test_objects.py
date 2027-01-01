# -*- coding: utf-8 -*-
"""校验 ABC/objects/catalog.json 符合 schema 且表达式可在 Node 里求值。

用法：python ABC/tests/test_objects.py
依赖：标准库 + Node（只用 ABC/core/expr.js）。若环境无 jsonschema 则做必要的字段检查。
"""
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CAT = os.path.join(ROOT, 'objects', 'catalog.json')
SCHEMA = os.path.join(ROOT, 'schema', 'math-object.schema.json')


def main():
    cat = json.load(open(CAT, encoding='utf-8'))
    schema = json.load(open(SCHEMA, encoding='utf-8'))
    req = schema['required']
    errs = []
    for o in cat.get('objects', []):
        for k in req:
            if k not in o:
                errs.append('%s missing %s' % (o.get('id'), k))
        sp = o.get('space', {})
        for k in ('ambientDimension', 'intrinsicDimension', 'parameterDimension', 'metric'):
            if k not in sp:
                errs.append('%s space missing %s' % (o.get('id'), k))
        coords = o.get('coordinates', [])
        if o.get('type') == 'implicit-surface':
            # 隐式曲面：coordinates 是 1 个残差表达式 F(x,y,z)=0，不是逐轴坐标
            if len(coords) != 1:
                errs.append('%s implicit-surface needs exactly 1 residual expression' % o.get('id'))
        elif len(coords) != sp.get('ambientDimension'):
            errs.append('%s coordinates %d != ambientDimension %s' % (o.get('id'), len(coords), sp.get('ambientDimension')))
    if errs:
        print('\n'.join(errs))
        sys.exit(1)

    # 用 Node + expr.js 求值一遍；implicit-surface 另用 surface-engine 校验线框点满足 F≈0
    js = r'''
const Expr = require(process.env.ABC_EXPR);
const SE = require(process.env.ABC_SE);
const cat = require(process.env.ABC_CAT);
const out = [];
const FAM = { 'surface.sphere.3d.001':'sphere','surface.ellipsoid.3d.001':'ellipsoid','surface.hyperboloid1.3d.001':'one','surface.cone.3d.001':'cone','surface.hyperboloid2.3d.001':'two','surface.cylinder3d.001':'cyl','surface.paraboloid.3d.001':'parab','surface.saddle.3d.001':'saddle','surface.gaussian2d.3d.001':'gauss' };
for (const o of cat.objects) {
  if (o.type === 'implicit-surface') {
    const p = SE.preset(FAM[o.id]).params;
    const v = Expr.compile(o.coordinates[0], ['x','y','z'].concat(Object.keys(o.parameters || {})));
    const w = SE.wireframe(p, {});
    let maxR = 0, n = 0, bad = 0;
    for (const ln of w.lines) for (const pt of ln) {
      const val = v(Object.assign({ x: pt[0], y: pt[1], z: pt[2] }, o.parameters || {}));
      const ref = SE.evaluate(p, pt[0], pt[1], pt[2]);
      if (!Number.isFinite(val)) bad++;
      maxR = Math.max(maxR, Math.abs(val), Math.abs(ref));
      n++;
    }
    out.push({ id: o.id, kind: SE.classify(p).kind, pts: n, maxRes: maxR, bad });
    continue;
  }
  const vars = ['t'].concat(Object.keys(o.parameters || {}));
  const fn = Expr.compileCurve(o.coordinates, vars);
  if (o.type === 'polytope') {
    const pts = []; for (let t = 0; t < o.sampling.count; t++) pts.push(fn({ t }));
    out.push({ id: o.id, n: pts.length, uniq: new Set(pts.map(p => p.join(','))).size, dim: pts[0].length });
  } else {
    const v = fn(Object.assign({ t: 0.7 }, o.parameters || {}));
    out.push({ id: o.id, dim: v.length, finite: v.every(Number.isFinite) });
  }
}
console.log(JSON.stringify(out));
'''
    expr = os.path.join(ROOT, 'core', 'expr.js')
    env = dict(os.environ, ABC_EXPR=expr, ABC_CAT=CAT, ABC_SE=os.path.join(ROOT, 'core', 'surface-engine.js'))
    r = subprocess.run(['node', '-e', js], capture_output=True, text=True, timeout=30, env=env)
    if r.returncode != 0:
        print(r.stderr)
        sys.exit(1)
    res = json.loads(r.stdout.strip())
    bad = []
    for x in res:
        if x.get('finite') is False or (x.get('n') and x['n'] != x['uniq']):
            bad.append(x)
        if 'maxRes' in x and (x['maxRes'] > 1e-9 or x['bad'] or x['pts'] < 20):
            bad.append(x)
    if bad:
        print('bad objects:', bad)
        sys.exit(1)
    print('catalog OK: %d objects, node evaluation OK' % len(res))
    for x in res:
        print(' ', x)


if __name__ == '__main__':
    main()
