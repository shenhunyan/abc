# ABC · A Beautiful Curve — 维度实验室 v0.10 · 曲面实验室 v0.11 · 生成器 v0.12 · 拟合/地图 v0.13 · 转换/鲁棒 v0.14 · 首页 v0.15 · 独立化 v0.16 · git + submodule v0.17 · M3 扩展 v0.19

> 按 `长期工作计划.md` §11 实现：ABC 独立工程 + 数学对象标准 + 无 DOM 的 N 维计算内核 + 维度实验室九个实验（A–I），对应标准实验 D01–D03、D05–D12（D04 由实验 B 的三视图覆盖）。
> v0.4 拖拽改观察方向、透视三维视窗、三叶结投影（D09）；v0.5 高维球切片（D08）与增强 SVG 导出；v0.6「一个投影，多个三维来源」（D11）；v0.7 傅里叶曲线的高维来源（D10）与自动寻找观察方向（D12）；
> **v0.8 第一个跨项目闭环「投影与信息损失」**：`ABC/loops/projection-loss/`（16 节点 / 3 路径 / 25 题 / 9 实验入口，MathMap 定义按 id 引用、不复制正文）。
> **v0.9 公式全部改成课本 / 论文 / 手写风格**：新增 `core/mathfmt.js`（受限 LaTeX 子集 → 原生 MathML，零依赖、离线可用）；九个实验的「数学表达」与观察基矩阵、滑块标签、闭环里的 25 道题与节点说明，全部不再用 `[a, b]`、`Γ(t)=(cos t, …)` 这类代码式写法。
> **v0.10 节点学习页（五段式）样板**：每个知识节点可以有 `content/<nodeId>.json`（直觉 / 讲解 / 例子+反例 / 动手（带预设的实验）/ 小练（送分题）→ 检验），页面内嵌，不再“只指路不教”；目前只写了 `N10 线性映射（核与像）` 一个样板（`status: draft`），其余 15 个节点显示「讲解待补」。
> 未改动 `fit-engine/` 与 `math-map/` 任何文件；MathMap 的「投影」词条尚未补，闭环里以显式**缺口节点 N15** 标注（自拟最小定义）。

> **线上地址**：https://shenhunyan.github.io/abc/ （总入口 `index.html` = 首页）· 仓库 https://github.com/shenhunyan/abc
>
> 线上页面：`abc-hub.html`（同 `index.html`）· `surface-lab.html` · `sweep-lab.html` · `surface-fit.html` · `surface-convert.html` · `surface-map.html` · `projection-loop.html` · `dimension-lab.html`（全部 200，2027-01-01 实测）

## 怎么打开

| 方式 | 路径 |
|---|---|
| **总入口（单文件，零依赖）** | `dist/abc-hub.html` |
| 总入口（开发版） | `labs/index.html` |
| 维度实验室（单文件，零依赖） | `dist/dimension-lab.html` |
| 维度实验室（开发版） | `labs/dimensions/index.html` |
| **曲面与实体实验室（单文件，零依赖）** | `dist/surface-lab.html` |
| 曲面实验室（开发版） | `labs/surfaces/index.html` |
| **形态生成器 · 扫掠（单文件，零依赖）** | `dist/sweep-lab.html` |
| 形态生成器（开发版） | `labs/surfaces/sweep.html` |
| **曲面拟合 · 反求（单文件，零依赖）** | `dist/surface-fit.html` |
| 曲面拟合（开发版） | `labs/surfaces/fit.html` |
| **曲面分类地图（单文件，零依赖）** | `dist/surface-map.html` |
| 曲面分类地图（开发版） | `labs/surfaces/map.html` |
| **表达转换 · 隐式/参数/网格（单文件，零依赖）** | `dist/surface-convert.html` |
| 表达转换（开发版） | `labs/surfaces/convert.html` |
| **闭环「投影与信息损失」（单文件）** | `dist/projection-loop.html` |
| 闭环（开发版） | `loops/projection-loss/index.html` |
| 看实验截图 | `dist/_shot_A.png` … `_shot_I.png` |

## 目录

```
ABC/
├── core/
│   ├── dimension-engine.js   N 维线性代数、Givens 旋转、正交/透视/线性投影、曲线采样（无 DOM）
│   ├── surface-engine.js     曲面内核（v0.11）：隐式二次曲面 / 高度场的分类、截面、线框采样、公式文本（无 DOM）
│   ├── sweep-engine.js       形态生成器内核（v0.12）：截面+路径+扭转/缩放 → S(u,v)，旋转最小标架、折叠判据、自交粗筛（无 DOM）
│   ├── expr-curve.js         表达式曲线（v0.12）：用受限表达式写截面/路径（复用 core/expr.js，无 DOM）
│   ├── fit-surface.js        曲面拟合内核（v0.13）：一般二次曲面 10 系数齐次最小二乘 + Jacobi 特征 + 分类（无 DOM）
│   ├── surface-catalog.js    曲面对象库（v0.13）：20 个对象 × 6 维标签 + search/facets（无 DOM）
│   ├── convert-engine.js     表达转换内核（v0.14）：隐式→参数式→三角网格；三种误差口径（无 DOM）
│   ├── lab-registry.js       实验登记表（v0.15）：7 个实验 × 3 组（无 DOM）
│   ├── expr.js               受限数学表达式解析器（递归下降，无 eval / new Function）
│   ├── fourier.js            平面闭合轮廓的实傅里叶分析、部分和、高维提升、对角观察基（无 DOM）
│   ├── observer.js           观察方向搜索：四维双频/三叶结、四个目标函数、网格扫描 + 局部细化（无 DOM）
│   ├── mathfmt.js            LaTeX 子集 → 原生 MathML（课本/论文风格公式；零依赖，无 DOM 可测）
│   └── loop-grade.js         闭环验证题判分（keywords / number / manual）+ 掌握等级 + 缺口清单（无 DOM）
├── loops/projection-loss/content/   节点学习页内容（每个节点一个 <nodeId>.json，五段式）
├── objects/catalog.json      六个标准对象（圆 / 螺旋 / 四维双频 / 超立方体 / 三叶结 / 方波傅里叶提升），带维度四分与验证状态
├── schema/math-object.schema.json   对象 JSON Schema v0.1
├── labs/dimensions/
│   ├── index.html            维度实验室页面
│   └── app.js                A–I 九实验界面 + 悬停联动 + 配置导入导出 + PNG/SVG
├── labs/surfaces/            曲面与实体实验室（v0.11）+ 形态生成器（v0.12）
│   ├── sweep.html · sweep.js 扫掠界面：路径/截面/扭转/缩放 + 表达式输入 + 折叠提示
│   ├── fit.html · fit.js     拟合界面：点云（9 来源 × 噪声）→ 10 系数拟合 → 分类 → 线框
│   ├── map.html · map.js     分类地图：搜索 + 族/次数/拓扑/生成方式筛选 + 卡片 + 实验室入口
│   ├── convert.html · convert.js 转换页：来源 7 个 + 细分数滑块 + 三角网格叠加 + 三种误差 + OBJ 导出
│   ├── index.html            曲面实验室页面（三维线框 + 水平截面）
│   └── app.js                九预设（球/椭球/单叶/锥/双叶/柱/椭圆抛物面/马鞍/高斯）+ 参数滑块 + 截面联动
├── labs/index.html · hub.js  总入口首页（v0.15）：7 个实验 · 3 个方向 · 从 lab-registry 渲染
├── loops/projection-loss/    第一个闭环（v0.8）
│   ├── loop.json             数据源：16 节点 / 3 路径 / 25 题 / 9 实验
│   ├── content/N10.json      节点学习页内容（五段式，样板：线性映射）
│   ├── loop-data.js          由 build_loop.py 生成（loop.json + MathMap 定义摘录 + content）
│   ├── index.html · app.js   闭环页面（路径 / 节点 / 验证 / 实验 / 我的证据 + 学习页）
├── scripts/
│   ├── build_single.py       把模块内联成 dist/dimension-lab.html
│   ├── build_surface.py      把模块内联成 dist/surface-lab.html
│   └── build_loop.py         生成 loop-data.js + dist/projection-loop.html
├── dist/
│   ├── dimension-lab.html    维度实验室构建产物
│   └── projection-loop.html  闭环构建产物
├── tests/
│   ├── dimension-engine.test.js  Node 数值验收（14 组）
│   ├── fourier.test.js           D10 内核测试（13 组）
│   ├── observer.test.js          D12 内核测试（12 组）
│   ├── page-check.js             无头 Chrome 界面断言（99 条，含 MathML 排版断言）
│   ├── mathfmt.test.js           LaTeX→MathML 转换测试（15 组）
│   ├── loop.test.js              闭环数据一致性 + 判分内核（14 组）
│   ├── loop-page.js              闭环页面无头断言（58 条，含公式 DOM 断言）
│   ├── surface-engine.test.js    曲面内核验收（79 条：分类 / 截面 / 线框残差 / 错误路径）
│   ├── surface-page.js           曲面页面无头断言（32 条）
│   ├── sweep-engine.test.js      形态生成器内核验收（36 条：标架 / 保形 / 折叠 / 自交 / 曲线表达式）
│   ├── sweep-page.js             形态生成器页面无头断言（17 条）
│   ├── fit-surface.test.js       曲面拟合内核验收（42 条：特征分解 / 拟合还原 / 带交叉项 / 加噪 / 错误路径）
│   ├── fit-page.js               拟合页面无头断言（19 条）
│   ├── surface-map.js            分类地图页面无头断言（17 条）
│   ├── convert-engine.test.js    表达转换内核验收（43 条）
│   ├── convert-page.js           转换页面无头断言（19 条）
│   ├── hub-page.js               首页无头断言（16 条）· 含 dist 产物存在性检查
│   └── test_objects.py           对象目录 schema 与表达式求值（15 对象，含 9 个隐式曲面）
└── README.md · 长期工作计划.md
```

## 运行测试

```bash
python ABC/scripts/build_single.py           # 重建维度实验室单文件
python ABC/scripts/build_surface.py          # 重建曲面实验室单文件
python ABC/scripts/build_loop.py             # 重建闭环数据与单文件（改 loop.json 后跑）
python ABC/scripts/run_tests.py              # 全部：14+13+12+16+79+32+36+17+51+25+17+43+19+16+103+14+58+15
```

## dimension-engine API（v0.1.0）

见 `core/dimension-engine.js` 末尾导出对象。约定：向量 `number[]`、矩阵行主序 `number[][]`、角度弧度；维数/NaN/零向量/非正交基一律抛带 `code` 的 Error（`BAD_VECTOR` `DIM_MISMATCH` `ZERO_VECTOR` `BAD_AXES` `BAD_BASIS` `NOT_ORTHONORMAL` `BAD_DIM` `BAD_ANGLE` `BAD_CURVE` `BAD_CAMERA`）。

| 类别 | 函数 |
|---|---|
| 向量 | `createVector(n, fill?)` `dot` `norm` `normalize` `scale` `add` `sub` `distance` |
| 矩阵 | `identity(n)` `transpose` `multiplyMatrix` `multiplyVector` |
| 旋转 | `createRotation(n,i,j,theta)` `rotatePlane(v,i,j,theta)` `rotatePlanes(v, moves)`（Givens，任意 n，右乘列向量） |
| 正交化 | `gramSchmidt(vectors)` `isOrthonormal(basis, tol?)` |
| 投影 | `projectOrthographic(v, basis)` `projectLinear(v, matrix, bias?)` `projectPerspective(v, {eye,target,up,fov,near,aspect})` |
| 曲线 | `sampleCurve(fnOrObj, {tMin,tMax,samples})` `projectSamples` `pathArea` |

## 表达式（`core/expr.js`）

支持：`t` 与自定义参数名、`pi e tau`、`+ - * / ^`、`sin cos tan asin acos atan sinh cosh tanh exp log ln sqrt abs sign floor ceil round pow min max`。
优先级：`-t^2 = -(t^2)`，`2^3^2 = 2^(3^2)`。**不走 eval / new Function**；未知标识符与语法错直接抛 `ExprError`。
`compileCurve(coords, ['t','a'])` 返回 `(env) => number[]`。

## fourier.js（D10 内核，v0.1.0）

约定：轮廓点 `[[x,y],…]`，均匀参数 `u∈[0,1)`，一圈。

| 函数 | 作用 |
|---|---|
| `shape(name, N)` | 五种轮廓 + 方波参数化正方形：`circle` `square`（逐边匀速，系数按 1/k² 衰减） `triangle` `star`（R=1,r=0.45） `heart` `squarejump`（按角匀速，坐标在四角跳变，系数按 1/k 衰减；采样整体错开半步） |
| `analyze(points, maxK)` | 实 DFT：`c0`、每阶 `{k, a:[ax,ay], b:[bx,by], energy, amp}`；`energy_k = (|a_k|²+|b_k|²)/2` |
| `select(A, K, mode)` | `'energy'` 取能量最大的 K 项；`'order'` 取 k=1..K；返回按 k 升序 |
| `evaluate(A, terms, u)` | 部分和 `γ_K(u)` |
| `lift(A, terms, u)` | 高维来源 `Γ(u)=(v_1(u),…,v_K(u))∈R^{2K}`，每个谐波占一对独立坐标 |
| `diagonalBasis(K)` | 对角观察平面正交基 `b1=(1,0,1,0,…)/√K`、`b2=(0,1,0,1,…)/√K`；`projectOrthographic(lift) × √K = evaluate`（测试至 1e-12） |
| `meanSquare` `energyOf` `maxDeviation` `polylineDistance` | Parseval 校验与「点到折线」最大偏差 |

要点（都有测试）：
- **Parseval**：`c0² + Σ energy_k = mean|γ|²`（N=360、k≤180 时误差 <1e-9；方波 `squarejump` 到 k=179 仍差 ~1e-5，因为它是分段跳变、残差全在 k>179 的高频；面板上显示的是 k≤60 的截断和，不要把差值当 bug）。
- **系数衰减**：`square`（逐边匀速）是分段线性的，`a3/a1 ≈ 1/9`、`a5/a1 ≈ 1/25`；`squarejump` 是分段常数的方波，按 1/k 衰减，部分和会出现 Gibbs 过冲（K=4 时 `max‖γ_K‖ = 1.606 > √2 = 1.414`）。
- **心形**只有 k=1..4 四个非零谐波，K=4 时偏差 ≈ 0（浮点 1e-15）。
- **K 增大**（能量模式）：正方形 K=1→8 能量 98.55%→99.997%，最大偏差 0.1894→0.0251（不单调到 0：角点不可导）。

## observer.js（D12 内核，v0.1.0）

约定：360 个等距采样、不含重复端点；四维双频用观察基 `b1=(cosα,0,sinα,0)`、`b2=(0,cosβ,0,sinβ)`，α,β∈[0°,180°]；三叶结用观察方向 `d=(cos el·cos az, cos el·sin az, sin el)` 张成的视线，投影到 `d⊥` 的正交归一基（`planeBasis3`）。

| 函数 | 作用 |
|---|---|
| `points(obj)` | 采样缓存（`harmonic4d` / `trefoil`） |
| `project(obj, params, pts?)` | 按观察参数投影出二维点 |
| `measure(obj, params)` | 一次给出 `{area, variance, sep, collisions, crossings, points}` |
| `metricValue(obj, metric)` | 单指标（`area` `variance` `sep` `crossings`） |
| `search(obj, metric)` | 5° 网格扫描（双频 36×36、三叶结 36×19）+ 局部细化（8 轮步长减半）→ `{grid, gridBest, best}` |
| 目标函数 | `area`：`|有向面积|`（卷绕数 2 会重复计入）；`variance`：点云方差；`sep`：相隔 ≥12 采样的点对投影后最小距离；`crossings`：投影折线严格自交数 |

已验证的地形事实（见 tests/observer.test.js 与 page-check.js）：
- **双频 · 面积**：最优在 (90°,90°)，值 2π≈6.2819（是 (0,0) 的 π 的 2 倍，但那里绕两遍、点对大量重合）；(0,0) 是圆，面积 π。
- **双频 · 方差**：对一切方向恒为 1 —— 目标函数选不出任何方向（网格极差 <1e-9）。
- **双频 · 分离度**：最优在 (0°,0°)（0.2091，圆、0 碰撞）；(90°,90°) 为 0（540 对碰撞）。
- **双频 · 自交数**：网格最优 9，细化后 33（细化把方向推到接近退化处，更多重合交叉）→ 面板显示「当前/搜索最优/碰撞对/自交」，并注明「该目标下的局部最优」。
- **三叶结 · 面积**：最优在俯视 el=±90°（≈π）；**方差**最大 0.5；**自交数**最优 7；**分离度**最优 ≈ el=60°（0.0155）。



## 节点学习页（v0.10 样板）

**问题**：闭环原本像“考 + 指路”——节点里只有 MathMap 的 300 字定义（平均 280 字）+ 验证题，用户得自己离开去翻书再回来。**解法**：给每个节点一个 `content/<nodeId>.json`，页面内嵌五段式讲解。

| 段 | 字段 | 内容（以 N10 线性映射为例） |
|---|---|---|
| ① 直觉 | `intuition` | 一句话说人话（投影是一台“压扁”的机器） |
| ② 讲解 | `explain[]` | 5 段递进各带小标题：现象 → 为什么线性 → 核与像（秩–零化度） → 投影的特殊性 → 三个易混点 |
| ③ 例子 | `example{title,q,steps[],answer}` + `counterexample{title,p}` | 带 5 步的例题 + 反例（平移不是线性映射） |
| ④ 动手 | `hands[{exp,preset,title,see}]` | 指向维度实验室带预设的链接：`dimension-lab.html#A/A_90`、`#C/C_twice`、`#G` |
| ⑤ 小练 | `practice[{id,type,q,accept,a,explain}]` | 3 道送分题（判断/填空），即时判分 + 看解释 |
| ⑥ 检验 | 自动取 `loop.json` 里该节点的 `tasks` | 原有 L2–L6 验证题链接 |
| 折叠 | MathMap 原文定义 | 放在最下面 `<details>`，不挡路 |

**构建**：`content/*.json` → `build_loop.py` 打包进 `loop-data.js` 的 `window.__LOOP_CONTENT__`；`app.js` 的 `renderNodes()` 在 `S.nodeView` 非空时渲染学习页（`#nodes/N10` 直接进）。

**已知边界**：
- 目前**只有 N10 一个节点**有 `status: draft` 内容（页面顶部有黄色“草稿·待审”条）；其余 15 个节点显示「讲解还没写」 + 仍可看定义和做题。
- `knowledge.json` 的 125 条知识点（平均 533 字）还没接进来——那些是“送分题级别”的格子级内容，和闭环 16 个概念节点不是一套 id，需要做一次映射才能挂。
- 实验链接带预设依赖维度实验室的 `#实验/预设` hash（v0.10 新增 `applyHash`）；直接双击 `dimension-lab.html` 也认这种 hash。

## 公式排版：课本 / 论文 / 手写风格（v0.9）

**规则（以后新加公式照此办）**：页面上凡是数学公式，都不写成代码式的 `Γ(t)=(cos t, sin t)`、`[1, 0]`、`a_k`：
- 用 **原生 MathML**（Chrome/Edge/Firefox/Safari 都支持，零依赖、离线可用；不引 MathJax / KaTeX）。
- 数学体用 `"Cambria Math","STIX Two Math","Latin Modern Math","Times New Roman",serif`（17 世纪以来的数学排版惯例：变量斜体、函数名正体、分数线/根号/上下标都是排版出来的）。
- 源码里只写 LaTeX 源码（`eqTex`、`$...$`），由 `core/mathfmt.js` 转成 MathML。

| 位置 | 改动 |
|---|---|
| 维度实验室九个实验 | 每个实验的 `eq` → `eqTex`（LaTeX）；「数学表达」区用 `<div class="eqbox"><math display="block">…</math></div>`，多行长公式用 `\n` 分行（C / E / H / I） |
| 观察基 / 投影矩阵 | 从 `[1, 0, …]` 文本改成 `<mtable>` 真矩阵，外加 `∈ R^{2×4}` 的维数标注；标题改为「观察基（行 = 观察方向，列 = 原空间坐标）」 |
| 滑块标签（C / I 的 α、β） | 行内 `$u = x\cos\alpha + z\sin\alpha$` → `<math display="inline">` |
| 闭环 25 道题 / 16 节点说明 / 9 个实验卡 | `loop.json` 里对应字段写 `$...$`；页面 `mtext()` 把 `$...$` 段转成行内 MathML，其余文字照常转义 |
| 判分 | `loop-grade.js` 加 `plain()`：判分前先把 LaTeX 去掉（`\alpha→α`、`\frac{a}{b}→a/b`、`\sqrt{2}→√2`、`\dim→dim`、`^\circ→°`…），所以用户写文字或写公式都能判 |

**`mathfmt.js` 支持的 LaTeX 子集**：`\frac \dfrac \sqrt{} \sqrt[n]{} ^ _`、`\text \mathrm \mathbf \mathcal \mathbb`（R→ℝ 等）、`\vec \bar \hat`、`\left( \right)`、`\sum \prod \int`（上下限用 `munder/mover`）、`\begin{matrix|pmatrix|bmatrix|vmatrix}…\end{…}`、`\xrightarrow{标注}`、希腊字母与 `\cdot \times \le \ge \ne \approx \in \to \mapsto \Rightarrow \Leftrightarrow \perp \cong \simeq \equiv \subset \infty \partial \nabla \emptyset \forall \exists`、函数名 `\cos \sin \tan \det \dim \ker \rank \span \max \min \exp \log \ln`。未知命令按正体输出原名，不吞字符。

**已知边界（如实）**：
- 这是**受限子集**，不是完整 LaTeX：没有 `\begin{aligned}` 多行对齐、没有 `\overbrace`、没有字体包；矩阵内空格靠 CSS 的 `mtd` 间距，不追求 TeX 级微排。
- `eqbox` 在窄面板（约 470px 宽）里长公式会横向滚动（`overflow-x:auto`），不会自动折行；所以长公式已手工拆成 2–3 行。
- canvas 画布上的短标注（如「二维投影 (u, v)」、「r = 0.9165」）仍是普通文字：canvas 不渲染 MathML，公式只出现在 DOM 面板里。
- MathML 依赖浏览器原生支持（Chrome 109+ / Firefox / Safari 都行）；不支持 MathML 的老浏览器会退化成普通文本（不崩）。

## 闭环「投影与信息损失」（v0.8）

**一个完整的学习闭环**：路径（3 条：科班 / 工程实验先行 / 直觉捷径）→ 节点（16 个，直接引用 MathMap 定义 id）→ 实验（9 个，链接到维度实验室 `#A`…`#I`）→ 验证（25 题，L1–L6 六级）→ 掌握等级 + 缺口清单。

| 项 | 值 |
|---|---|
| 数据源 | `loops/projection-loss/loop.json`（改它 → `python ABC/scripts/build_loop.py`） |
| 节点 | 16 个；15 个引用 MathMap v1.36 真 id（`def_204/160/072/073/208/210/212/213/214/215/012/216/078/116/209`），1 个缺口 `N15 投影（正交投影）` 自拟定义 |
| 边 | 22 条有向依赖，声明的边类型 10 类（definition / proof / compute / intuition / practice / alternative / analogy / generates / boundary / concept）；本闭环实际用到 5 种：definition×15、compute×3、proof×2、analogy×1、concept×1 |
| 路径 | 3 条；P1、P2 都覆盖全部 16 节点 25 题；P3 走 5 节点 8 题（半天） |
| 题 | 25 道：L1×1、L2×10、L3×5、L4×5、L5×2、L6×2；判分 keywords×18 / number×5 / manual×2 |
| 证据 | 只存本机 `localStorage` 键 `abc-loop-projection-loss-v1`，可导出/导入 JSON（`{loop, results}`） |
| 判分 | `core/loop-grade.js`：keywords（any 至少一个 + all 每组至少一个 + alt 备选写法）、number（抽出所有数，任意一个落在容差内即通过，容许写过程）、manual（自报） |
| 链接 | 实验 `dimension-lab.html#X`；MathMap 定义 `math-map.html#d/def_215`（已实测能打开到定义弹窗） |

**闭环里最值得看的几道题**（都已有数值断言或页面断言）：
- Q03 圆 θ=60° 的短半轴 = 0.5（计算结果来自 `dimension-engine` 实算 720 点）；
- Q13 投影 R³→R² 的秩 2、核 1；Q18 秩–零化度 R⁵→R² 核维 = 3；
- Q20 正方形（逐边匀速）K=1 能量保留 ≈98.55%；Q22 方波 K=4 最大半径 ≈1.606 > √2（Gibbs）；
- Q11 双频曲线 (90°,90°) 处一点对应 2 个原像；Q24 构造一条与 G 不同的三维来源（任取 z(s)）；
- Q25 开放：说出一种不用能量的谐波选取方法并说明代价。

**已知边界**：
- 判分是学习自检，不是防作弊：keywords 只是要点命中，同义改写可能漏判；页面每题都给了「看参考答案」与「提示」，自报题（manual）只记 `done`。
- 闭环只做「投影与信息损失」一个主题，不覆盖 MathMap 其余 200+ 定义；MathMap 的「投影」词条缺口用 N15 明说，未擅自改 `math-map/data/defs.json`。
- 入口链接是相对路径：`dist/projection-loop.html` 里的实验链接是 `dimension-lab.html#X`（同目录），MathMap 是 `../../math-map/math-map.html#d/…`；单独拷走 `projection-loop.html` 时这两个链接会失效（其余功能仍离线可用）。
- 勾选状态、作答、掌握等级只在当前浏览器；换浏览器要导入证据 JSON。

## 九个实验（对应计划 §11 与标准实验 D01–D12）

| 实验 | 对象 | 操作 | 验收（已自动化） |
|---|---|---|---|
| **A 圆 → 椭圆 / 线段**（D01·D02） | `Γ(t)=(cos t, sin t, 0)` | 绕 Y 轴 XZ 转 φ、绕 X 轴 YZ 转 θ → 投 XY | θ=0 圆；θ=45° 短半轴 0.7071；θ=90° 退化线段 |
| **B 螺旋线三视图**（D03·D04） | `(cos t, sin t, a t)` | 调螺距 a、圈数 n、观察旋转 | XY 半径恒 1；XZ z 跨度 = a·2πn |
| **C 四维双频曲线**（D05·D06） | `(cos t, sin t, cos 2t, sin 2t)` | 六个坐标平面旋转 + 观察基 α,β | 圆 / 八字 / 内环 / 绕两遍；范数恒 √2；t 与 t+π 投影重合 |
| **D 四维超立方体**（D07） | `[−1,1]⁴` | 四维旋转 → 三维 → 二维 | 16 顶点 32 边、边长恒 2、顶点范数恒 2 |
| **E 三叶结投影**（D09） | `Γ(t)=((2+cos3t)cos2t,(2+cos3t)sin2t,sin3t)/3` | 绕 X 轴倾斜 α 后投 XY；交叉点标出 | α=0/30/60/90° → 0/3/4/2 个交叉 |
| **F 高维球切片**（D08） | `Σxᵢ² ≤ 1` 与 `xₙ = h` | n=3/4/5；拖 h | `r=√(1−h²)`；h=±1 退化点 |
| **G 一个投影，多个三维来源**（D11） | 轮廓 γ(s) + 三维来源 `(x,y,z(s))` | 轮廓（圆/八字/三叶花边）· Z 高度（拱/波纹/帐篷）· 振幅 · 扭转 | 三种 z 的 XY 投影完全相同；三维距离 ≥ 二维 |
| **H 傅里叶曲线的高维来源**（D10） | 轮廓 γ(u) 与 K 项部分和 `γ_K = c0 + Σ_{k∈S}(a_k cos 2πku + b_k sin 2πku)` | 轮廓（圆/正方形/三角/五角星/心形/方波正方形）· K=1..12 · 选取方式（按能量 / 按阶） | 环境维度 2K、对角基投影 ×√K 还原；K=1→8 能量 98.55%→99.997%、偏差 0.1894→0.0251；心形 K=4 偏差 0；方波 K=4 过冲 1.606>√2；Parseval=mean|γ|² |
| **I 自动寻找观察方向**（D12） | 四维双频 / 三叶结 × 目标函数（面积 / 方差 / 分离度 / 自交数） | 拖当前方向；「跳到搜索最优」；热图显示 5° 网格地形 | 面积最优 (90°,90°)=2π；分离度最优 (0°,0°)=0.209；方差恒 1；自交数最优 33；三叶结面积俯视 π、方差 0.5、自交 7 |

界面每实验必备：可操作参数滑块 · 实时可视化（2D + 3D）· 数学表达 · 数学定义在 `objects/catalog.json` · 不变量/性质面板 · 退化/反例 · 「先预测，再验证」折叠问答 · 复位 · 播放/暂停 · 配置导入导出 · PNG/SVG 导出 · 悬停跨视图联动。
**H、I 的 2D 画布**：蓝实线 = 当前（部分和 / 当前方向的投影）；灰虚线 = 目标轮廓 γ（H）；橙虚线 = 搜索最优方向下的投影（I）。

## 已知边界（如实）

- 三维视窗**只做点/线框，没有消隐与深度排序**；透视下前后线段会交叉，符合数学但不美观。
- **H 的 3D 视窗只画高维来源的前 3 个坐标 `(v10, v11, v20)`**（即第 1 谐波的两分量 + 第 2 谐波的第一分量），不是 R^{2K} 的可旋转视图；K=1 时它在 z=0 平面里。这是演示性切片，不是完整高维可视化。
- **H**：`analyze` 最多取 `maxK=60` 阶、Nyquist 项（k=180）未计入，所以 `squarejump` 的 Parseval 有截断缺口（面板注明 k≤60）；`'order'` 模式对正方形会选到零谐波（k=2,4,6…），所以用能量模式做对比更合适。能量选择是贪心（按单个谐波能量排序），不是最优 K 项子集搜索。
- **I**：`search` 是 5° 网格 + 局部细化，只保证该目标下的局部最优；`sep` 的「相隔 ≥12 采样」和 0.05 碰撞阈值是人为约定；`area` 用的是有向面积绝对值，卷绕数为 2 时会计入两次（面板写明）；`crossings` 是折线严格自交计数（没有消隐、不是结的交叉数，按 360 点折线统计），ε 阈值会随着近退化方向给出很多重合交叉（所以双频的自交数最优 33 是数值事实，不代表「最有信息量」）；对双频曲线，方差恒为 1 说明这个目标函数在该对象上完全失效（这本身是教学点）。
- F 对 n=4/5 的高维球切片在二维画布上只画截面边界圆；透视相机在 n=4 已测但无界面入口。
- 采样 361 点：极值统计有 ~1e-4 误差（如短半轴 0.70709 vs 0.70711），解析公式给出的值在面板上单独标注。
- 未接 `fit-engine`（H 的傅里叶系数是从采样点直接做的实 DFT，未调用 fit-engine 的 `fitFourier`/`dftChain`；fit-engine 的 `fitFourier` 用 `t∈[0,1]` 的 `cos 2πkt` 基底，与本模块一致，接入可以作为后续验证而非重写）；未做图片输入/轮廓提取。
- 未创建 git 提交；ABC 目录尚未纳入仓库。

## 曲面与实体实验室（v0.11，ABC-04 第一批）

**问题**：维度实验室只有曲线；ABC-04 的第一批对象是"隐式曲面"—— `F(x,y,z)=0` 这类用方程而不是参数方程给出的面。这一版用**二次曲面 + 高度场**两类做最小闭环，验证"分类 → 截面 → 退化"的实验流程。

| 项 | 值 |
|---|---|
| 文件 | `labs/surfaces/index.html` + `app.js`；内核 `core/surface-engine.js`（无 DOM）；单文件 `dist/surface-lab.html` |
| 预设 | 球面、椭球面、单叶双曲面、双锥面、双叶双曲面、椭圆柱面、椭圆抛物面、双曲抛物面（马鞍面）、二维正态密度曲面 |
| 控件 | 半轴 a/b/c、常数 λ、柱高 H、峰值 A、σx/σy、截面高度 h、视角 yaw/pitch、平方项符号 +++/++−/+−−/−−−、透视/正交 |
| 交互 | 拖三维画布旋转视角；拖二维画布改截面高度；三维画布悬停显示点坐标与残差 F；配置导出/导入；PNG / SVG 导出 |
| 数学 | 分类只看 (p,q,λ) 的符号（Sylvester 惯性定理）；水平截面由 `slice()` 给出 椭圆 / 双曲线（实轴 x 或 y）/ 两条直线 / 一个点 / 空集 五种；线框采样点必须满足 `|F| < 1e-9` |

**已验证的事实**（`tests/surface-engine.test.js` 79 条 + `tests/surface-page.js` 32 条）：
- 球面 `z=0.3` 截圆半径 √0.91；单叶 `z=0` 截圆半径 √0.5；双叶 `|z| < √0.5` 空集、`|z|=√0.5` 一个点、`z=1` 截圆半径 √0.5；
- 锥面 `z=0` 是顶点（一个点）、`z=0.5` 截圆半径 0.5；马鞍面 `z=0` 两条直线、`z>0` 双曲线实轴沿 x、`z<0` 沿 y；
- 高斯 `z=h` 等密度线是椭圆 `(x/σx)²+(y/σy)² = 2 ln(A/h)`，`h ≥ A` 为空（峰顶一个点）；
- 整体乘 −1（s → −s，λ → −λ）不改变点集，分类不变（三条 λ 都验过）；
- 椭圆柱面 `z=H+0.1` 空集；线框全部采样点残差 < 1e-9（实测 ~1e-16）；
- 配置导出 → 导入后截面对象逐字段一致；`applyHash('#one/cone')` 能把 λ 置 0。

**已知边界**（如实）：
- 三维视窗是**线框**（Canvas 2D 透视/正交投影），**没有消隐、没有面着色、没有深度排序**；与维度实验室同一路线。
- 高维/拓扑曲面（环面、莫比乌斯带、克莱因瓶、极小曲面、NURBS、SDF 组合）**尚未做**——本版只有对角型二次曲面与两个高度场族。
- 二次曲面的"一般型"（交叉项 xy/xz/yz）没有做：内核只用对角型 `s1 x²/a² + s2 y²/b² + s3 z²/c² = λ`；一般型的归类等价于对 3×3 对称矩阵做正交对角化，属于下一版（ABC-07 线性代数实验室的范围）。
- 截面二维画布只画 `z = h` 这一族水平截面；`x = c` / `y = c` 的截面未做。
- 未接 MathMap 的 `二次曲面` 定义条目做回链；`sc: research` 的 9 个曲面定义（`def_010` 等）与对象目录之间尚未建映射。
- 与 fit-engine 未接：曲面拟合（从点云反求二次曲面）属于后续版本，本版只有正向"参数 → 曲面"。
- `docs/` 尚无曲面实验室的设计文档；数学约定写在本 README 与内核注释里。

## 形态生成器 · 扫掠（v0.12，ABC-04 第二代）

**问题**：曲面实验室（v0.11）是"给定方程 → 看它长什么样"；v0.12 反过来——**给定截面、路径、扭转、缩放，生成一个曲面**，即此前讨论的"三个函数构造曲面"。

`S(u,v) = γ(v) + s(v)·[ C₁(u)·e₁(v) + C₂(u)·e₂(v) ]`，其中 `e₁,e₂` 是路径法平面内的**旋转最小标架**（double reflection，不是 Frenet）。

| 项 | 值 |
|---|---|
| 文件 | `core/sweep-engine.js`（无 DOM）、`core/expr-curve.js`（无 DOM）、`labs/surfaces/sweep.html` + `sweep.js`、`dist/sweep-lab.html` |
| 路径 5 种 | 直线（→拉伸）、圆弧（→旋转体）、螺旋线（→扭管）、S 形曲线、三叶结路径 |
| 截面 5 种 | 圆、椭圆、正方形、四角星、泪滴形 |
| 变化律 | 扭转 `θ(v)`（总扭转角 × v）、缩放 `s(v)`（常数或函数） |
| 任意曲线 | 勾选「启用表达式」后 5 个输入框可写受限表达式（变量 u / v），走 `core/expr.js`，**不用 eval** |
| 判定 | 保形不变量 `max‖S−γ‖−s|C|`（应为 0）；**折叠判据** `max s·κ > 1`（管道内壁翻出）；自交候选粗筛；路径长 / 截面周长 / 数值曲面面积 |

**已验证的事实**（`tests/sweep-engine.test.js` 36 条 + `tests/sweep-page.js` 17 条）：
- 5 种路径的标架逐点正交归一（误差 < 1e-9）；直线标架恒定；螺旋线相邻帧 e₁ 内积 > 0.5（旋转最小，无 Frenet 翻转）；
- 7 个预设的保形不变量误差 < 1e-9（实测 1e-16 量级）；扭转不改变到路径的距离（同一截面扭转 0 与 1.3 rad 径向距离一致）；
- 圆柱（直线×圆）：面积 2π、周长 2π、路径长 1、半径恒 1；
- 半圆环（圆弧半径 1 × 圆半径 1）：面积 ≈ 2π² = 19.739（实测 19.732，64×128 网格）；
- 折叠判据：圆柱 max s·κ=0 不折叠；单位圆环 s·κ=1 临界不折叠；`folded` 预设 s=1.6 判折叠；s=0.99 不折叠；
- 自交粗筛：正常圆柱 0 候选；大半径螺旋管（s=0.95）检出候选（截断于 40）；
- 表达式截面 `(cos 2πu, sin 2πu)` 与内置圆逐点一致（< 1e-12）；表达式路径与内置螺旋线一致；未知函数报错；
- 表达式混入扫掠可采样；非法表达式时页面显示「表达式错误」且**不静默回退到旧几何**。

**已知边界**（如实）：
- 三维视窗仍是**线框、无消隐、无深度排序**（与 v0.11 同一路线）；
- 自交检测是**粗筛**（两参数点距离 < eps 且非相邻格），不是精确的自交曲线求解；
- 折叠判据 `s·κ>1` 是**充分条件**（管道内壁翻出），不是所有自交形式的充要条件；
- 标架是旋转最小标架；没有做"用户自定标架（例如强制法向朝上）"与"沿路径的曲线扭转率控制"；
- 表达式语言受限（无 Gamma、Bessel、分段 if、复数）；表达式模式的路径/截面不保证光滑或自交；
- 扭转只在 `θ(v)` 层面（绕路径切向）；没有做"扭转也随截面角变化"的更一般控制。

## 曲面拟合（反求）与曲面分类地图（v0.13，M4 + M2）

### 拟合（`core/fit-surface.js` + `labs/surfaces/fit.html`）

- **模型**：一般二次曲面 `F(x,y,z)=xᵀAx+bᵀx+c=0`，A 对称（6）+ b（3）+ c = **10 个系数**。
- **求解**：坐标预归一化（去质心 + RMS 半径→1）→ 构造 10×10 `DᵀD` → **Jacobi 特征分解取最小特征向量**（齐次最小二乘，无第三方库）→ 换回原坐标。
- **误差口径**：`|F|/‖∇F‖`（一阶几何距离），与 `surface-engine` 的 `distanceEstimate` 同一口径；**它不是精确距离**——二次函数下 `|F|/‖∇F‖ = 0.44/2.4 = 0.1833` 而真实距离是 0.2（测试里明写）。
- **分类**：`classifyGeneral` 按特征值绝对值排序（为什么必须按 |λ| 而不是 λ：∞ 距离集的拟合里那个「应抵消为 0」的 λ 不一定排在最后），秩 3 → 椭球/单叶/双叶/锥/点；秩 2 → 椭圆/双曲柱面、椭圆/双曲抛物面；秩 1 → 平面/平行面/抛物柱面。
- **页面**：9 个点云来源（预设采样 + 可调噪声 0–10%）；灰点 = 点云、蓝线 = 拟合曲面线框、橙环 = h=0 截面；面板给类型/秩/惯性指数/中心/半轴/特征值/规范形方程/rmse/先预测再验证。
- **已验证**：9 个预设里 8 个（除高斯）0 噪声拟合回原类型且 rmse < 1e-9；椭球半轴 0.8/1.1/1.7 还原误差 < 1e-6；旋转 30° + 平移 (1.5,−2,0.7) 的椭球（A01=0.176 非零）中心与半轴全还原、残差 7.6e-15；1% 噪声仍判椭球、半轴误差 < 3%、rmse 2.9e-3；高斯（非二次）残差 0.376「显著不为 0」——不是二次的证据。
- **边界**：噪声再大（>5%）秩会掉、类型会跳；拟合对离群点**没有鲁棒性**（普通最小二乘，不是 RANSAC/IRLS）；`wireframeGeneral` 只画秩 3 的闭曲面与秩 2 的椭圆柱面，抛物面/双曲柱面没有线框；拟合未接 fit-engine 的 `score=max(rmse,0.0006)*k^0.1`（口径不同，未强行归一）。

### 分类地图（`core/surface-catalog.js` + `labs/surfaces/map.html`）

- **对象库**：20 个对象 × 6 个维度标签（`family` / `degree` / `topology{closed,genus,orientable,compact}` / `construction` / `implicit` / `mathmap`）；`search()` 多条件与筛选、`facets()` 统计。
- **页面**：搜索框 + 族（二次 11 / 高度场 3 / 扫掠 3 / 拓扑 2 / 微分 1）+ 次数（2 次 11 / 3 次 1 / 4 次 2 / 非代数 6）+ 拓扑（闭合 8 / 开 12 / 可定向 / 不可定向 2）+ 生成方式（隐式 14 / 旋转 4 / 扫掠 10 / 拉伸 4 / 高度场 4 / 等值面 2）；卡片带 MathMap id 与「在实验室里看 →」深链。
- **已验证**：不可定向 → 2（莫比乌斯带 + 克莱因瓶）；搜索「双曲」→ 4；生成方式=扫掠 → 10；次数=非代数 → 6；球面/椭球/环面挂 `def_143`，三次曲面 `def_030`，K3 `def_026`，莫比乌斯带 `def_037`（**每个 id 都已对照 `math-map/data/defs.json` 核实存在**）。
- **边界**：拓扑标签里 `genus` 只对 2 个对象填了（球 0、环面 1），单叶/双叶/锥的亏格写 null（未定）；「微分几何」族只有极小曲面 1 条（无实际演示页）；地图不画图，只做检索。

## 表达转换与鲁棒拟合（v0.14，M5 + 拟合加固）

### 表达转换（`core/convert-engine.js` + `labs/surfaces/convert.html`）

**三条表达**：隐式 `F(x,y,z)=0` → 参数式 `S(u,v)` → 三角网格（顶点+面片）。只对**能写出闭式参数式**的族做，写不出来就如实说「无」。

| 族 | 参数式 | 说明 |
|---|---|---|
| 球面 / 椭球面 | `S(u,v)=(a sin u cos v, b sin u sin v, c cos u)`，u∈[0,π]，v∈[0,2π] | 椭球型：v 方向闭合（顶点数 25×24 而非 25×25） |
| 椭圆抛物面 / 双曲抛物面 / 高斯 | `S(u,v)=(u, v, f(u,v))` | 高度场型：u,v 都不闭合 |
| 单叶/双叶双曲面、锥面、柱面 | **不提供** | 如实返回 null + 说明（双曲面 (u,v) 非单一正则片；柱面 z 不出现） |

**三种误差必须分开报**（不许混）：

| 口径 | 定义 | 实测 |
|---|---|---|
| residual | 参数点代回隐式 `max\|F(S(u,v))\|` | 球/椭球 4.4e-16，抛物面/马鞍 0（代数恒等） |
| 弦高 chord | 三角面片中心到曲面 `\|F\|/‖∇F‖` | 球面 nu=8→0.0867，nu=24→0.00953（按 O(1/nu²) 下降） |
| 往返 roundtrip | 网格顶点重新拟合二次曲面 | 椭球半轴 0.8/1.1/1.7 还原；高斯残差 0.18（**有损，非二次**） |

**已验证**（`convert-engine.test.js` 43 条 + `convert-page.js` 19 条）：球面网格顶点 17×12=204、三角 384；顶点残差 <1e-16；OBJ 顶点/面行数与网格一致、索引从 1 起；无参数式族 `sampleMesh` 抛 `NO_PARAM_ROUTE`。

**边界**：只做 5 个族；`S(u,v)` 朝外的法向未统一（线框不显式依赖定向）；不导出 STL（二进制）；不读入点云做逆向网格化。

### 鲁棒拟合（`FitSurface.fitQuadricRobust`）

- **问题**：普通齐次最小二乘对离群点没有抵抗力——实测 **15% 离群点**就把椭球带偏成单叶双曲面（rmse 0.628）。
- **做法**：RANSAC 随机取 10 点拟合 → 按 `|F|/‖∇F‖ < 0.02·scale` 数内点 → 取最优 → 内点重拟合；可选 refineIters 再筛一轮。
- **已验证**：15% 离群 → RANSAC 仍判椭球、内点率 0.870、半轴 0.8/1.1/1.7 还原、内点 rmse 1.4e-15；3% 离群也稳；无离群时内点率 1、不破坏干净数据。
- **页面**：拟合页新增「离群点比例」滑块（0–30%）+「鲁棒拟合（RANSAC）」开关；离群点画成橙点，内点灰点。
- **边界**：RANSAC 迭代 300 次固定（确定性、可复现），不是自适应概率终止；阈值 `0.02·scale` 是经验值；对 30%+ 离群点成功率未测；IRLS 没做（`refineIters` 只是筛内点重拟合）。

## 总入口与站内互链（v0.15，M6 产品化的第一刀）

- **为什么做**：到 v0.14 为止有 7 个实验页，但彼此只是零散的互链，没有「我从哪进」的入口。v0.15 建了 `core/lab-registry.js`（数据，无 DOM）+ `labs/index.html` + `hub.js` → `dist/abc-hub.html`。
- **首页**：3 组 7 卡（维度与投影 1 / 曲面与实体 5 / 学习闭环 1）；每卡给 id、名称、一句话简介、数学要点、测试数；页脚有版本与 README/长期工作计划链接。
- **导航统一**：所有 `labs/surfaces/*.html`、`labs/dimensions/index.html`、`loops/projection-loss/index.html` 都加了「← ABC 首页」；**单文件产物不是照抄开发版链接**——`build_surface.py` 在打包时把 `index.html`/`sweep.html`/`fit.html`/`convert.html`/`map.html`/`../dimensions/index.html`/`../index.html` 逐一改写成 `dist` 同目录产物名；`build_loop.py` 同步把闭环页的 `dimension-lab.html`、`abc-hub.html` 改对。
- **已修**：`dist/surface-*.html` 原先的导航链接还写着 `index.html#sphere` 这种开发版路径，在 dist 目录下是死链——构建时替换为 `surface-lab.html#sphere`。
- **已验证**（`hub-page.js` 16 条）：7 张卡、3 组、href 不重复、7 个入口都在（dimension / surface / sweep / fit / convert / map / loop）、每卡有标题/简介/数学/测试、lede 文案；**构建前静态检查 dist 产物存在性**（缺产物直接报错退出）。
- **仍未做的死链**：`dist/math-map.html` 里 5 条指向 `index.html`、`variations.html`、`fitting-lab.html`、`diagnose.html`（它们属于 math-map 子站、不在 ABC/dist 里）。这是 MathMap 单文件早有的已知问题，**未在本轮修**，不应算到 v0.15 头上。

## 与 math-map 的边界（v0.16，独立化）

**结论：ABC 是独立项目，不复制 math-map；math-map 是只读上游。**

`ABC` 与 `math-map` 的关系（2027-01-01 核对）：

| 依赖 | 以前 | v0.16 之后 |
|---|---|---|
| 构建时要 15 条定义正文 | 每次读 `math-map/data/defs.json` | **`ABC/data/mathmap-snapshot.json`**（7.8KB 快照，`scripts/snapshot_mathmap.py` 生成；读不到才回退工作树） |
| 闭环页的 MathMap 链接 | 指向 `ABC/dist/math-map.html`（复制来的 2.6MB） | 指向 **线上 Pages** `https://shenhunyan.github.io/math-map/math-map.html`；`dist/math-map.html` 不再复制（`build_loop.py --with-mathmap` 才会拷） |
| 测试 `loop.test.js` | 直接读 `math-map/data/defs.json` + `nodes.json` | 优先读快照，回退工作树 |

- **为什么不复制**：复制那一刻就分叉——2.6MB 单文件 + defs + nodes 会随 math-map 每版更新而过期，两份还叫同一个名字，冲突时没人管。
- **为什么不用 submodule（现在）**：工作区**没有 git 仓库**（ABC 与 workspace 根都没有 `.git`）。等 ABC 入 git 后，正确形态是 `git submodule add` 把 math-map 挂成只读子目录，`snapshot_mathmap.py --check` 进 CI 盯快照是否过期。
- **快照口径**：只抽闭环用到的 15 条（`d/e/t/s/w/l` + key）与节点 id/标题；`snapshot_mathmap.py --check` 会比对快照与 math-map 当前数据是否一致（不一致退出码 1，适合 CI）。
- **仍未做**：math-map 自己的 `dist/math-map.html` 有 5 条指向 `index.html / variations.html / fitting-lab.html / diagnose.html` 的死链（属 math-map 单文件旧问题），本轮未修，也不该由 ABC 修。

## git 入库与 math-map submodule（v0.17）

- **首个提交**：`022ddc3`（71 个文件，tag `v0.16`），分支 `main`，提交人 `shenhunyan`。
  - CI：`.github/workflows/ci.yml`（ubuntu + Node 22 + Python 3.11 + Chrome）：三步——重建全部单文件产物 → 确认 git 无漂移 → 全量测试（17 组）。
  - `.gitattributes`：`* text=auto eol=lf`（仓库里统一 LF；工作树在 Windows 上仍是 CRLF 检出，git 会提示转换，已接受）。
  - `.gitignore`：`dist/_*.png`（实验截图不入库）、`__pycache__`；`dist/*.html` 与 `data/mathmap-snapshot.json` 入库。
- **submodule**：`vendor/math-map` 指向 `git@github.com:shenhunyan/math-map.git`，当前 **b36e2b3**（v1.43-1，与 math-map 线上 main 同步）；`git submodule status` 可查。
  - `snapshot_mathmap.py` 与 `build_loop.py` 的快照/回退源现在**优先 vendor/math-map**，再回退工作区根 `math-map/`；`--check` 对 submodule 数据实测一致（15 条定义 / 15 节点）。
  - 更新上游：`git submodule update --remote vendor/math-map` → 重跑 `snapshot_mathmap.py`。
- **注意**：submodule 用 SSH URL（`git@github.com:`），CI 里 checkout 子模块需要 SSH 或改用 HTTPS 的 `.gitmodules`；当前 CI 尚未拉 submodule（测试只依赖快照，不依赖 submodule —— 快照一致检查在 CI 里是「提示而非失败」，因为 CI checkout 默认不带子模块）。
- **仍未做**：推送到 GitHub 远端（ABC 还没建 remote）；CI 实跑验证；math-map 单文件自带的 5 条死链（不归 ABC）。

## 发布到 GitHub（v0.18）

- 仓库：**https://github.com/shenhunyan/abc**（public，默认分支 main）。
- 本地 3 个提交已推：`022ddc3`（v0.16 首版）、`04d3956`（v0.17 submodule）、`a84a869`/`48d38ae`（CI + 独立仓库布局修复）。tag `v0.16`、`v0.17` 已推。
- **CI**（`.github/workflows/ci.yml`）：ubuntu + Node 22 + Python 3.11 + Chrome；`checkout` 拉 `submodules: recursive`（`.gitmodules` 已改 HTTPS）；步骤：构建全部单文件 → 产物无漂移 → **快照一致性（硬失败）** → 17 组全测。首次实跑 success（50s）。
- **Pages**（`.github/workflows/pages.yml`）：workflow 模式，上传 `dist/` 作为 artifact 部署 → **https://shenhunyan.github.io/abc/**。
- **独立仓库布局修复**：CI 在 `$GITHUB_WORKSPACE` 检出，没有兄弟目录 `math-map/`。所以 `snapshot_mathmap.py`（`_first(HERE/vendor/math-map, ROOT/math-map)`）、`build_loop.py` 回退链（快照 → vendor → 兄弟 → 工作区根）、`loop.test.js`（固定 `HERE=ABC/`）都改成**两种布局都能跑**；本地实测另外用临时目录模拟独立仓库布局，`snapshot_mathmap.py --check` 与 `build_loop.py` 都 rc=0。
- **已知**：Pages 首次部署完成前 `https://shenhunyan.github.io/abc/` 可能 404（需等 Actions 的 deploy 步骤结束）；`docs/` 与 `dist/` 的页面都以 `dist/` 为站点根，跨页链接是相对路径（`abc-hub.html` ↔ `surface-lab.html` …）。

## 发布记录

| 版本 | 内容 | 线上 |
|---|---|---|
| v0.18 | GitHub 仓库 + CI + Pages 上线；`dist/index.html` 首页副本；README 线上地址 | https://shenhunyan.github.io/abc/ |
| v0.17 | math-map submodule（vendor/math-map, b36e2b3）；快照/构建回退链支持 submodule | — |
| v0.16 | ABC 首次入 git（71 文件）；17 组测试全绿；不复制 math-map 单文件 | — |

发布产物（GitHub Release 附件 `abc-v0.18.zip`）包含 `dist/` 下 8 个单文件 HTML：
`index.html`（同 abc-hub.html）、`surface-lab.html`、`sweep-lab.html`、`surface-fit.html`、
`surface-convert.html`、`surface-map.html`、`projection-loop.html`、`dimension-lab.html`。
双击任一即离线可用（零依赖）。

## M3 扩展：标架切换 + 曲线实验室接入（v0.19）

- **标架三模式**（`SweepEngine.frames(path, n, mode, up)`）：
  - `rmf`（默认）旋转最小标架；
  - `frenet`（N = t'，B = t×N）——**在拐点翻转**：sbow 路径上相邻帧 e₁ 内积 min = **−1.000**（RMF 为 0.978）；
  - `fixed`（固定 up=(0,0,1) 投影到法平面）。
  - 三者下**保形不变量仍为 0**（标架只改姿态，不改到路径的距离）——已测。
- **曲线实验室接入**：`sweep-engine.js` 新增 `LAB_SECTIONS`（7 个：玫瑰 k=3/k=4、心形、双纽、星形线、超椭圆 n=4、利萨如 3:2）与 `LAB_PATHS`（5 个：悬链线、摆线、曳物线、阿基米德螺线、对数螺线），并合入 `SECTIONS`/`PATHS`。
  - 只接「u∈[0,1) 一圈闭合」的平面曲线当截面；螺线/悬链/摆线/曳物线当路径（不闭合）。
  - 新预设 4 个（共 11）：`rose-tube`（螺线路径 + 玫瑰截面）、`heart-tube`（圆弧 + 心形）、`cusp-cycloid`（摆线尖点，**故意折叠** κ→∞）、`catenary-sweep`（悬链线路径）。
  - **cusp-cycloid 判折叠**（摆线尖点处曲率 → ∞），heart-tube/rose-tube/catenary-sweep 不折叠——数值实测。
- **页面**：扫掠页加「标架」三选一按钮 + 面板显示当前标架；路径/截面按钮多出 5+7 个曲线实验室族。
- **测试**：`sweep-engine.test.js` 36→**55**（标架翻转/保形/曲线实验室 7 截面闭合性/4 新预设折叠判定）；`sweep-page.js` 17→**22**。全量 18 组全绿（14+13+12+16+79+32+55+17+51+25+17+43+19+16+103+14+58+15 → 逐项见 run_tests）。
- **未做**：曲线实验室的**全部 18 条**没有都接（只接了能闭合当截面的 7 个 + 能当路径的 5 个；阿涅西箕舌线、蔓叶线等无界曲线未接，因它们当截面不闭合、当路径发散）；没有做「曲线实验室 id → 参数双向同步」。
