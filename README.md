# ThoughtNote Canvas · 项目说明 / Feature Guide

> **中文版** | **[English Version](#english-version)**

---

## 中文说明

### 项目简介

**ThoughtNote Canvas** 是一款面向 Obsidian 原生 `.canvas` 的白板增强插件，融合 **iThoughts** 的思维导图分支效率与 **OneNote** 的自由书写排版体验，并配套独立主题 **mytheme**（`#80397B` 主题紫、`#EEE8D5` 画布与卡片底色）。

核心创新与主要功能亮点：

1. **段落标注卡片（支持时间轴 / 进度条式批注）**
   - **分段原理**：以卡片内的自然段落为单位分段（连续的表格合并为一段），并以该段首行文字底端作为段首锚点；进入「链接卡片标注」时会在卡片内浮现各段（及半宽左对齐空行）的可视化区域，可直接点击或拖出引线绑定目标卡片。
   - **联动特性**：源卡片左/右内边框自动显示等高的 `#80397B` 竖线标记，段落高度发生变化时，标注卡片及其所有子节点跟随平移，可用来构建类似**时间轴**或**进度条**的伴随式笔记脉络；仅当整段内容被删空时，才退化为普通水平指引边。

2. **自由指向边**
   - 支持在**导图式**（从边中心引出）与**自由指向边**之间切换：指向卡片中心位于源卡片高度范围内时保持水平直线，超出范围后自动从角上引出斜线；搭配狭长默认箭头与「指针跟随线条方向」，箭头随斜线/曲线末端切线旋转且起点藏入父卡片内侧无留白。

3. **iThoughts 式导图操作与分支折叠**
   - 卡片左、右、下三边中点提供绿色 `+` 建卡与拖出连线入口，右侧与下方分支支持分别折叠多级后代。
   - 选中单张卡片即可使用 `Tab`（向右建子卡）、`Enter`（下方建同级卡）、`Ctrl+→/←`（移入上一同级 / 提升一级）、`Ctrl+↑/↓`（按白板位置交换同级顺序）、`Alt+方向键`（卡片间导航）。

4. **OneNote 式卡片书写、无跳变加载与画布搜索**
   - 悬停即选、单击正文从点击位置直接编辑；支持表头拖拽调整列宽、双击角标/右边框自适应宽高，以及空白处粘贴自动建卡与 Markdown 表格修正。
   - **零跳变排版体验**：启用视口级只读 CodeMirror 预加载后，画布加载及点进卡片编辑时**正文与表格不会发生排版跳变**（首次进入编辑仅短暂白屏等待加载，随后复用同一编辑器实例）。
   - **集成画布搜索**：白板未进入编辑态时，按 `Ctrl+F` 直接打开当前画布的查找替换面板，结果列表可跳转并高亮定位匹配片段。

---

### 设置页面功能分配

| 设置页 | 主要分配的功能 |
| --- | --- |
| **基础设置** | 插件语言、双击建卡类型、粘贴对齐、卡片默认字体、推荐搭配插件清单（`Flexplorer`、`Hider`、`Open in New Tab`）。 |
| **画布设置** | 缩放概览阈值与样式、画布角标与统计徽章（缩放/字数/尺寸）、画布工具栏与缩放比例行为、网格与批量拆分/合并管理。 |
| **卡片** | 卡片创建默认尺寸、悬停/平滑编辑、只读 CodeMirror 预览与表格列宽、卡片右键菜单与编辑模式右键/工具栏各项开关、自动调整大小、节点样式与分组折叠。 |
| **边** | 连线右键菜单各项开关、连线粗细/路径/箭头样式、浮动连线与翻转方向、连线高亮与选择。 |
| **思维导图** | 导图建卡按钮与间距、默认子节点连线样式（导图式 / 自由边）、段落标注卡片开关、悬停序号气泡、箭头跟随线条方向、iThoughts 式键盘移动。 |
| **进阶功能** | 白板双向链接元数据兼容、传送门（Portals）、聚焦模式、画布封装、可变断点、只读优化与阅读模式修复。 |

---

### 复用功能与参考插件

| 参考插件 | 复用的主要功能 |
| --- | --- |
| [Canvas Enhance](https://github.com/joeytoday/obsidian-canvas-enhance) | 插件核心底座，复用思维导图引擎、缩放概览模式、节点与连线样式系统、分组折叠、整体重排及元数据兼容。 |
| [Canvas Authoring](https://github.com/guopanqi/obsidian-canvas-authoring) | 复用左/右/下方向建卡绿点、平滑编辑状态过渡及外部富文本/表格粘贴建卡逻辑。 |
| [Director Canvas](https://community.obsidian.md/plugins/director-canvas) | 复用并内置 `min-Director Canvas` 编辑模式浮动格式工具栏与字体/字号/色板控制。 |
| [Awesome Format Bar](https://github.com/AwesomeDog/obsidian-awesome-format-bar) | 复用浮动格式栏中的格式刷思路与文字/段落格式迁移交互。 |
| [Canvas Loom](https://github.com/woxin667/Canvas-Loom) | 复用卡片序号徽章、拆分与合并卡片、复制 Markdown、卡片图片导出、卡片属性管理及画布内查找替换。 |
| [Table Width](https://community.obsidian.md/plugins/table-width) | 复用 Markdown 表格表头分隔线拖拽调整列宽并持久化保存的交互方式。 |
| [OneNote Style](https://github.com/Sundowna/obsidian-onenote-theme) | 配套独立主题 [mytheme](mytheme/theme.css) 的基础视觉风格来源（菜单、设置页与卡片质感）。 |

### OneNote 文件迁移

先使用 **On2Od** 导出 `.onecanvas` 或 `.onecanvas.json`，再运行本地转换命令对指定目录批量生成原生 Obsidian 白板。[转换命令](onenote_to_canvas.cmd) · [第三方代码来源](obsidian-canvas-enhance/THIRD_PARTY_NOTICES.md)

---

<a id="english-version"></a>

## English Version

### Overview

**ThoughtNote Canvas** is a whiteboard enhancement plugin for Obsidian's native `.canvas` format. It combines **iThoughts**-style mind-mapping efficiency with **OneNote**-style freeform writing and typography, paired with the custom **mytheme** theme (`#80397B` accent purple, `#EEE8D5` canvas & card surface).

Key Highlights:

1. **Paragraph Annotation Cards (Timeline / Progress-Bar Style Notes)**
   - **Segmentation Principle**: Splits card text by natural paragraphs (contiguous tables count as one block) and anchors to the bottom of each paragraph's first line. Entering *Link card as annotation* overlays each paragraph (and half-width left-aligned blank lines) inside the card so you can click or drag out an edge to any target card.
   - **Synchronized Tracking**: Displays equal-height `#80397B` vertical bars along the left/right inner borders of the source card. Whenever a paragraph shifts vertically, its linked annotation card and entire subtree follow automatically—ideal for building **timeline** or **progress-bar** style side notes alongside long text. Only when the paragraph is completely emptied does it degrade to a standard horizontal guide edge.

2. **Free Edges**
   - Switch between **Mindmap** (center-anchored) and **Free edge** styles: edges stay horizontal while the target card center remains within the source card's height, and switch to corner-anchored diagonals outside that range, paired with a narrow default arrowhead that rotates along the incoming line direction and tucks cleanly beneath the parent card.

3. **iThoughts-Style Mindmap Shortcuts & Branch Folding**
   - Green `+` branch buttons on left/right/bottom card sides with independent multi-level folding for right and bottom branches.
   - Full keyboard workflow on single-selected cards: `Tab` (child right), `Enter` (sibling below), `Ctrl+→/←` (demote into previous sibling / promote up), `Ctrl+↑/↓` (swap sibling order by canvas position), and `Alt+Arrow` (navigate across cards).

4. **OneNote-Style Writing, Zero-Jump Loading & Canvas Search**
   - Hover-to-select, click-anywhere-to-edit, drag-to-resize table column widths, double-click grip/right-border auto-fit, and clean Markdown/table pasting onto blank canvas areas.
   - **Zero Layout Jump**: Viewport-aware read-only CodeMirror preloading prevents **any layout jumping when loading the canvas or entering edit mode** (only a brief blank wait on initial load, then reusing the same editor instance seamlessly).
   - **Integrated Canvas Search**: Press `Ctrl+F` on the canvas to open built-in Find & Replace with scrollable match previews and jump-to-highlight navigation.

---

### Feature Allocation Across Settings Tabs

| Tab | Allocated Features |
| --- | --- |
| **Basic** | Language, double-click card creation type, paste alignment, default card fonts, and collapsible companion plugins list (`Flexplorer`, `Hider`, `Open in New Tab`). |
| **Canvas** | Zoom overview threshold & display, status/word-count/size badges, canvas toolbar & zoom scaling, square grid, and batch split/merge tools. |
| **Cards** | Default card dimensions, hover/smooth editing, read-only CodeMirror preview & table widths, granular toggles for card/editor context menus & editor toolbar, auto-resize, node styles, and collapsible groups. |
| **Edges** | Granular toggles for the edge context menu, line width/path/arrowhead styles, floating & flip edges, and edge highlight/selection. |
| **Mindmap** | Branch buttons & spacing, default child edge style (Mindmap / Free edge), paragraph annotation cards, hover order tooltip, arrow-follows-line direction, and iThoughts keyboard movement. |
| **Advanced** | Canvas metadata link compatibility, Portals, Focus mode, Canvas encapsulation, Variable breakpoints, Better readonly, and Reading mode fixes. |

---

### Reused Features & Reference Plugins

| Reference Plugin | Reused Features |
| --- | --- |
| [Canvas Enhance](https://github.com/joeytoday/obsidian-canvas-enhance) | Core plugin foundation: mindmap engine, overview mode, node/edge styling, collapsible groups, re-layout, and metadata compatibility. |
| [Canvas Authoring](https://github.com/guopanqi/obsidian-canvas-authoring) | Directional green branch buttons, smooth edit transitions, and external rich-text/table paste-to-card creation. |
| [Director Canvas](https://community.obsidian.md/plugins/director-canvas) | Embedded `min-Director Canvas` floating editor formatting toolbar with font, size, and color palette controls. |
| [Awesome Format Bar](https://github.com/AwesomeDog/obsidian-awesome-format-bar) | Format painter concept and text/paragraph style transfer workflow in the floating editor bar. |
| [Canvas Loom](https://github.com/woxin667/Canvas-Loom) | Card numbering badges, split/merge cards, Markdown copy, card image export, card attribute manager, and canvas-wide Find & Replace. |
| [Table Width](https://community.obsidian.md/plugins/table-width) | Dragging table header dividers to resize and persist column widths inside cards. |
| [OneNote Style](https://github.com/Sundowna/obsidian-onenote-theme) | Visual foundation for the companion [mytheme](mytheme/theme.css) theme (menus, settings layout, and card appearance). |

### OneNote Migration

Export `.onecanvas` or `.onecanvas.json` with **On2Od**, then run the local conversion script to batch-generate native Obsidian `.canvas` files. [Conversion Script](onenote_to_canvas.cmd) · [Third-Party Notices](obsidian-canvas-enhance/THIRD_PARTY_NOTICES.md)
