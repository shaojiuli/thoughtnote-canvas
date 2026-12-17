# ThoughtNote Canvas

> **English** | **[简体中文](README.zh-CN.md)**

## Overview

**ThoughtNote Canvas** transforms Obsidian's native `.canvas` into a **OneNote-style freeform whiteboard and infinite canvas mind map**—combining **iThoughts / XMind**-style mind-mapping efficiency with **OneNote / Heptabase**-style freeform writing and typography, paired with the custom **mytheme** theme (`#80397B` accent purple, `#EEE8D5` canvas & card surface). Ideal for users looking for a OneNote-style infinite canvas + mindmap workflow inside Obsidian.

Key Highlights:

1. **Paragraph Annotation Cards (Timeline / Progress-Bar Style Notes)**
   - **Segmentation Principle**: Splits card text by natural paragraphs (contiguous tables count as one block) and anchors to the bottom of each paragraph's first line. Entering *Link card as annotation* overlays each paragraph (and half-width left-aligned blank lines) inside the card so you can click or drag out an edge to any target card.
   - **Synchronized Tracking**: Displays equal-height `#80397B` vertical bars along the left/right inner borders of the source card. Whenever a paragraph shifts vertically, its linked annotation card and entire subtree follow automatically—ideal for building **timeline** or **progress-bar** style side notes alongside long text. Only when the paragraph is completely emptied does it degrade to a standard horizontal guide edge.

2. **Free Edges**
   - Switch between **Mindmap** (center-anchored) and **Free edge** styles: edges stay horizontal while the target card center remains within the source card's height, and switch to corner-anchored diagonals outside that range, paired with a narrow default arrowhead that rotates along the incoming line direction and tucks cleanly beneath the parent card.

3. **iThoughts-Style Mindmap Shortcuts & Branch Folding**
   - Green `+` branch buttons on left/right/bottom card sides with independent multi-level folding for right and bottom branches (expanded `-` collapse toggles appear on hover, selection, or editing; collapsed `+` toggles remain visible).
   - Supports downward mid-insertion when splitting downward branches, partial subtree rearrangement (*Rearrange selected cards* in the multi-card context menu), and `60px` default horizontal/vertical branch spacing.
   - Full keyboard workflow on single-selected cards: `Tab` (child right), `Enter` (sibling below), `Ctrl+→/←` (demote into previous sibling / promote up), `Ctrl+↑/↓` (swap sibling order by canvas position), and `Alt+Arrow` (navigate across cards).

4. **OneNote-Style Writing, Formatting Toolbar, Diagram Layout, Multi-Card PNG Export & Three-Tier Zoom Rendering**
   - Hover-to-select, click-anywhere-to-edit, `Ctrl/Cmd+Click` multi-selection with multi-selection drag lock, On2Od-style top-right horizontal 6-dot drag handle (`4px` card corners), enlarged heading/list fold hit area, drag-to-resize table column widths, double-click grip/right-border auto-fit, and clean Markdown/table pasting onto blank canvas areas (auto-trimming leading/trailing blank lines).
   - **Table & Formatting Enhancements**: Smart `Backspace`/`Delete` handling for blank lines above tables (deletes redundant blank lines while protecting the single structural blank line required after plain paragraphs), 1:1 HTML/Edit table row-height and spacing alignment, syntax-aware inline text coloring, and floating toolbar batch coloring across multi-selected table cells.
   - **Dual-Format Card Copy & Tall Card Calibration**: Copying cards (`Ctrl+C`) keeps native Canvas data and raw Markdown (`text/markdown`) for Obsidian notes while placing clean stripped plain text (tab-separated tables, no Markdown/HTML markers) into `text/plain` for external apps; tall cards automatically calibrate CodeMirror 6 height maps on open to prevent bottom whitespace.
   - **Per-Card Diagram Layout**: Right-click single or multiple cards to toggle **Diagram Layout** (`切换为结构图排版`) for crisp monospace ASCII/Unicode flowchart alignment in both Edit and HTML preview modes.
   - **Multi-Card PNG Copy & Export**: Right-click multi-selected cards to **Copy card image** or **Export card image** as PNG with full card borders, connecting edges, and arrowheads preserved.
   - **Three-Tier Zoom Rendering** (with *Read-only CodeMirror preview (experimental)* enabled, configured via *Zoom threshold* default `0.4` and *Read-only CodeMirror zoom threshold* default `0.7`):
     1. **Overview Tier (`zoom < 0.4`)**: Renders lightweight wrapped text overviews with emphasized single-line bold H1–H3 headings, direct left-click card dragging, and releases parked read-only CodeMirror editors; double-click editing remains allowed.
     2. **Mid-Zoom HTML-First Tier (`0.4 <= zoom < 0.7`)**: Renders and preloads (`0.4×` margin) native **HTML** without progressively mounting read-only CodeMirror during pan/hover. CodeMirror is mounted on demand only when **left-clicking a card to edit**, and only the **1 most recently edited card** stays cached as read-only CodeMirror after exiting edit (released back to HTML when editing another card, panning out of view, or zooming `< 0.4`), keeping pan/zoom overhead minimal.
     3. **High-Zoom Edit-First Tier (`zoom >= 0.7`)**: Keeps temporary HTML fallback + margin preload while panning, then progressively mounts visible cards as **read-only CodeMirror previews** once idle (1 editor per frame, LRU cap 24), reusing the same editor instance on click for zero layout jump.
   - **Integrated Canvas Search**: Press `Ctrl+F` on the canvas to open built-in Find & Replace with scrollable match previews and jump-to-highlight navigation.

---

## Feature Allocation Across Settings Tabs

| Tab | Allocated Features |
| --- | --- |
| **Basic** | Language, double-click card creation type, paste alignment, default card fonts, and collapsible companion plugins list (`Flexplorer`, `Hider`, `Open in New Tab`). |
| **Canvas** | Overview zoom threshold (`0.4`), read-only CodeMirror zoom threshold (`0.7`) & overview styling, status/word-count/size badges, canvas toolbar & zoom scaling, square grid, and batch split/merge tools. |
| **Cards** | Default card dimensions, hover/smooth editing, read-only CodeMirror preview & table widths, pill-chip multi-select toggles for single/multi-card floating toolbars, card/editor context menus & `min-Director` toolbar items, auto-resize, node styles, and collapsible groups. |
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
