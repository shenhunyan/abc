/* loop.test.js — 「投影与信息损失」闭环数据校验 + 判分内核测试（无依赖）
 * 用法：node ABC/tests/loop.test.js
 * 校验：节点/边/任务/路径引用一致；MathMap 引用 id 真实存在；参考答案自身能通过自动判分；错误答案不会误通过。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const LG = require(path.join(__dirname, '..', 'core', 'loop-grade.js'));

const HERE = path.join(__dirname, '..');                 // ABC/
const LOOP = JSON.parse(fs.readFileSync(path.join(HERE, 'loops', 'projection-loss', 'loop.json'), 'utf8'));
/* 定义/节点来源（按优先级）：ABC/data 快照 → vendor/math-map（submodule）→ 兄弟目录 math-map（工作区） */
const SNAP_P = path.join(HERE, 'data', 'mathmap-snapshot.json');
const SUB_P = path.join(HERE, 'vendor', 'math-map', 'data');
const SIB_P = path.join(HERE, '..', 'math-map', 'data');
let DEFS, NODES;
if (fs.existsSync(SNAP_P)) {
  const snap = JSON.parse(fs.readFileSync(SNAP_P, 'utf8'));
  DEFS = {};
  for (const [id, v] of Object.entries(snap.defs)) DEFS[v.key || id] = Object.assign({ id }, v);
  NODES = snap.nodes.map(n => ({ id: n.id, k: n.k }));
} else if (fs.existsSync(path.join(SUB_P, 'defs.json'))) {
  DEFS = JSON.parse(fs.readFileSync(path.join(SUB_P, 'defs.json'), 'utf8')).defs;
  NODES = JSON.parse(fs.readFileSync(path.join(SUB_P, 'nodes.json'), 'utf8')).nodes;
} else {
  DEFS = JSON.parse(fs.readFileSync(path.join(SIB_P, 'defs.json'), 'utf8')).defs;
  NODES = JSON.parse(fs.readFileSync(path.join(SIB_P, 'nodes.json'), 'utf8')).nodes;
}
const defIds = new Set(Object.values(DEFS).map(d => d.id));
const nodeIds = new Set(NODES.map(n => n.id));

let passed = 0, failed = 0; const fails = [];
function test(name, fn) { try { fn(); passed++; } catch (e) { failed++; fails.push(name + ' → ' + (e && e.message || e)); } }
function ok(cond, msg) { if (!cond) throw new Error(msg || 'assert failed'); }

test('顶层字段齐全：id/title/nodes/paths/tasks/experiments/masteryLevels', () => {
  for (const k of ['id', 'title', 'nodes', 'paths', 'tasks', 'experiments', 'masteryLevels', 'edgeTypes']) ok(LOOP[k], 'missing ' + k);
  ok(LOOP.nodes.length >= 12 && LOOP.nodes.length <= 20, '节点数应在 12–20：' + LOOP.nodes.length);
  ok(LOOP.paths.length === 3, '3 条路径');
  ok(LOOP.tasks.length >= 15 && LOOP.tasks.length <= 30, '任务数 15–30：' + LOOP.tasks.length);
});

test('节点 id 唯一；引用 MathMap 的 id 在 defs.json 中存在；允许一个 gap 节点', () => {
  const ids = LOOP.nodes.map(n => n.id);
  ok(new Set(ids).size === ids.length, '节点 id 重复');
  let gaps = 0;
  for (const n of LOOP.nodes) {
    if (n.mathmap === null) { gaps++; ok(n.gap && n.definition, n.id + ' gap 节点要有 definition'); continue; }
    ok(defIds.has(n.mathmap), n.id + ' 引用了不存在的 MathMap 定义 ' + n.mathmap);
    ok(nodeIds.has(n.mathmap), n.id + ' 不在 nodes.json 中 ' + n.mathmap);
  }
  ok(gaps <= 1, '缺口节点最多 1 个，实际 ' + gaps);
});

test('节点的 tasks 引用都存在于 tasks；每题的 node 存在且与节点 tasks 双向一致', () => {
  const taskIds = new Set(LOOP.tasks.map(t => t.id));
  ok(taskIds.size === LOOP.tasks.length, '任务 id 重复');
  const nodeIds2 = new Set(LOOP.nodes.map(n => n.id));
  for (const t of LOOP.tasks) ok(nodeIds2.has(t.node), t.id + ' 的 node 不存在：' + t.node);
  for (const n of LOOP.nodes) for (const tid of (n.tasks || [])) ok(taskIds.has(tid), n.id + ' 引用了不存在的任务 ' + tid);
  for (const t of LOOP.tasks) {
    const n = LOOP.nodes.find(x => x.id === t.node);
    ok((n.tasks || []).indexOf(t.id) >= 0, t.id + ' 没有登记在节点 ' + t.node + ' 的 tasks 里');
  }
});

test('每条题都有 level ∈ L1..L6、type、q、a、hint、accept', () => {
  for (const t of LOOP.tasks) {
    ok(LG.LEVELS.indexOf(t.level) >= 1, t.id + ' level 非法：' + t.level);
    for (const k of ['type', 'q', 'a', 'hint', 'accept']) ok(t[k] !== undefined, t.id + ' 缺 ' + k);
    ok(['keywords', 'number', 'manual'].indexOf(t.accept.mode) >= 0, t.id + ' accept.mode 非法');
  }
});

test('置信区间：每条路径的节点与任务都存在；三条路径的节点并集覆盖全部节点', () => {
  const nodeIds2 = new Set(LOOP.nodes.map(n => n.id));
  const taskIds = new Set(LOOP.tasks.map(t => t.id));
  const expIds = new Set(LOOP.experiments.map(e => e.id));
  const covered = new Set();
  for (const p of LOOP.paths) {
    ok(p.stages.length >= 3, p.id + ' 至少 3 个阶段');
    for (const s of p.stages) {
      ok(s.title, p.id + ' 阶段缺 title');
      for (const n of s.nodes) { ok(nodeIds2.has(n), p.id + ' 引用不存在节点 ' + n); covered.add(n); }
      for (const t of s.tasks) ok(taskIds.has(t), p.id + ' 引用不存在任务 ' + t);
      for (const e of s.experiments) ok(expIds.has(e), p.id + ' 引用不存在实验 ' + e);
    }
  }
  for (const id of nodeIds2) ok(covered.has(id), '节点 ' + id + ' 没有出现在任何路径里');
});

test('边：节点内部 edges 的 to 存在、type 在 edgeTypes 里；至少 5 种不同边类型被用到', () => {
  const nodeIds2 = new Set(LOOP.nodes.map(n => n.id));
  const types = new Set(LOOP.edgeTypes.map(e => e.id));
  const used = new Set();
  for (const n of LOOP.nodes) for (const e of (n.edges || [])) {
    ok(nodeIds2.has(e.to), n.id + ' 的边指向不存在节点 ' + e.to);
    ok(types.has(e.type) || e.type === 'concept', n.id + ' 的边类型未声明：' + e.type);
    used.add(e.type);
  }
  ok(used.size >= 5, '用到的边类型只有 ' + used.size);
});

test('masteryLevels 是 L0..L6 七级且带 name/desc/evidence', () => {
  ok(LOOP.masteryLevels.length === 7, '七级');
  LOOP.masteryLevels.forEach((m, i) => { ok(m.id === 'L' + i, '第 ' + i + ' 级 id'); ok(m.name && m.desc && m.evidence, m.id + ' 缺字段'); });
});

test('参考答案（task.a）对每道自动题都能通过自己的判分规则', () => {
  for (const t of LOOP.tasks) {
    if (t.accept.mode === 'manual') continue;
    const r = LG.grade(t, t.a);
    ok(r.pass, t.id + ' 参考答案自己没过：' + r.detail + ' | a=' + t.a.slice(0, 40));
  }
});

test('空答、胡答、纯数字 0 不会误通过（manual 除外）', () => {
  for (const t of LOOP.tasks) {
    if (t.accept.mode === 'manual') { ok(LG.grade(t, '').pass === false, t.id); ok(LG.grade(t, 'done').pass === true, t.id); continue; }
    ok(LG.grade(t, '').pass === false, t.id + ' 空答不该过');
    ok(LG.grade(t, '我不知道').pass === false, t.id + ' 胡答不该过');
    ok(LG.grade(t, '0').pass === false, t.id + ' 0 不该过');
  }
});

test('判分：number 题容差与小数、负号；keywords 的 all 组「组内或、组间且」', () => {
  ok(LG.grade({ accept: { mode: 'number', value: 0.5, tol: 0.01 } }, '0.50').pass);
  ok(!LG.grade({ accept: { mode: 'number', value: 0.5, tol: 0.01 } }, '0.6').pass);
  ok(LG.grade({ accept: { mode: 'number', value: 98.55, tol: 0.3 } }, '98.6%').pass);
  ok(LG.grade({ accept: { mode: 'number', value: 1.606, tol: 0.02 } }, '约 1.61').pass);
  const task = { accept: { mode: 'keywords', any: ['几何'], all: [['方程', '坐标']] } };
  ok(LG.grade(task, '把几何对象变成方程').pass);
  ok(LG.grade(task, '几何对象变成坐标').pass);
  ok(!LG.grade(task, '几何').pass, '缺 all 组');
  ok(!LG.grade(task, '方程与坐标').pass, '缺 any');
});

test('computeMastery：节点级别 = 该节点已通过题的最高 level；全未答 → L0', () => {
  const m0 = LG.computeMastery(LOOP, {});
  for (const n of LOOP.nodes) { ok(m0[n.id].level === 'L0', n.id + ' 应为 L0'); ok(m0[n.id].passed === 0, n.id); }
  const res = {};
  res.Q01 = { pass: true }; res.Q17 = { pass: true };
  const m1 = LG.computeMastery(LOOP, res);
  ok(m1.N01.level === 'L5', 'N01 通过 L2 和 L5 → L5，实际 ' + m1.N01.level);
  ok(m1.N01.passed === 2);
});

test('全对时所有节点的通过题数 = 题目总数；gaps 清空', () => {
  const res = {};
  for (const t of LOOP.tasks) res[t.id] = { pass: true };
  const m = LG.computeMastery(LOOP, res);
  let total = 0, passed = 0;
  for (const n of LOOP.nodes) { total += m[n.id].total; passed += m[n.id].passed; }
  ok(total === LOOP.tasks.length, '题目总数一致 ' + total + ' vs ' + LOOP.tasks.length);
  ok(passed === total, '全对时全部通过');
  const g = LG.gaps(LOOP, res);
  ok(g.todoTasks.length === 0, 'todo 应为空');
});

test('gaps：未通过题列表 + 无题节点 + 只有 L1 的节点', () => {
  const m = LOOP.nodes.find(n => n.id === 'N16');
  ok(m && m.tasks.length === 0, 'N16 是没有题的节点（用于示例）');
  const g = LG.gaps(LOOP, {});
  ok(g.noTask.indexOf('N16') >= 0, 'noTask 应含 N16');
  ok(g.lowOnly.indexOf('N06') >= 0, 'N06 只有 L1 题');
  ok(g.todoTasks.length === LOOP.tasks.length, '未答时全在 todo');
});

test('MathMap 定义条目文本可用于页面展示（抽查 def_215 的 d 字段非空）', () => {
  for (const n of LOOP.nodes) {
    if (!n.mathmap) continue;
    const def = Object.values(DEFS).find(d => d.id === n.mathmap);
    ok(def && def.d && def.d.length > 20, n.id + ' 的 MathMap 定义缺少正文');
    ok(def.e && def.e.length > 4, n.id + ' 的 MathMap 定义缺少 e 字段');
  }
});

console.log('\nloop 测试：' + passed + ' 通过，' + failed + ' 失败');
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
