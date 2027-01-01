# -*- coding: utf-8 -*-
"""一键跑 ABC 的全部测试：node 内核测试、无头 Chrome 页面断言、对象目录校验。
用法：python ABC/scripts/run_tests.py"""
import os, subprocess, sys
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
steps = [
    ('dimension-engine', ['node', os.path.join(HERE, 'tests', 'dimension-engine.test.js')]),
    ('fourier', ['node', os.path.join(HERE, 'tests', 'fourier.test.js')]),
    ('observer', ['node', os.path.join(HERE, 'tests', 'observer.test.js')]),
    ('mathfmt', ['node', os.path.join(HERE, 'tests', 'mathfmt.test.js')]),
    ('surface-engine', ['node', os.path.join(HERE, 'tests', 'surface-engine.test.js')]),
    ('surface-page', ['node', os.path.join(HERE, 'tests', 'surface-page.js')]),
    ('sweep-engine', ['node', os.path.join(HERE, 'tests', 'sweep-engine.test.js')]),
    ('sweep-page', ['node', os.path.join(HERE, 'tests', 'sweep-page.js')]),
    ('fit-surface', ['node', os.path.join(HERE, 'tests', 'fit-surface.test.js')]),
    ('fit-page', ['node', os.path.join(HERE, 'tests', 'fit-page.js')]),
    ('surface-map', ['node', os.path.join(HERE, 'tests', 'surface-map.js')]),
    ('convert-engine', ['node', os.path.join(HERE, 'tests', 'convert-engine.test.js')]),
    ('convert-page', ['node', os.path.join(HERE, 'tests', 'convert-page.js')]),
    ('hub-page', ['node', os.path.join(HERE, 'tests', 'hub-page.js')]),
    ('page-check', ['node', os.path.join(HERE, 'tests', 'page-check.js')]),
    ('loop', ['node', os.path.join(HERE, 'tests', 'loop.test.js')]),
    ('loop-page', ['node', os.path.join(HERE, 'tests', 'loop-page.js')]),
    ('objects', [sys.executable, os.path.join(HERE, 'tests', 'test_objects.py')]),
]
bad = 0
for name, cmd in steps:
    print('==', name)
    r = subprocess.run(cmd)
    if r.returncode != 0:
        bad += 1
print('\n' + ('全部通过' if not bad else '%d 组失败' % bad))
sys.exit(1 if bad else 0)
