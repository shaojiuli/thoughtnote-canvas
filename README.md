# ThoughtNote Canvas

> **English** | **[简体中文](README.zh-CN.md)**

## Overview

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

## Feature Allocation Across Settings Tabs

| Tab | Allocated Features |
| --- | --- |
| **Basic** | Language, double-click card creation type, paste alignment, default card fonts, and collapsible companion plugins list (`Flexplorer`, `Hider`, `Open in New Tab`). |
| **Canvas** | Zoom overview threshold & display, status/word-count/size badges, canvas toolbar & zoom scaling, square grid, and batch split/merge tools. |
| **Cards** | Default card dimensions, hover/smooth editing, read-only CodeMirror preview & table widths, granular toggles for card/editor context menus & editor toolbar, auto-resize, node styles, and collapsible groups. |
| **Edges** | Granular toggles for the edge context menu, line width/path/arrowhead styles, floating & flip edges, and edge highlight/selection. |
| **Mindmap** | Branch buttons & spacing, default child edge style (Mindmap / Free edge), paragraph annotation cards, hover order tooltip, arrow-follows-line direction, and iThoughts keyboard movement. |
| **Advanced** | Canvas metadata link compatibility, Portals, Focus mode, and Canvas encapsulation. |

---

## Reused Features & Reference Plugins

| Reference Plugin | Reused Features |
| --- | --- |
| [Canvas Enhance](https://github.com/joeytoday/obsidian-canvas-enhance) | Core plugin foundation: mindmap engine, overview mode, node/edge styling, collapsible groups, re-layout, and metadata compatibility. |
| [Canvas Authoring](https://github.com/guopanqi/obsidian-canvas-authoring) | Directional green branch buttons, smooth edit transitions, and external rich-text/table paste-to-card creation. |
| [Director Canvas](https://community.obsidian.md/plugins/director-canvas) | Embedded `min-Director Canvas` floating editor formatting toolbar with font, size, and color palette controls. |
| [Awesome Format Bar](https://github.com/AwesomeDog/obsidian-awesome-format-bar) | Format painter concept and text/paragraph style transfer workflow in the floating editor bar. |
| [Canvas Loom](https://github.com/woxin667/Canvas-Loom) | Card numbering badges, split/merge cards, Markdown copy, card image export, card attribute manager, and canvas-wide Find & Replace. |
| [Table Width](https://community.obsidian.md/plugins/table-width) | Dragging table header dividers to resize and persist column widths inside cards. |
| [OneNote Style](https://github.com/Sundowna/obsidian-onenote-theme) | Visual foundation for the companion **mytheme** theme (menus, settings layout, and card appearance). |
