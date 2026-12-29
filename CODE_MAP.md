# ThoughtNote Canvas — Code Map & Modular Build Guide

> 本文件用于快速定位功能源码与样式，避免每次修改都在 3 万行 `main.js` 中全量检索。
> 功能最终版状态与回归护栏见 [FEATURE_STATUS.md](./FEATURE_STATUS.md)。

## 构建方式（重要）

Obsidian 运行时只加载根目录的 `main.js`、`styles.css` 和 `manifest.json`。  
修改 `src/main.js` 或 `src/features/*.js` 后，在插件根目录执行：

```powershell
node esbuild.config.mjs
```

`esbuild.config.mjs` 会按 `src/main.js` 中的 `// @include ./features/<name>.js` 指令，无损拼接输出根目录的 `main.js`（零外部依赖，保持原始执行顺序）。

校验语法：
```powershell
node --check main.js
```

---

## 一、独立拆分的常改功能模块（`src/features/`）

修改以下高频功能时，**直接编辑对应模块文件**，再运行 `node esbuild.config.mjs` 即可：

| 模块文件 | 行数 | 负责功能 / 关键符号 |
| :--- | ---: | :--- |
| `src/features/export-image.js` | ~274 | 单卡/多卡 PNG 复制与导出（`ExportSingleCardAsImageCommand`、`ExportSelectionAsImageCommand`、`skipFonts: true`、同步 `ClipboardItem`、失败调试导出 `debug-dumps/export-image-error.json`） |
| `src/features/selection-toolbar.js` | ~2546 | 浮动格式化工具栏与文字着色（`styleSelection`、`SelectionToolbar`、`MinDirectorCanvas`、`formattingDecorations`、多格表格 `.table-selection` 批量着色与弱引用缓存、列表编号 `cardListNumbers`） |
| `src/features/settings-defaults.js` | ~228 | 默认插件配置项（`DEFAULT_SETTINGS_VALUES`、`NODE_TYPE_OPTIONS`，如 `newEdgeFromSideFloating`、导图间距、高亮色、多卡工具栏项等） |
| `src/features/card-height-and-paste.js` | ~419 | 卡片尺寸规则、超长卡片 CM6 高度校准（`calibrateCardEditorHeightMap`）、粘贴文本去首尾空行与预处理（`convertCanvasClipboardText`、`prepareCanvasTextPaste`） |
| `src/features/canvas-patcher.js` | ~1169 | 白板核心补丁（`CanvasPatcher`）：双格式卡片复制（`handleCopy`，Obsidian 内保留 MD / 外部剪贴板纯文本）、普通笔记粘贴 MD（`pasteMarkdownFromCanvas`）、表格相邻空行删除与结构保护（`handleTableAdjacentDelete`） |
| `src/features/card-editing-and-preview.js` | ~1436 | 卡片编辑与 HTML 预览同步：`cardMarkdownToPlainText`、`matchPreviewTableGaps`（段落+表格紧凑间距）、`card-preview-table-borders`、`CardEditingCanvasExtension`（含右键「切换为结构图排版」`toggleDiagramLayout` 与 `.ce-card-diagram-layout`、长卡片高度校准触发） |
| `src/features/overview-excerpt.js` | ~78 | 缩放概览摘要提取（`overviewExcerptStructured`，优先提取与分级渲染 H1–H3 标题） |
| `src/features/overview-mode-extension.js` | ~406 | 缩放概览模式渲染（`OverviewModeCanvasExtension`、`applyNodeOverlay`、`fitSummary`） |
| `src/features/timeline-settings.js` | ~225 | 时间轴独立设置面板模块（`TIMELINE_DEFAULT_SETTINGS`、`renderTimelineSettingsTab`，在设置页单独开设「时间轴」标签页） |
| `src/features/timeline-extension.js` | ~780 | 时间轴画布对象引擎（`TimelineCanvasExtension`、箭头轴线与尾端拖拽、日期生成弹窗、双击等距追加、选中聚焦/双击编辑/键盘删除/右键菜单、容器自适应与级联挤开重排） |
| `src/features/group-auto-expand.js` | ~546 | 普通分组自适应撑大包裹内容（`isNodeInsideGroupForAutoExpand`、`computeGroupAutoExpandBounds`、`GroupAutoExpandCanvasExtension`，支持嵌套分组、成员追踪与拖出释放、`group-auto-expand-all` 命令） |

---

## 二、`src/main.js` 其余核心区域速查

> 行号基于拆分后的 `src/main.js`（约 29,689 行），按模块顺序排列：

| 模块 / 功能 | 关键类 / 标识 | 说明 |
| :--- | :--- | :--- |
| 图标与拖拽手柄 | `CUSTOM_ICONS`、`IconsHelper` | 右上角 6 点横向拖动手柄 SVG 及自定义图标 |
| 多语言文案 | `src/i18n/locales/en.ts`、`zh-cn.ts` | 中英文界面与菜单文本 |
| Canvas Loom 核心服务 | `CardService`、`BadgeService`、`MergeService`、`SearchReplaceService` | 编号、合并工作台、全局查找替换、卡片属性弹窗 |
| HTML 转图片内置库 | `node_modules/html-to-image/es/*` | 图片导出底层依赖 |
| Markdown 解析器 | `node_modules/@lezer/markdown/dist/index.js` | 表格/块级语法解析依赖 |
| 设置面板与管理器 | `src/settings/schema.ts`、`CanvasEnhancePluginSettingTab`、`SettingsManager` | 设置 UI 与 `data.json` 合并逻辑 |
| 表格列宽拖拽 | `ResizableCardTable`、`CardTableWidthsCanvasExtension` | 卡片内表格拖拽调宽 |
| 思维导图与收起按钮 | `MindmapCanvasExtension`、`MindmapCollapseCanvasExtension` | 导图分支新建、布局、折叠展开 |
| 段落标注与悬浮提示 | `ParagraphAnnotationCanvasExtension`、`EdgeOrderTooltipCanvasExtension` | 卡片标注链接与连线序号提示 |
| 高级连线与路由 | `EdgeStylesExtension`、`EdgePathfindingAStar`、`EdgePathfindingSquare` | A* / 直角 / 曲线连线样式 |
| 插件入口注册 | `PATCHERS`、`CANVAS_EXTENSIONS`、`CanvasEnhancePlugin` | 所有 Patcher 与 CanvasExtension 注册入口（文件末尾） |

---

## 三、`styles.css` 关键样式区间速查

| 行号范围 | 负责样式 |
| :--- | :--- |
| `518–700` | 卡片 HTML 预览模式排版与表格样式（含 `663–670` HTML 表格行高对齐编辑模式） |
| `701–780` | 卡片编辑模式 `.ce-card-stable-spacing` 行距、表格上方幽灵空行折叠、首行表格顶格 |
| `860–890` | 卡片右上角横向 6 点拖动手柄尺寸与样式 |
| `948–1050` | 导图收起按钮 `button.mindmap-collapse-toggle`（展开态默认隐藏，悬停/聚焦/选中/编辑时显示） |
| `1161–1255` | 缩放概览模式 `.ce-overview-overlay` 与 H1–H3 放大加粗单行标题样式 |
| `4143–4200` | 结构图排版模式 `.ce-card-diagram-layout`（等宽字体、`13.5px`、`line-height: 1.35`、`white-space: pre`、清除 CM6 悬挂缩进 `text-indent: 0`） |

---

## 四、关联的 Vault CSS Snippets（插件外）

位于 `E:\Documents\Obsidian Vault\.obsidian\snippets\`（已在 `appearance.json` 中启用）：
- `hide-assets-folders.css`：自动隐藏文件列表中所有 `assets` 文件夹
- `note-paper-background.css`：浅色模式下普通笔记页面背景色 `#EEE8D5`
