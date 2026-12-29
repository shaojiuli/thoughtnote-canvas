# ThoughtNote Canvas — 功能最终版状态表（FEATURE_STATUS）

> **维护用途**：汇总本项目已完成/修改过的功能、默认值、核心实现位置与**关键不变量（回归护栏）**，用于后续改动时快速对照，避免修 A 坏 B。
>
> **状态图例**：
> - ✅ **已通过自动校验**（构建 + 语法 + `scripts/check.mjs`）
> - 🧪 **待实机复测**（代码已改并构建，需在 Obsidian 内重载插件做最终交互确认）
> - ⏸️ **暂定搁置**（已暂定开发但当前搁置，后续可能考虑移除）
> - ↪️ **外部范围**（明确不在此处修改）
>
> **更新日期**：2026-12-29（基于 `HEAD` `1e18974` + 当前工作区改动）

---

## 一、快速校验命令

在插件根目录执行：

```powershell
node scripts/check.mjs
```

当前自动覆盖（已全部 PASS）：
- `esbuild.config.mjs` 打包输出 `main.js`
- `main.js`、`src/main.js`、`src/features/*.js` 语法检查
- 关键符号与 CSS 选择器存在性检查、CSS 花括号配对检查
- `overviewExcerptStructured`、`stripInlineHtmlTags` / `cardMarkdownToPlainText` 单元测试
- Timeline 日期生成/级联重排/拖拽入槽与释放集成测试
- `GroupAutoExpand` 单元与集成测试

---

## 二、功能最终版状态总表

### 1. 卡片排版与首行缩进

| 功能 | 默认/关键配置 | 实现位置 | 最终约定 & 回归护栏 | 状态 |
| :--- | :--- | :--- | :--- | :--- |
| 三档普通卡片行排版（`default` / `compact` / `tight`） | `cardTypographyPreset: "default"`（用户当前 `"tight"`），位于「基础设置 → 通用」 | `src/features/settings-defaults.js#L59-L71`、`src/features/card-editing-and-preview.js`、`src/features/card-height-and-paste.js`、`styles.css#L592-L607` | **不覆盖字号**，仅改行高/段距/空行倍率（`compact: 1.35 / 0.35lh / 1.35`；`tight: 1.28 / 0.25lh / 1.25`）；iframe 选择器须用 `html > body > .markdown-source-view.mod-inside-iframe` `(0,2,2)` 以压过主题 `mytheme` 的 `(0,2,1)`；排除 `.ce-card-diagram-layout`。 | ✅ |
| 卡片首行缩进（2 字符） | `defaultCardFirstLineIndent: true`，位于「卡片」设置页首位；右键单选/多选可切换 | `src/features/settings-defaults.js#L72`、`src/features/canvas-patcher.js`、`src/features/card-editing-and-preview.js#L1396`、`styles.css#L608-L624`、`src/features/overview-excerpt.js`、`src/features/overview-mode-extension.js` | **4 层渲染同步**：HTML 预览、CM6 内联编辑、iframe 编辑、低缩放概览。Word 风格：空行光标也在 `2em`（不排除空行）；表格单元格、标题、列表、引用、代码块不缩进；结构图卡片不适用。 | ✅ |
| 首行 `Backspace` 取消缩进 | `Prec.highest` keymap | `src/features/card-editing-and-preview.js#L879-L998` | 第 1 次在正文行首按 Backspace 仅取消该行缩进（写入 `noIndentLines` 并标记 `.ce-line-no-indent` / `data-ce-no-indent="true"`，均用 `text-indent: 0 !important`）；第 2 次才合并到上一行。 | ✅ |
| 列表后无空行续行缩进（63% HTML 预览） | — | `src/features/card-editing-and-preview.js#L566`、`styles.css#L608-L615` | `splitListLazyContinuations` 给 `p.ce-card-continuation` 打 `data-ce-rel-line`，预览规则同时覆盖 `> :is(.el-ul, .el-ol) > p.ce-card-continuation` 与 `[data-ce-no-indent="true"]`。 | ✅ |
| 以表格开头的卡片编辑态对齐 | — | `styles.css#L619-L624`、`styles.css#L785-L808`、`src/features/card-editing-and-preview.js#L1069-L1086`、`#L1180-L1190` | 表格首行占位空壳 `.cm-line.ce-card-first-content-line:is(:empty, :has(> br:only-child)):has(+ .cm-table-widget:not(.is-loading))` **不要求 `.has-focus`**，直接折叠高度与 `padding-block-start` 并清零 `text-indent`，避免编辑态表格下移 `~31px`。 | 🧪 |
| 结构图排版 | 右键「切换为结构图排版」 | `src/features/card-editing-and-preview.js#L1362`、`styles.css` `.ce-card-diagram-layout` | 与普通卡片完全隔离；不参与 `cardTypographyPreset` 与 `firstLineIndent`。 | ✅ |
| 预览 vs 编辑 HTML 嵌套列表缩进差异 | — | — | 用户已指定交由另一会话 `专业html样式订正` 处理，此处不改动。 | ↪️ |

### 2. 卡片高度测量与自适应

| 功能 | 默认/关键配置 | 实现位置 | 最终约定 & 回归护栏 | 状态 |
| :--- | :--- | :--- | :--- | :--- |
| CM6 编辑器高度测量 | — | `src/features/card-height-and-paste.js#L52-L115`（`measureEditorScroller`） | **核心铁律**：① `.cm-content` 查找兼容 `.cm-contentContainer`（禁止 `:scope > .cm-content`）；② **仅对 `.cm-sizer`**（位于 `column` 方向 `.cm-scroller` 内）设 `flex: 0 0 auto`；③ **严禁覆盖 `.cm-contentContainer` 与 `.cm-content` 的 `flex`**（`.cm-contentContainer` 是 `row` 方向，改 `flex` 会导致卡片横向塌缩成单字宽，配合 `text-indent: 2em` 会逐字折行、高度暴涨）；④ 临时加 `overflow-y: hidden` 防止出现滚动条挤占宽度；⑤ 完整文档且无 `.cm-gap` 时用末行 `lastRect.bottom + bottomPad` 兜底。 | ✅ |
| 打字时自动增高 & 拖拽改宽护高 | `growCardWhileEditingEnabled: true`、`preventCardHeightClipping: true` | `src/features/card-height-and-paste.js#L159`、`#L383`、`src/features/card-editing-and-preview.js#L1500` | `measureCardHeightForDrag` 复用 `measureEditorScroller`（不再用旧的 `min-content`）；`fitCardEditorHeight` 传入 `{ fullDocument }` 防止虚拟视口误收缩。 | ✅ |
| 右上角 `:::` 拖拽点双击自适应 | `fitCardHeightOnGripClick: true` | `src/main.js#L23415-L23475`、`#L23585-L23625`、`#L23785-L23805`、`src/features/card-height-and-paste.js#L404-L413` | `gripAt` 用 `elementsFromPoint` 穿透 `.canvas-node-resizer`（遇他卡主体立即停止）；`pointerup` 600ms 内双次静止点击（位移 `<= 4px` 且节点坐标位移 `<= 1px`）直接触发 `fitCardOnGrip`，与原生 `dblclick` 做 400ms 去重；常驻内联编辑器在 `fitTextCardHeight` 中走同步快路径。 | 🧪 |
| 卡片上缘 / 下缘双击自适应 | — | `src/main.js#L23801-L23822`、`src/features/canvas-patcher.js#L1195-L1217` | 捕获阶段 `dblclick` 监听命中 `.canvas-node-resizer`（排除 `.canvas-node-connection-point`）且指针为竖向缩放（`ns-resize` / `n-resize` / `s-resize` 或 `top/bottom` 边）并距上下缘 `<= 24px` 时，直接调用 `fitTextCardHeight(..., { allowEditing: true })`；左右缘与四角保留原行为。 | 🧪 |
| 多选工具栏 / 命令自适应高度 | — | `src/main.js#L6948-L6990` | **注意**：`getSelectedAutoHeightNodes` 仍按原逻辑过滤掉 `isCanvasNodeEditing(node)` 的编辑态卡片（未改动）。 | ✅ |

### 3. 选择、拖拽与粘贴

| 功能 | 默认/关键配置 | 实现位置 | 最终约定 & 回归护栏 | 状态 |
| :--- | :--- | :--- | :--- | :--- |
| 框选 / 多选后左键拖动 | `cardHoverEditingEnabled: true` | `src/main.js#L23536`、`#L23712-L23742` | `pointerdown` 即时同步：若 `selectedCards().length > 1` 且 `!locked` 则立即 `moveMode(true)`；`onSelectionBackground` 与 `marquee` 同时识别 `wrapper` 与 `.canvas-background`（及 `.canvas-selection`）；代发拖动选取首个非时间轴托管且有 `onPointerdown` 的节点。单卡选中正文仍保留「点击进入编辑」，拖动抓右上角 `:::`。 | 🧪 |
| `Alt` + 拖拽复制选中卡片 | `altDragDuplicateCardEnabled: true` | `src/main.js#L23556-L23700` | 按住 `Alt` 拖拽已选非时间轴节点可原地克隆并跟随移动。 | ✅ |
| 粘贴卡片对齐鼠标右上角拖拽点 | `anchorPastedCardTopLeft: true`（用户可见文案已改为右上角拖拽点，键名保留兼容） | `src/features/canvas-patcher.js#L6-L60`、`#L376+` | `document` 捕获阶段跟踪鼠标位置，用 `PASTE_HANDLE_RIGHT_INSET = 22`、`PASTE_HANDLE_TOP_OFFSET = 7.5` 计算对齐坐标；忽略编辑器/输入框/只读/编辑态选区；支持单卡/多卡与网格对齐；轮询兜底最长 `1500ms`。 | ✅ |

### 4. 缩放与概览模式

| 功能 | 默认/关键配置 | 实现位置 | 最终约定 & 回归护栏 | 状态 |
| :--- | :--- | :--- | :--- | :--- |
| 概览模式保留图片显示 | `overviewModeZoomThreshold: 0.4` | `src/features/overview-mode-extension.js#L1`、`#L140-L141`、`#L237`、`#L362` | `OVERVIEW_IMAGE_EXT_RE` + `isImageFileNode` 跳过图片文件节点并清除旧遮罩，不再用文件名大字覆盖图片。 | ✅ |
| 概览模式标题分级与首行缩进 | — | `src/features/overview-excerpt.js#L31`、`src/features/overview-mode-extension.js`、`styles.css` | H1–H3 提取保持优先渲染；开启 `firstLineIndent` 时渲染 `.ce-overview-structured` 并按 `noIndentLines` 加 `.ce-overview-no-indent`。 | ✅ |

### 5. 工作区其他已改 / 新增模块（保留备查）

| 模块 | 文件 | 说明 | 状态 |
| :--- | :--- | :--- | :--- |
| 时间轴（Axis + Slot + 日期生成 + 重排） | `src/features/timeline-extension.js`、`src/features/timeline-settings.js`、`styles.css` | `timelineFeatureEnabled: true`；**暂定开发但目前已搁置，后续可能考虑移除**（暂保留代码与现有测试，勿与其他核心功能强耦合）。 | ⏸️ |
| 分组自适应撑大包裹内容 | `src/features/group-auto-expand.js` | `groupAutoExpandEnabled: true`；支持嵌套分组与拖出释放。已由 `scripts/check.mjs` 单元测试覆盖。 | ✅ |
| 选区浮动工具栏 & 表格着色 | `src/features/selection-toolbar.js` | 工具栏排版字段同步与表格单元格禁用块级按钮保护。 | ✅ |
| 撤销/重做历史标记 | `src/features/canvas-patcher.js#L800-L825` | `_ceApplyingHistory` 守卫，避免历史回放误触发副作用。 | ✅ |

---

## 三、易误改雷区速查（Regression Traps）

1. **不要对 `.cm-content` / `.cm-contentContainer` 设置 `flex: 0 0 auto`**：它们位于 `row` 方向布局中，改 `flex` 会横向压扁卡片宽度（叠加 `text-indent: 2em` 会逐字换行、高度随打字暴涨）。
2. **不要用 `sizer.querySelector(":scope > .cm-content")`**：Obsidian CM6 实际结构为 `.cm-scroller > .cm-sizer > .cm-contentContainer > .cm-content`。
3. **不要给 iframe 排版覆盖规则降权重**：必须保持 `html > body > .markdown-source-view.mod-inside-iframe` `(0,2,2)` 以压过 `mytheme` 的 `(0,2,1)`。
4. **不要在 `firstLineIndent` 中重新加回 `.HyperMD-empty-line` 排除**：会导致空行光标跳回最左、与 Word 风格不一致；仅排除表格前占位空壳即可。
5. **不要依赖 `.cm-table-widget.has-focus` 折叠表格首行占位壳**：刚进入编辑态时表格尚未获焦，占位空壳会导致表格下移 `~31px`。
6. **不要把 `pointerdown` 中 `blockedDrag` 置于 `selectedCards().length > 1` 同步之前**：否则框选/多选后左键拖动会被拦死。

---

## 四、后续更新与回归补差记录

> 每次完成新修改或跨分支同步后，在此追加一行记录，并对照上方状态表执行影响评估 + `node scripts/check.mjs`。

| 日期 | 更新摘要 / 涉及文件 | 影响到的既有功能 | 回归检查结果 | 补差处理 / 备注 |
| :--- | :--- | :--- | :--- | :--- |
| 2026-12-29 | 建立功能最终版基线状态表（`FEATURE_STATUS.md`、`CODE_MAP.md`）并推送当前代码至 `origin/main` | 全部已记录条目（基线快照）；时间轴标记为 ⏸️ 暂定搁置（后续可能移除） | `node scripts/check.mjs` 8/8 `[PASS]` | 4 项 `🧪`（表格开头卡片、拖拽点双击、上下缘双击、多选左键拖动）待 Obsidian 内实机复测确认后改为 `✅`。 |

<!-- 后续记录模板：
| YYYY-MM-DD | <本次改了什么 / 涉及模块> | <受影响的已有功能行或雷区编号> | <check.mjs 结果 + 实测情况> | <是否有误改/需补差/已修复> |
-->

