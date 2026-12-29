import assert from "assert";
import { execFileSync } from "child_process";
import fs from "fs";
import path from "path";
import vm from "vm";

const rootDir = path.resolve(".");
const nodeBin = process.execPath;

function step(label, fn) {
  const t0 = Date.now();
  fn();
  console.log(`[PASS] ${label} (${Date.now() - t0}ms)`);
}

step("Build main.js via esbuild.config.mjs", () => {
  execFileSync(nodeBin, [path.join(rootDir, "esbuild.config.mjs")], {
    cwd: rootDir,
    stdio: "pipe",
  });
});

step("Syntax check main.js, src/main.js, and src/features/*.js", () => {
  const targets = [
    path.join(rootDir, "main.js"),
    path.join(rootDir, "src", "main.js"),
  ];
  const featuresDir = path.join(rootDir, "src", "features");
  for (const name of fs.readdirSync(featuresDir).sort()) {
    if (name.endsWith(".js")) {
      targets.push(path.join(featuresDir, name));
    }
  }
  for (const file of targets) {
    execFileSync(nodeBin, ["--check", file], { cwd: rootDir, stdio: "pipe" });
  }
  assert.ok(targets.length >= 10, `Expected >= 10 JS targets, got ${targets.length}`);
});

step("Verify key markers exist in built main.js & styles.css", () => {
  const mainText = fs.readFileSync(path.join(rootDir, "main.js"), "utf8");
  const requiredSymbols = [
    "ExportSelectionAsImageCommand",
    "styleSelection",
    "DEFAULT_SETTINGS_VALUES",
    "calibrateCardEditorHeightMap",
    "handleTableAdjacentDelete",
    "pasteMarkdownFromCanvas",
    "cardMarkdownToPlainText",
    "toggleDiagramLayout",
    "overviewExcerptStructured",
    "renderTimelineSettingsTab",
    "TimelineCanvasExtension",
    "computeTimelineCascadeLayout",
    "isTimelineManagedNode",
    "findBestTimelineSlotDropTarget",
    "isCardOutsideTimelineSlot",
    "computeTimelineCardDropPositions",
    "onAxisDraggingMove",
    "onCardDraggingMove",
    "attachAxisDragHandle",
    "resolveTimelineCanvasScale",
    "resolveTimelineSlotGap",
    "migrateTimelineMetaIfNeeded",
    "syncInteractionLayerForAxis",
    "hasAxisThicknessMismatch",
    "needsAxisGeometryHeal",
    "data-ce-timeline-axis",
    "ensureSlotHoverTracking",
    "ce-timeline-slot-card-hovered",
    "_ceApplyingHistory",
    "cloneTimelineCanvasData",
    "beginTimelineHistoryTransaction",
    "commitTimelineHistoryTransaction",
    "runTimelineHistoryTransaction",
    "mergeTimelineHistoryHead",
    "onHistoryRestored",
    "GroupAutoExpandCanvasExtension",
    "isNodeInsideGroupForAutoExpand",
    "computeGroupAutoExpandBounds",
    "groupAutoExpandEnabled",
    "groupAutoShrinkEnabled",
    "groupAutoExpandPadding",
  ];
  for (const sym of requiredSymbols) {
    assert.ok(mainText.includes(sym), `Missing symbol in built main.js: ${sym}`);
  }

  const cssText = fs.readFileSync(path.join(rootDir, "styles.css"), "utf8");
  const requiredCss = [
    ".ce-card-diagram-layout",
    ".ce-overview-structured",
    "mindmap-collapse-toggle[aria-expanded=true]",
    ".ce-timeline-axis",
    ".ce-timeline-tail-handle",
    ".ce-timeline-drag-grip",
    ".ce-timeline-drag-grip.is-dragging",
    ".ce-timeline-add-btn",
    ".ce-timeline-slot-add-btn",
    ".ce-timeline-slot-card-hovered",
    ".canvas-node.ce-timeline-slot.ce-timeline-vertical .ce-timeline-slot-add-btn",
    ".canvas-node.ce-timeline-slot.ce-timeline-horizontal .ce-timeline-slot-add-btn",
    ".ce-timeline-slot-drop-target",
    ".ce-timeline-drop-hint",
    ".canvas-node.ce-timeline-slot .collapse-button",
    ".canvas-node-interaction-layer[data-ce-timeline-axis=\"true\"]",
  ];
  for (const sel of requiredCss) {
    assert.ok(cssText.includes(sel), `Missing selector in styles.css: ${sel}`);
  }
  const openBraces = (cssText.match(/\{/g) || []).length;
  const closeBraces = (cssText.match(/\}/g) || []).length;
  assert.strictEqual(openBraces, closeBraces, `Unbalanced braces in styles.css: {=${openBraces}, }=${closeBraces}`);

  // Verify idle timeline slot container uses Obsidian default group style (no custom green tint)
  const idleSlotBlockMatch = cssText.match(/\.canvas-node\.ce-timeline-slot\s+\.canvas-node-container\s*\{([^}]*)\}/);
  assert.ok(idleSlotBlockMatch, "Expected .canvas-node.ce-timeline-slot .canvas-node-container rule");
  assert.ok(
    !/background-color\s*:/.test(idleSlotBlockMatch[1]),
    "Idle timeline slot container should not override background-color with a custom tint"
  );
});

step("Unit test overviewExcerptStructured (H1-H3 headings & priority)", () => {
  const code = fs.readFileSync(
    path.join(rootDir, "src", "features", "overview-excerpt.js"),
    "utf8"
  );
  const ctx = {};
  vm.runInNewContext(code, ctx);
  const res = ctx.overviewExcerptStructured(
    "---\ntags: test\n---\n# Title One\nNormal body\n## Sub Two\n### Sub Three\n| a | b |\n| --- | --- |\n| 1 | 2 |",
    true
  );
  assert.ok(res && res.hasHeadings, "Should detect H1-H3 headings");
  assert.strictEqual(res.items[0].level, 1);
  assert.strictEqual(res.items[0].text, "Title One");
  assert.strictEqual(res.items[1].level, 2);
  assert.strictEqual(res.items[2].level, 3);
  assert.ok(
    !res.text.includes("---"),
    "Frontmatter and table delimiter rows should be stripped"
  );
});

step("Unit test stripInlineHtmlTags & cardMarkdownToPlainText", () => {
  const code = fs.readFileSync(
    path.join(rootDir, "src", "features", "card-editing-and-preview.js"),
    "utf8"
  );
  const startIdx = code.indexOf("function stripInlineHtmlTags(");
  const endIdx = code.indexOf("// src/canvas-extensions/card-editing-canvas-extension.ts");
  assert.ok(startIdx >= 0 && endIdx > startIdx, "Could not locate cardMarkdownToPlainText slice");
  const slice = code.slice(startIdx, endIdx);
  const ctx = {
    copyVisibleCardText: (s) =>
      String(s || "")
        .replace(/^#{1,6}\s+/gm, "")
        .replace(/\*\*([^*]+)\*\*/g, "$1"),
    isTableDelimiterLine: (line) =>
      /^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/.test(line),
    splitTableRowCells: (line) => {
      const trimmed = line.replace(/^\s*\|/, "").replace(/\|\s*$/, "");
      const cells = [];
      let offset = line.indexOf(trimmed);
      for (const part of trimmed.split("|")) {
        cells.push({ from: offset, to: offset + part.length });
        offset += part.length + 1;
      }
      return cells;
    },
  };
  vm.runInNewContext(slice, ctx);
  const plain = ctx.cardMarkdownToPlainText(
    '# <span style="color:red">Title</span>\n**Bold** text\n| ColA | ColB |\n| --- | --- |\n| **v1** | v2 |'
  );
  assert.strictEqual(plain, "Title\nBold text\nColA\tColB\nv1\tv2");
});

step("Unit test Timeline date generator & cascade reflow layout", () => {
  const code = fs.readFileSync(
    path.join(rootDir, "src", "features", "timeline-extension.js"),
    "utf8"
  );
  const ctx = { CanvasExtension: class {} };
  vm.runInNewContext(code, ctx);

  // Calendar forward generation
  const fwd = Array.from(ctx.generateTimelineForwardDates("2026-01-29", 2, "day", 3));
  assert.deepStrictEqual(fwd, ["2026-01-31", "2026-02-02", "2026-02-04"]);

  // Range generation (custom novel chapters)
  const rng = Array.from(ctx.generateTimelineRangeDates("第1章", "第7章", 2, "custom", 50));
  assert.deepStrictEqual(rng, ["第1章", "第3章", "第5章", "第7章"]);

  // Infer next date from last two entries
  const inferred = ctx.inferTimelineNextDateLabel(
    [{ label: "12-10" }, { label: "12-15" }],
    "12-01",
    1,
    "day"
  );
  assert.strictEqual(inferred, "12-20");

  // Cascade push & auto-extend axis
  const layout = ctx.computeTimelineCascadeLayout(
    { x: 0, y: 0, width: 148, height: 400 },
    {
      orientation: "vertical",
      minGapPx: 40,
      slotGapFromAxis: 28,
      defaultSlotWidth: 360,
      defaultSlotHeight: 140,
      entries: [
        { id: "e1", slotNodeId: "s1", offset: 44 },
        { id: "e2", slotNodeId: "s2", offset: 120 }
      ]
    },
    {
      s1: { width: 420, height: 320 },
      s2: { width: 360, height: 160 }
    }
  );
  assert.strictEqual(layout.placements[0].actualOffset, 44);
  assert.strictEqual(layout.placements[1].actualOffset, 44 + 320 + 40);
  assert.ok(layout.nextAxisHeight >= 44 + 320 + 40 + 160 + 72, "Axis should auto-extend when slots overflow");

  // Horizontal cascade layout
  const hLayout = ctx.computeTimelineCascadeLayout(
    { x: 10, y: 20, width: 400, height: 92 },
    {
      orientation: "horizontal",
      minGapPx: 30,
      slotGapFromAxis: 28,
      defaultSlotWidth: 260,
      defaultSlotHeight: 140,
      entries: [
        { id: "h1", slotNodeId: "hs1", offset: 44 },
        { id: "h2", slotNodeId: "hs2", offset: 100 }
      ]
    },
    {
      hs1: { width: 300, height: 140 },
      hs2: { width: 260, height: 140 }
    }
  );
  assert.strictEqual(hLayout.placements[0].slotY, 20 + 92 + 28);
  assert.strictEqual(hLayout.placements[1].actualOffset, 44 + 300 + 30);
  assert.ok(hLayout.nextAxisWidth >= 44 + 300 + 30 + 260 + 72, "Horizontal axis should auto-extend");

  // Pure drop-target, slot-gap & zoom-scale helpers
  const clone = (v) => JSON.parse(JSON.stringify(v));
  assert.strictEqual(ctx.resolveTimelineSlotGap(0, 6), 0, "0px slot gap must be respected");
  assert.strictEqual(ctx.resolveTimelineSlotGap("", 6), 6, "Empty string should fall back to default 6px");
  assert.strictEqual(ctx.resolveTimelineSlotGap(undefined, 6), 6, "Undefined should fall back to default 6px");
  assert.strictEqual(ctx.resolveTimelineSlotGap(-10, 6), 0, "Negative slot gap should clamp to 0");
  assert.strictEqual(ctx.resolveTimelineSlotGap("12", 6), 12, "Numeric string should parse cleanly");

  const zeroGapLayout = ctx.computeTimelineCascadeLayout(
    { x: 10, y: 0, width: 148, height: 400 },
    { orientation: "vertical", slotGapFromAxis: 0, entries: [{ id: "z1", slotNodeId: "zs1", offset: 44 }] },
    {}
  );
  assert.strictEqual(zeroGapLayout.placements[0].slotX, 10 + 148, "0px slot gap should place slot flush against axis");
  const defaultGapLayout = ctx.computeTimelineCascadeLayout(
    { x: 10, y: 0, width: 148, height: 400 },
    { orientation: "vertical", entries: [{ id: "d1", slotNodeId: "ds1", offset: 44 }] },
    {}
  );
  assert.strictEqual(defaultGapLayout.placements[0].slotX, 10 + 148 + 6, "Default slot gap should be 6px");

  assert.strictEqual(ctx.resolveTimelineCanvasScale({ scale: 1.5, tZoom: -1 }), 1.5);
  assert.strictEqual(ctx.resolveTimelineCanvasScale({ tZoom: -1 }), 0.5);
  assert.strictEqual(ctx.resolveTimelineCanvasScale({ tZoom: 0 }), 1);
  assert.strictEqual(ctx.resolveTimelineCanvasScale({ tZoom: 1 }), 2);
  assert.strictEqual(ctx.resolveTimelineCanvasScale({ zoom: -2 }), 0.25);
  assert.strictEqual(ctx.resolveTimelineCanvasScale({}), 1);
  const expanded = ctx.expandTimelineRect({ x: 100, y: 200, width: 300, height: 140 }, 24);
  assert.deepStrictEqual(clone(expanded), { x: 76, y: 176, width: 348, height: 188 });
  assert.strictEqual(
    ctx.timelineRectIntersectionArea({ x: 0, y: 0, width: 100, height: 100 }, { x: 50, y: 50, width: 100, height: 100 }),
    2500
  );
  assert.strictEqual(
    ctx.timelineRectIntersectionArea({ x: 0, y: 0, width: 50, height: 50 }, { x: 60, y: 0, width: 50, height: 50 }),
    0
  );

  const slots = [
    { slotNodeId: "s1", rect: { x: 200, y: 100, width: 360, height: 140 } },
    { slotNodeId: "s2", rect: { x: 200, y: 320, width: 360, height: 140 } },
  ];
  // Near top edge of s1 within 24px margin -> hits s1
  const hitMargin = ctx.findBestTimelineSlotDropTarget({ x: 220, y: 30, width: 120, height: 56 }, slots, 24);
  assert.strictEqual(hitMargin && hitMargin.slotNodeId, "s1");
  // Far away -> null
  const hitMiss = ctx.findBestTimelineSlotDropTarget({ x: 900, y: 900, width: 120, height: 80 }, slots, 24);
  assert.strictEqual(hitMiss, null);
  // Overlapping s2 deeper than s1 -> picks s2
  const hitDeep = ctx.findBestTimelineSlotDropTarget({ x: 220, y: 220, width: 160, height: 160 }, slots, 24);
  assert.strictEqual(hitDeep && hitDeep.slotNodeId, "s2");

  // Drag-out detection (center > 24px outside slot)
  assert.strictEqual(
    ctx.isCardOutsideTimelineSlot({ x: 220, y: 120, width: 100, height: 80 }, slots[0].rect, 24),
    false
  );
  assert.strictEqual(
    ctx.isCardOutsideTimelineSlot({ x: 620, y: 120, width: 100, height: 80 }, slots[0].rect, 24),
    true
  );

  // Drop stacking positions: empty slot vs occupied slot
  const emptyPos = ctx.computeTimelineCardDropPositions(
    { x: 200, y: 100, width: 360, height: 140 },
    [],
    [{ width: 240, height: 100 }, { width: 240, height: 80 }],
    16,
    12
  );
  assert.deepStrictEqual(clone(emptyPos), [
    { x: 216, y: 116 },
    { x: 216, y: 228 },
  ]);
  const stackedPos = ctx.computeTimelineCardDropPositions(
    { x: 200, y: 100, width: 360, height: 140 },
    [{ x: 216, y: 116, width: 240, height: 100 }],
    [{ width: 240, height: 90 }],
    16,
    12
  );
  assert.deepStrictEqual(clone(stackedPos), [{ x: 216, y: 228 }]);
});

step("Integration test Timeline axis drag-follow, card drop-in hint/reflow, and drag-out release", () => {
  const code = fs.readFileSync(
    path.join(rootDir, "src", "features", "timeline-extension.js"),
    "utf8"
  );

  function makeClassList() {
    const set = new Set();
    return {
      add: (...cls) => cls.forEach((c) => set.add(c)),
      remove: (...cls) => cls.forEach((c) => set.delete(c)),
      toggle: (c, force) => (force === undefined ? (set.has(c) ? set.delete(c) : set.add(c)) : (force ? set.add(c) : set.delete(c))),
      contains: (c) => set.has(c),
    };
  }

  function makeEl(tag = "div") {
    const listeners = new Map();
    const el = {
      tagName: tag.toUpperCase(),
      className: "",
      textContent: "",
      title: "",
      innerHTML: "",
      children: [],
      parentNode: null,
      classList: makeClassList(),
      style: {
        props: {},
        setProperty(k, v) { this.props[k] = v; },
        removeProperty(k) { delete this.props[k]; },
      },
      ownerDocument: null,
      appendChild(child) {
        child.parentNode = this;
        this.children.push(child);
        return child;
      },
      remove() {
        if (this.parentNode) {
          this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
          this.parentNode = null;
        }
      },
      contains(target) {
        return this === target || this.children.some((c) => c.contains(target));
      },
      querySelector(sel) {
        const cls = sel.replace(/^:scope\s*>\s*/, "").replace(/^\./, "");
        return this.children.find((c) => c.className.split(/\s+/).includes(cls) || c.classList.contains(cls)) || null;
      },
      closest(sel) {
        const cls = sel.replace(/^\./, "");
        let cur = this;
        while (cur) {
          if (cur.className.split(/\s+/).includes(cls) || cur.classList.contains(cls)) return cur;
          cur = cur.parentNode;
        }
        return null;
      },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
      removeAttribute(k) { delete this.attrs[k]; },
      attrs: {},
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      removeEventListener(type, fn) {
        if (!listeners.has(type)) return;
        listeners.set(type, listeners.get(type).filter((f) => f !== fn));
      },
      dispatch(type, evt) {
        for (const fn of [...(listeners.get(type) || [])]) fn(evt);
      },
      empty() { this.children = []; this.innerHTML = ""; },
    };
    return el;
  }

  const docListeners = new Map();
  const mockDoc = {
    createElement(tag) {
      const el = makeEl(tag);
      el.ownerDocument = mockDoc;
      return el;
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      if (!docListeners.has(type)) return;
      docListeners.set(type, docListeners.get(type).filter((f) => f !== fn));
    },
    dispatch(type, evt) {
      for (const fn of [...(docListeners.get(type) || [])]) fn(evt);
    },
    activeElement: null,
  };

  function makeNode(id, data) {
    let cur = { id, ...data };
    const nodeEl = mockDoc.createElement("div");
    const node = {
      id,
      x: cur.x,
      y: cur.y,
      prevX: cur.x,
      prevY: cur.y,
      width: cur.width,
      height: cur.height,
      nodeEl,
      isEditing: false,
      getData: () => cur,
      setData(next) {
        cur = { ...next };
        this.x = cur.x;
        this.y = cur.y;
        this.width = cur.width;
        this.height = cur.height;
      },
      moveTo(pos) {
        this.x = pos.x;
        this.y = pos.y;
        cur = { ...cur, x: pos.x, y: pos.y };
      },
    };
    return node;
  }

  const handlers = new Map();
  const emit = (ev, ...args) => {
    for (const fn of handlers.get(ev) || []) fn(...args);
  };

  let saveCount = 0;
  let lastSelectedOnly = null;
  const interactionEl = makeEl("div");
  const nodes = new Map();
  const canvas = {
    nodes,
    selection: new Set(),
    isDragging: false,
    readonly: false,
    wrapperEl: makeEl("div"),
    nodeInteractionLayer: { interactionEl, target: null },
    selectOnly(n) { lastSelectedOnly = n; this.selection = new Set(n ? [n] : []); },
    requestSave() { saveCount++; },
  };

  const axis = makeNode("axis-1", {
    type: "text",
    x: 0,
    y: 0,
    width: 148,
    height: 600,
    text: "",
    ceTimeline: {
      role: "axis",
      orientation: "vertical",
      minGapPx: 36,
      slotGapFromAxis: 28,
      defaultSlotWidth: 360,
      defaultSlotHeight: 140,
      cardPadding: 16,
      accentColor: "#10b981",
      entries: [
        { id: "e1", label: "2026-01-01", offset: 44, actualOffset: 44, slotNodeId: "slot-1", cardIds: ["card-1"], cardCount: 1 },
        { id: "e2", label: "2026-01-02", offset: 220, actualOffset: 220, slotNodeId: "slot-2", cardIds: [], cardCount: 0 },
      ],
    },
  });
  const slot1 = makeNode("slot-1", {
    type: "group",
    x: 176,
    y: 44,
    width: 360,
    height: 140,
    label: "2026-01-01",
    ceTimeline: { role: "slot", axisNodeId: "axis-1", entryId: "e1" },
  });
  const slot2 = makeNode("slot-2", {
    type: "group",
    x: 176,
    y: 220,
    width: 360,
    height: 140,
    label: "2026-01-02",
    ceTimeline: { role: "slot", axisNodeId: "axis-1", entryId: "e2" },
  });
  const card1 = makeNode("card-1", { type: "text", x: 192, y: 60, width: 280, height: 100, text: "Event 1" });
  const card2 = makeNode("card-2", { type: "text", x: 700, y: 60, width: 280, height: 120, text: "Event 2" });
  for (const n of [axis, slot1, slot2, card1, card2]) {
    n.canvas = canvas;
    nodes.set(n.id, n);
  }

  const plugin = {
    settings: {},
    app: {
      workspace: {
        on(ev, fn) {
          if (!handlers.has(ev)) handlers.set(ev, []);
          handlers.get(ev).push(fn);
          return { ev, fn };
        },
      },
    },
    addCommand() {},
    registerEvent() {},
    registerDomEvent() {},
    register() {},
    getCanvases: () => [canvas],
  };

  const ctx = {
    CanvasExtension: class {
      constructor(p) { this.plugin = p; }
    },
    CanvasHelper: { canvasCommand: (_p, _c, fn) => fn },
    getTimelineSetting: (_s, k) => ({
      timelineFeatureEnabled: true,
      timelineAutoReflow: true,
      timelineCardPadding: 16,
      timelineAccentColor: "#10b981",
      timelineDefaultStartDate: "2026-01-01",
    }[k]),
    timelineText: (zh, _en) => zh,
    document: mockDoc,
    window: { setTimeout: () => 1, clearTimeout() {} },
    console,
  };
  vm.runInNewContext(code, ctx);
  const ext = new ctx.TimelineCanvasExtension(plugin);
  ext.init();
  ext.rememberAxisPosition(axis);

  // 1. Real-time axis drag -> slots & child cards follow immediately
  canvas.selection = new Set([axis]);
  canvas.isDragging = true;
  emit("canvas-enhance:dragging-state-changed", canvas, true);
  axis.moveTo({ x: 120, y: 80 });
  emit("canvas-enhance:node-moved", canvas, axis, false);
  assert.strictEqual(slot1.x, 176 + 120, "Slot 1 should follow axis X in real time");
  assert.strictEqual(slot1.y, 44 + 80, "Slot 1 should follow axis Y in real time");
  assert.strictEqual(slot2.x, 176 + 120, "Slot 2 should follow axis X in real time");
  assert.strictEqual(slot2.y, 220 + 80, "Slot 2 should follow axis Y in real time");
  assert.strictEqual(card1.x, 192 + 120, "Child card 1 should follow axis X in real time");
  assert.strictEqual(card1.y, 60 + 80, "Child card 1 should follow axis Y in real time");
  assert.ok(axis.nodeEl.classList.contains("is-dragging"), "Axis should have .is-dragging while dragging");

  canvas.isDragging = false;
  emit("canvas-enhance:dragging-state-changed", canvas, false);
  assert.ok(!axis.nodeEl.classList.contains("is-dragging"), "Axis should clear .is-dragging on drop");
  assert.ok(saveCount >= 1, "Axis drag drop should request save");

  // 2. Drag external card-2 into slot-1 -> green floating drop hint shown, then snaps & cascades slot-2 on drop
  const slot2YBeforeDrop = slot2.y;
  canvas.selection = new Set([card2]);
  canvas.isDragging = true;
  emit("canvas-enhance:dragging-state-changed", canvas, true);
  card2.moveTo({ x: slot1.x + 20, y: slot1.y + 30 });
  emit("canvas-enhance:node-moved", canvas, card2, false);
  assert.ok(slot1.nodeEl.classList.contains("ce-timeline-slot-drop-target"), "Target slot should get drop-target highlight");
  assert.ok(slot1.nodeEl.querySelector(".ce-timeline-drop-hint"), "Target slot should mount .ce-timeline-drop-hint pill");

  canvas.isDragging = false;
  emit("canvas-enhance:dragging-state-changed", canvas, false);
  assert.ok(!slot1.nodeEl.classList.contains("ce-timeline-slot-drop-target"), "Drop-target class should clear on drop");
  assert.strictEqual(slot1.nodeEl.querySelector(".ce-timeline-drop-hint"), null, "Drop hint pill should unmount on drop");
  const entry1AfterDrop = axis.getData().ceTimeline.entries.find((e) => e.id === "e1");
  assert.deepStrictEqual(Array.from(entry1AfterDrop.cardIds), ["card-1", "card-2"], "Dropped card should persist in entry.cardIds");
  assert.ok(card2.y >= card1.y + card1.height + 12, "Dropped card should stack below existing card");
  assert.ok(slot1.height >= 100 + 12 + 120 + 32, "Slot 1 should auto-expand to wrap both cards");
  assert.ok(slot2.y > slot2YBeforeDrop, "Slot 2 should cascade downward after slot 1 expands");

  // 3. Drag card-2 OUT of slot-1 (> 24px outside) -> detaches cleanly & shrinks slot-1 without snapping back
  canvas.selection = new Set([card2]);
  canvas.isDragging = true;
  emit("canvas-enhance:dragging-state-changed", canvas, true);
  card2.moveTo({ x: slot1.x + slot1.width + 200, y: slot1.y + 20 });
  emit("canvas-enhance:node-moved", canvas, card2, false);
  const droppedOutX = card2.x;
  canvas.isDragging = false;
  emit("canvas-enhance:dragging-state-changed", canvas, false);
  const entry1AfterOut = axis.getData().ceTimeline.entries.find((e) => e.id === "e1");
  assert.deepStrictEqual(Array.from(entry1AfterOut.cardIds), ["card-1"], "Dragged-out card should be removed from entry.cardIds");
  assert.strictEqual(card2.x, droppedOutX, "Dragged-out card should stay where user dropped it");
  assert.strictEqual(slot1.height, 140, "Slot 1 should shrink back to default height after card leaves");

  // 4. Custom pointer drag via .ce-timeline-drag-grip & .ce-timeline-track at 50% zoom (tZoom = -1)
  canvas.tZoom = -1;
  ext.renderAxisOverlay(canvas, axis);
  const overlayEl = axis.nodeEl.querySelector(":scope > .ce-timeline-overlay");
  const gripEl = overlayEl.querySelector(".ce-timeline-drag-grip");
  const trackEl = overlayEl.querySelector(".ce-timeline-track");
  assert.ok(gripEl && trackEl, "Overlay should mount .ce-timeline-drag-grip and .ce-timeline-track");

  const axBeforeGrip = axis.x;
  const ayBeforeGrip = axis.y;
  const s1xBeforeGrip = slot1.x;
  const c1xBeforeGrip = card1.x;
  const savesBeforeGrip = saveCount;
  gripEl.dispatch("pointerdown", { button: 0, clientX: 100, clientY: 100, preventDefault() {}, stopPropagation() {} });
  assert.strictEqual(lastSelectedOnly, axis, "Grip pointerdown should select the timeline axis node");
  assert.strictEqual(interactionEl.getAttribute("data-ce-timeline-axis"), "true", "Grip pointerdown should keep interaction layer suppressed for timeline axis");
  assert.ok(gripEl.classList.contains("is-dragging") && axis.nodeEl.classList.contains("is-dragging"), "Grip pointerdown should enter .is-dragging");
  mockDoc.dispatch("pointermove", { clientX: 150, clientY: 130, preventDefault() {} });
  assert.strictEqual(axis.x, axBeforeGrip + 100, "Grip drag at 50% zoom should move axis by +100 canvas px");
  assert.strictEqual(axis.y, ayBeforeGrip + 60, "Grip drag at 50% zoom should move axis Y by +60 canvas px");
  assert.strictEqual(slot1.x, s1xBeforeGrip + 100, "Grip drag should translate bound slot in real time");
  assert.strictEqual(card1.x, c1xBeforeGrip + 100, "Grip drag should translate child card in real time");
  mockDoc.dispatch("pointerup", {});
  assert.ok(!gripEl.classList.contains("is-dragging") && !axis.nodeEl.classList.contains("is-dragging"), "Grip pointerup should clear .is-dragging");
  assert.strictEqual(saveCount, savesBeforeGrip + 1, "Grip drag should requestSave once on drop");

  // Track drag below 4px threshold must NOT drag or save (keeps dblclick intact)
  const savesBeforeTrackClick = saveCount;
  const axBeforeTrackClick = axis.x;
  let trackDownPrevented = false;
  trackEl.dispatch("pointerdown", {
    button: 0,
    clientX: 200,
    clientY: 200,
    preventDefault() { trackDownPrevented = true; },
    stopPropagation() {},
  });
  assert.strictEqual(trackDownPrevented, false, "Track pointerdown must not call preventDefault before threshold");
  mockDoc.dispatch("pointermove", { clientX: 202, clientY: 201, preventDefault() {} });
  assert.ok(!trackEl.classList.contains("is-dragging"), "Small move below 4px threshold should not activate track drag");
  mockDoc.dispatch("pointerup", {});
  assert.strictEqual(axis.x, axBeforeTrackClick, "Small move below threshold should not move axis");
  assert.strictEqual(saveCount, savesBeforeTrackClick, "No-op track click should not call requestSave");

  // 5. v1 -> v2 migration: default 28px gap migrates to 6px and reflows; custom v1 gap is preserved
  const v1Axis = makeNode("axis-v1", {
    type: "text",
    x: 0,
    y: 0,
    width: 148,
    height: 400,
    text: "",
    ceTimeline: {
      role: "axis",
      version: 1,
      orientation: "vertical",
      minGapPx: 36,
      slotGapFromAxis: 28,
      defaultSlotWidth: 360,
      defaultSlotHeight: 140,
      entries: [{ id: "ve1", label: "2026-01-01", offset: 44, actualOffset: 44, slotNodeId: "vslot-1", cardIds: [], cardCount: 0 }],
    },
  });
  const v1Slot = makeNode("vslot-1", {
    type: "group",
    x: 176,
    y: 44,
    width: 360,
    height: 140,
    label: "2026-01-01",
    ceTimeline: { role: "slot", axisNodeId: "axis-v1", entryId: "ve1" },
  });
  const v1CustomAxis = makeNode("axis-v1-custom", {
    type: "text",
    x: 0,
    y: 600,
    width: 148,
    height: 400,
    text: "",
    ceTimeline: { role: "axis", version: 1, orientation: "vertical", slotGapFromAxis: 16, entries: [] },
  });
  for (const n of [v1Axis, v1Slot, v1CustomAxis]) {
    n.canvas = canvas;
    nodes.set(n.id, n);
  }
  ext.syncAllAxes(canvas, false);
  assert.strictEqual(v1Axis.getData().ceTimeline.version, 2, "v1 timeline should migrate to version 2");
  assert.strictEqual(v1Axis.getData().ceTimeline.slotGapFromAxis, 6, "v1 default 28px gap should migrate to 6px");
  assert.strictEqual(v1Slot.x, 148 + 6, "Migrated v1 slot should reflow to axis.width + 6px");
  assert.strictEqual(v1CustomAxis.getData().ceTimeline.version, 2, "Custom v1 timeline should bump version to 2");
  assert.strictEqual(v1CustomAxis.getData().ceTimeline.slotGapFromAxis, 16, "Custom v1 gap (16px) must be preserved");

  // 6. node-interaction tagging & cleanup on axis vs normal card vs removal
  emit("canvas-enhance:node-interaction", canvas, axis);
  assert.strictEqual(interactionEl.getAttribute("data-ce-timeline-axis"), "true", "Targeting timeline axis should tag interaction layer");
  emit("canvas-enhance:node-interaction", canvas, card1);
  assert.strictEqual(interactionEl.getAttribute("data-ce-timeline-axis"), null, "Targeting normal card should clear axis tag");
  emit("canvas-enhance:node-interaction", canvas, axis);
  assert.strictEqual(interactionEl.getAttribute("data-ce-timeline-axis"), "true");
  emit("canvas-enhance:node-removed", canvas, v1CustomAxis);
  assert.strictEqual(interactionEl.getAttribute("data-ce-timeline-axis"), null, "Removing timeline axis should clear axis tag");

  // 7. Auto-heal corrupted axis thickness & drifted slot in a single pass on syncAllAxes & node-resized
  const brokenAxis = makeNode("axis-broken", {
    type: "text",
    x: 50,
    y: 0,
    width: 280, // corrupted by native horizontal resize (canonical = 148)
    height: 400,
    text: "",
    ceTimeline: {
      role: "axis",
      version: 2,
      orientation: "vertical",
      minGapPx: 36,
      slotGapFromAxis: 6,
      defaultSlotWidth: 360,
      defaultSlotHeight: 140,
      entries: [{ id: "be1", label: "2026-01-01", offset: 44, actualOffset: 44, slotNodeId: "bslot-1", cardIds: [], cardCount: 0 }],
    },
  });
  const brokenSlot = makeNode("bslot-1", {
    type: "group",
    x: 340, // drifted away from 50 + 148 + 6 = 204
    y: 44,
    width: 360,
    height: 140,
    label: "2026-01-01",
    ceTimeline: { role: "slot", axisNodeId: "axis-broken", entryId: "be1" },
  });
  for (const n of [brokenAxis, brokenSlot]) {
    n.canvas = canvas;
    nodes.set(n.id, n);
  }
  ext.syncAllAxes(canvas, false);
  assert.strictEqual(brokenAxis.width, 148, "Corrupted vertical axis width should auto-heal to 148px on load");
  assert.strictEqual(brokenSlot.x, 50 + 148 + 6, "Drifted slot should snap back to axis.x + 148 + 6 in one pass");

  brokenAxis.setData({ ...brokenAxis.getData(), width: 220 });
  emit("canvas-enhance:node-resized", canvas, brokenAxis);
  assert.strictEqual(brokenAxis.width, 148, "node-resized with mismatched thickness should immediately restore canonical width");

  // 8. Slot orientation classes & card-in-slot hover reveal (.ce-timeline-slot-card-hovered)
  slot1.nodeEl.classList.add("canvas-node");
  card1.nodeEl.classList.add("canvas-node");
  card2.nodeEl.classList.add("canvas-node");
  ext.decorateSlotNode(slot1, canvas, axis);
  assert.ok(slot1.nodeEl.classList.contains("ce-timeline-vertical"), "Vertical slot should have .ce-timeline-vertical");
  assert.ok(!slot1.nodeEl.classList.contains("ce-timeline-horizontal"), "Vertical slot should not have .ce-timeline-horizontal");

  // Hovering a card inside slot1 reveals slot1's outside add button via .ce-timeline-slot-card-hovered
  const card1ChildEl = mockDoc.createElement("div");
  card1.nodeEl.appendChild(card1ChildEl);
  canvas.wrapperEl.dispatch("pointerover", { target: card1ChildEl });
  assert.ok(slot1.nodeEl.classList.contains("ce-timeline-slot-card-hovered"), "Hovering card inside slot should add .ce-timeline-slot-card-hovered");

  // Hovering unrelated card2 (dragged outside earlier) clears .ce-timeline-slot-card-hovered
  canvas.wrapperEl.dispatch("pointerover", { target: card2.nodeEl });
  assert.ok(!slot1.nodeEl.classList.contains("ce-timeline-slot-card-hovered"), "Hovering unrelated card should clear .ce-timeline-slot-card-hovered");

  // Re-hover card1 then pointerleave clears it
  canvas.wrapperEl.dispatch("pointerover", { target: card1ChildEl });
  assert.ok(slot1.nodeEl.classList.contains("ce-timeline-slot-card-hovered"));
  canvas.wrapperEl.dispatch("pointerleave", {});
  assert.ok(!slot1.nodeEl.classList.contains("ce-timeline-slot-card-hovered"), "pointerleave should clear .ce-timeline-slot-card-hovered");

  // Flipping axis orientation updates slot classes to .ce-timeline-horizontal immediately
  ext.toggleAxisOrientation(canvas, axis);
  assert.ok(slot1.nodeEl.classList.contains("ce-timeline-horizontal"), "Horizontal toggle should add .ce-timeline-horizontal to slots");
  assert.ok(!slot1.nodeEl.classList.contains("ce-timeline-vertical"), "Horizontal toggle should remove .ce-timeline-vertical from slots");

  // 9. Atomic Undo / Redo history transactions, branching, merge head, and _ceApplyingHistory restore
  const origObj = { nodes: [{ id: "a", ceTimeline: { entries: [{ id: "e1", cardIds: ["c1"] }] } }], edges: [] };
  const clonedObj = ctx.cloneTimelineCanvasData(origObj);
  origObj.nodes[0].ceTimeline.entries[0].cardIds.push("c2");
  assert.deepStrictEqual(Array.from(clonedObj.nodes[0].ceTimeline.entries[0].cardIds), ["c1"], "cloneTimelineCanvasData must deep-clone entries/cardIds");

  let nextIdSeq = 1;
  const hNodes = new Map();
  let hSaveCalls = [];
  let hUiUpdates = 0;
  const hCanvas = {
    nodes: hNodes,
    selection: new Set(),
    isDragging: false,
    readonly: false,
    _ceApplyingHistory: false,
    wrapperEl: makeEl("div"),
    nodeInteractionLayer: { interactionEl: makeEl("div"), target: null },
    history: { data: [], current: -1 },
    getData() {
      return { nodes: Array.from(hNodes.values()).map((n) => JSON.parse(JSON.stringify(n.getData()))), edges: [] };
    },
    pushHistory(snapshot) {
      this.history.data = this.history.data.slice(0, this.history.current + 1);
      this.history.data.push(JSON.parse(JSON.stringify(snapshot)));
      this.history.current = this.history.data.length - 1;
    },
    overrideHistory() {
      if (this.history.current >= 0 && this.history.current < this.history.data.length) {
        this.history.data[this.history.current] = this.getData();
      }
    },
    updateHistoryUI() { hUiUpdates++; },
    requestSave(saveHistory = true) { hSaveCalls.push(saveHistory); },
    createTextNode({ pos, size, text }) {
      const n = makeNode(`txt-${nextIdSeq++}`, { type: "text", x: pos.x, y: pos.y, width: size.width, height: size.height, text: text || "" });
      n.canvas = this;
      hNodes.set(n.id, n);
      // Simulate Obsidian pushing an intermediate history entry on createTextNode
      this.pushHistory(this.getData());
      return n;
    },
    createGroupNode({ pos, size, label }) {
      const n = makeNode(`grp-${nextIdSeq++}`, { type: "group", x: pos.x, y: pos.y, width: size.width, height: size.height, label: label || "" });
      n.canvas = this;
      hNodes.set(n.id, n);
      // Simulate Obsidian pushing an intermediate history entry on createGroupNode
      this.pushHistory(this.getData());
      return n;
    },
    removeNode(n) {
      hNodes.delete(n.id);
      this.pushHistory(this.getData());
    },
    importData(snapshot) {
      hNodes.clear();
      for (const nd of snapshot.nodes) {
        const n = makeNode(nd.id, nd);
        n.canvas = this;
        hNodes.set(n.id, n);
      }
      emit("canvas-enhance:data-loaded:after", this);
    },
    undo() {
      if (this.history.current <= 0) return;
      this._ceApplyingHistory = true;
      try {
        this.history.current--;
        this.importData(this.history.data[this.history.current]);
        emit("canvas-enhance:undo", this);
      } finally {
        this._ceApplyingHistory = false;
      }
    },
    redo() {
      if (this.history.current >= this.history.data.length - 1) return;
      this._ceApplyingHistory = true;
      try {
        this.history.current++;
        this.importData(this.history.data[this.history.current]);
        emit("canvas-enhance:redo", this);
      } finally {
        this._ceApplyingHistory = false;
      }
    },
  };
  ctx.CanvasHelper.getCenterCoordinates = () => ({ x: 0, y: 0 });

  // 9a. createTimeline creates axis + 2 slots + reflows in ONE atomic undo step (baseline [0] + created [1])
  const createdAxis = ext.createTimeline(hCanvas, "vertical", { x: 0, y: 0 });
  assert.strictEqual(hCanvas.history.data.length, 2, "createTimeline must coalesce axis + 2 slots + reflow into 1 atomic history step");
  assert.strictEqual(hCanvas.history.current, 1);
  assert.strictEqual(hSaveCalls[hSaveCalls.length - 1], false, "Transaction commit should call requestSave(false)");
  assert.ok(hUiUpdates >= 1, "Transaction commit should call updateHistoryUI()");
  assert.strictEqual(hNodes.size, 3, "Timeline should have 1 axis + 2 slots");

  // 9b. addDateEntry produces 1 atomic step (index 2)
  ext.addDateEntry(hCanvas, createdAxis, { label: "2026-01-03" });
  assert.strictEqual(hCanvas.history.data.length, 3, "addDateEntry must add exactly 1 history step");
  assert.strictEqual(hCanvas.history.current, 2);
  assert.strictEqual(hNodes.size, 4);

  // 9c. Undo restores 2-entry state with ZERO requestSave calls and intact redo stack
  const savesBeforeUndo = hSaveCalls.length;
  hCanvas.undo();
  assert.strictEqual(hCanvas.history.current, 1, "Undo should move history cursor to 1");
  assert.strictEqual(hCanvas.history.data.length, 3, "Undo must preserve redo stack");
  assert.strictEqual(hNodes.size, 3, "Undo of addDateEntry should remove the 3rd slot");
  assert.strictEqual(hSaveCalls.length, savesBeforeUndo, "Undo restore must not call requestSave");

  // 9d. Redo restores 3-entry state cleanly with ZERO requestSave calls
  hCanvas.redo();
  assert.strictEqual(hCanvas.history.current, 2, "Redo should restore history cursor to 2");
  assert.strictEqual(hNodes.size, 4, "Redo of addDateEntry should restore the 3rd slot");
  assert.strictEqual(hSaveCalls.length, savesBeforeUndo, "Redo restore must not call requestSave");

  // 9e. Undo twice returns to empty canvas (before createTimeline) in 1 step per action
  hCanvas.undo();
  hCanvas.undo();
  assert.strictEqual(hCanvas.history.current, 0);
  assert.strictEqual(hNodes.size, 0, "Single undo of createTimeline should remove axis + both slots atomically");

  // 9f. Redo once, then branch with a new addDateEntry -> truncates stale redo cleanly without clobbering base
  hCanvas.redo();
  assert.strictEqual(hCanvas.history.current, 1);
  const restoredAxis = hNodes.get(createdAxis.id);
  ext.addDateEntry(hCanvas, restoredAxis, { label: "2026-02-01" });
  assert.strictEqual(hCanvas.history.data.length, 3, "Branching after undo should truncate stale redo and push 1 new step");
  assert.strictEqual(hCanvas.history.current, 2);
  assert.strictEqual(restoredAxis.getData().ceTimeline.entries[2].label, "2026-02-01");

  // 9g. No-op transaction produces 0 new history steps
  const histLenBeforeNoop = hCanvas.history.data.length;
  ext.runTimelineHistoryTransaction(hCanvas, () => {});
  assert.strictEqual(hCanvas.history.data.length, histLenBeforeNoop, "No-op transaction must not push a history entry");
});

step("Unit & integration test GroupAutoExpand helpers and extension", () => {
  const code = fs.readFileSync(
    path.join(rootDir, "src", "features", "group-auto-expand.js"),
    "utf8"
  );
  const clone = (v) => JSON.parse(JSON.stringify(v));

  const pureCtx = { CanvasExtension: class {} };
  vm.runInNewContext(code, pureCtx);

  const groupRect = { x: 100, y: 100, width: 400, height: 300 };

  // wasMember = true: stays member while any positive overlap exists, releases cleanly at 0 overlap
  assert.strictEqual(
    pureCtx.isNodeInsideGroupForAutoExpand({ x: 120, y: 380, width: 200, height: 200 }, groupRect, true),
    true,
    "Existing member poking past bottom edge should stay member"
  );
  assert.strictEqual(
    pureCtx.isNodeInsideGroupForAutoExpand({ x: 520, y: 120, width: 200, height: 100 }, groupRect, true),
    false,
    "Existing member dragged completely outside (0 overlap) should be released"
  );

  // wasMember = false: centerInside OR overlapRatio >= 0.25
  assert.strictEqual(
    pureCtx.isNodeInsideGroupForAutoExpand({ x: 150, y: 150, width: 100, height: 100 }, groupRect, false),
    true,
    "Card with center inside group should be included"
  );
  assert.strictEqual(
    pureCtx.isNodeInsideGroupForAutoExpand({ x: 150, y: 340, width: 200, height: 200 }, groupRect, false),
    true,
    "Card with center outside but 30% overlap (>=25%) should be included"
  );
  assert.strictEqual(
    pureCtx.isNodeInsideGroupForAutoExpand({ x: 150, y: 380, width: 200, height: 200 }, groupRect, false),
    false,
    "Non-member card with only 10% overlap (<25%) and center outside should NOT be absorbed"
  );

  // computeGroupAutoExpandBounds: expand only exceeded edges, never shrink (default allowShrink=false)
  const unchanged = pureCtx.computeGroupAutoExpandBounds(
    groupRect,
    [{ x: 140, y: 140, width: 200, height: 120 }],
    24
  );
  assert.deepStrictEqual(clone(unchanged), { x: 100, y: 100, width: 400, height: 300, changed: false });

  // allowShrink = true: shrinks all 4 edges tightly to child +/- pad
  const shrunk = pureCtx.computeGroupAutoExpandBounds(
    groupRect,
    [{ x: 180, y: 160, width: 140, height: 80 }],
    24,
    { allowShrink: true }
  );
  assert.deepStrictEqual(clone(shrunk), {
    x: 156,
    y: 136,
    width: 188,
    height: 128,
    changed: true,
  });

  // allowShrink = true when already tight -> changed: false (no jitter)
  const alreadyTight = pureCtx.computeGroupAutoExpandBounds(
    { x: 156, y: 136, width: 188, height: 128 },
    [{ x: 180, y: 160, width: 140, height: 80 }],
    24,
    { allowShrink: true }
  );
  assert.strictEqual(alreadyTight.changed, false, "Already tight bounds must report changed: false");

  // allowShrink = true with empty or invalid childRects -> NEVER shrinks an empty group
  assert.deepStrictEqual(
    clone(pureCtx.computeGroupAutoExpandBounds(groupRect, [], 24, { allowShrink: true })),
    { x: 100, y: 100, width: 400, height: 300, changed: false },
    "Empty group must never shrink"
  );
  assert.deepStrictEqual(
    clone(pureCtx.computeGroupAutoExpandBounds(groupRect, [null, { x: NaN, y: 0, width: 10, height: 10 }], 24, { allowShrink: true })),
    { x: 100, y: 100, width: 400, height: 300, changed: false },
    "Group with no valid child rects must never shrink"
  );

  const expandedBR = pureCtx.computeGroupAutoExpandBounds(
    groupRect,
    [{ x: 350, y: 320, width: 220, height: 160 }],
    24
  );
  assert.deepStrictEqual(clone(expandedBR), {
    x: 100,
    y: 100,
    width: 350 + 220 + 24 - 100,
    height: 320 + 160 + 24 - 100,
    changed: true,
  });

  const expandedTL = pureCtx.computeGroupAutoExpandBounds(
    groupRect,
    [{ x: 80, y: 90, width: 120, height: 80 }],
    24
  );
  assert.deepStrictEqual(clone(expandedTL), {
    x: 56,
    y: 66,
    width: 500 - 56,
    height: 400 - 66,
    changed: true,
  });

  // Integration test with mock canvas (nested groups, drag-out release, exclusions, debounce & command)
  const handlers = new Map();
  const emit = (ev, ...args) => {
    for (const fn of handlers.get(ev) || []) fn(...args);
  };
  let scheduledTimers = [];
  const flushTimers = () => {
    const queue = scheduledTimers;
    scheduledTimers = [];
    for (const item of queue) {
      if (!item.cancelled) item.fn();
    }
  };

  function makeNode(id, data) {
    let cur = { id, ...data };
    return {
      id,
      x: cur.x,
      y: cur.y,
      width: cur.width,
      height: cur.height,
      getData: () => cur,
      setData(next) {
        cur = { ...next };
        this.x = cur.x;
        this.y = cur.y;
        this.width = cur.width;
        this.height = cur.height;
      },
    };
  }

  let saveCount = 0;
  let registeredCmd = null;
  const nodes = new Map();
  const canvas = {
    nodes,
    selection: new Set(),
    isDragging: false,
    readonly: false,
    requestSave() { saveCount++; },
  };

  const outerGroup = makeNode("g-outer", { type: "group", x: 0, y: 0, width: 600, height: 500, label: "Outer" });
  const innerGroup = makeNode("g-inner", { type: "group", x: 40, y: 40, width: 320, height: 220, label: "Inner" });
  const innerCard = makeNode("c-1", { type: "text", x: 64, y: 64, width: 260, height: 150, text: "Hello" });
  const collapsedGroup = makeNode("g-col", { type: "group", x: 800, y: 0, width: 200, height: 120, collapsed: true });
  const collapsedChild = makeNode("c-col", { type: "text", x: 820, y: 20, width: 300, height: 260, text: "Hidden" });
  const timelineSlot = makeNode("g-slot", { type: "group", x: 1200, y: 0, width: 200, height: 120, ceTimeline: { role: "slot" } });
  const timelineAxis = makeNode("t-axis", { type: "text", x: 10, y: 10, width: 148, height: 900, text: "", ceTimeline: { role: "axis" } });
  const slotChild = makeNode("c-slot", { type: "text", x: 1210, y: 20, width: 320, height: 260, text: "SlotCard" });

  for (const n of [outerGroup, innerGroup, innerCard, collapsedGroup, collapsedChild, timelineSlot, timelineAxis, slotChild]) {
    nodes.set(n.id, n);
  }

  const settingsState = { groupAutoExpandEnabled: true, groupAutoShrinkEnabled: true, groupAutoExpandPadding: 24 };
  const plugin = {
    settings: { getSetting: (k) => settingsState[k] },
    app: {
      workspace: {
        on(ev, fn) {
          if (!handlers.has(ev)) handlers.set(ev, []);
          handlers.get(ev).push(fn);
          return { ev, fn };
        },
      },
    },
    addCommand(cmd) { registeredCmd = cmd; },
    registerEvent() {},
    register() {},
    getCanvases: () => [canvas],
    getCurrentCanvas: () => canvas,
  };

  const extCtx = {
    CanvasExtension: class {
      constructor(p) { this.plugin = p; }
    },
    setTimeout(fn) {
      const entry = { fn, cancelled: false };
      scheduledTimers.push(entry);
      return entry;
    },
    clearTimeout(entry) {
      if (entry) entry.cancelled = true;
    },
    t: (k) => k,
  };
  vm.runInNewContext(code, extCtx);
  const ext = new extCtx.GroupAutoExpandCanvasExtension(plugin);
  ext.init();

  // 1. data-loaded:after uses allowShrink=false -> oversized regular groups do NOT shrink or call requestSave (and timelineAxis/collapsed/slot ignored)
  emit("canvas-enhance:data-loaded:after", canvas);
  flushTimers();
  assert.strictEqual(saveCount, 0, "Should not call requestSave when no group needed expansion on load");
  assert.strictEqual(outerGroup.width, 600, "data-loaded:after must not shrink oversized outerGroup");
  assert.strictEqual(outerGroup.height, 500, "data-loaded:after must not shrink oversized outerGroup");
  assert.strictEqual(innerGroup.width, 320, "data-loaded:after must not shrink oversized innerGroup");
  assert.strictEqual(collapsedGroup.width, 200, "Collapsed group must be excluded");
  assert.strictEqual(timelineSlot.width, 200, "Timeline slot group must be excluded");

  // 2. Inner card grows past BOTH innerGroup and outerGroup bottom -> inner expands first, outer wraps inner in 1 pass
  innerCard.setData({ ...innerCard.getData(), height: 480 });
  emit("canvas-enhance:node-resized", canvas, innerCard);
  flushTimers();
  assert.strictEqual(innerGroup.x, 64 - 24, "Inner group should auto-fit left edge around card + padding");
  assert.strictEqual(innerGroup.width, 260 + 48, "Inner group should auto-fit width around card + padding");
  assert.strictEqual(innerGroup.height, 480 + 48, "Inner group should expand to wrap taller card + padding");
  assert.strictEqual(outerGroup.x, innerGroup.x - 24, "Outer group should auto-fit left edge around inner group + padding");
  assert.strictEqual(outerGroup.height, innerGroup.height + 48, "Outer group should expand to wrap expanded inner group + padding");
  assert.strictEqual(saveCount, 1, "Auto-fitting groups should call requestSave once");

  // 3. Nested auto-shrink on card resize (plus OR-merge with allowShrink:false timer)
  innerCard.setData({ ...innerCard.getData(), width: 180, height: 120 });
  ext.scheduleExpand(canvas, { allowShrink: false });
  emit("canvas-enhance:node-resized", canvas, innerCard);
  ext.scheduleExpand(canvas, { allowShrink: false }); // must not downgrade pending allowShrink:true
  flushTimers();
  assert.strictEqual(innerGroup.width, 180 + 48, "Inner group should shrink when inner card shrinks");
  assert.strictEqual(innerGroup.height, 120 + 48, "Inner group should shrink height when inner card shrinks");
  assert.strictEqual(outerGroup.width, innerGroup.width + 48, "Outer group should shrink around shrunken inner group in same pass");
  assert.strictEqual(outerGroup.height, innerGroup.height + 48, "Outer group should shrink height around shrunken inner group in same pass");

  // 4. Add a second card overlapping innerGroup (>=25% overlap), then remove it via node-removed -> group shrinks back around innerCard
  const extraCard = makeNode("c-extra", { type: "text", x: innerCard.x + 150, y: innerCard.y, width: 140, height: 120, text: "Extra" });
  nodes.set(extraCard.id, extraCard);
  emit("canvas-enhance:node-changed", canvas, extraCard);
  flushTimers();
  assert.strictEqual(innerGroup.width, (extraCard.x + extraCard.width + 24) - (innerCard.x - 24), "Inner group should expand for second card");

  nodes.delete(extraCard.id);
  emit("canvas-enhance:node-removed", canvas, extraCard);
  flushTimers();
  assert.strictEqual(innerGroup.width, 180 + 48, "Deleting a card should trigger auto-shrink around remaining card");

  // 5. Drag innerCard completely outside -> innerGroup becomes empty and MUST keep its size (never shrink empty or chase card)
  const innerWBeforeEmpty = innerGroup.width;
  const innerHBeforeEmpty = innerGroup.height;
  const outerWBeforeEmpty = outerGroup.width;
  canvas.selection = new Set([innerCard]);
  canvas.isDragging = true;
  emit("canvas-enhance:dragging-state-changed", canvas, true);
  innerCard.setData({ ...innerCard.getData(), x: 2000, y: 2000 });
  emit("canvas-enhance:node-moved", canvas, innerCard, false);
  canvas.isDragging = false;
  emit("canvas-enhance:dragging-state-changed", canvas, false);
  flushTimers();
  assert.strictEqual(innerGroup.width, innerWBeforeEmpty, "Empty inner group must NOT shrink or chase dragged-out card");
  assert.strictEqual(innerGroup.height, innerHBeforeEmpty, "Empty inner group must keep height");
  assert.strictEqual(outerGroup.width, outerWBeforeEmpty, "Outer group must NOT chase card dragged completely outside");

  // 6. Fresh card poking 50% across innerGroup right border -> gets wrapped on drop
  const newCard = makeNode("c-new", { type: "text", x: innerGroup.x + innerGroup.width - 100, y: innerGroup.y + 24, width: 200, height: 100, text: "New" });
  nodes.set(newCard.id, newCard);
  canvas.selection = new Set([newCard]);
  canvas.isDragging = true;
  emit("canvas-enhance:dragging-state-changed", canvas, true);
  emit("canvas-enhance:node-moved", canvas, newCard, false);
  canvas.isDragging = false;
  emit("canvas-enhance:dragging-state-changed", canvas, false);
  flushTimers();
  assert.strictEqual(innerGroup.x + innerGroup.width, newCard.x + newCard.width + 24, "Inner group should expand to wrap newly dropped overlapping card");

  // 7. Disabling groupAutoShrinkEnabled prevents shrinking when card shrinks
  const widthBeforeToggleOff = innerGroup.width;
  settingsState.groupAutoShrinkEnabled = false;
  newCard.setData({ ...newCard.getData(), width: 100 });
  emit("canvas-enhance:node-resized", canvas, newCard);
  flushTimers();
  assert.strictEqual(innerGroup.width, widthBeforeToggleOff, "Group must not shrink when groupAutoShrinkEnabled is false");

  // 8. Command group-auto-expand-all works even when auto-expand setting is disabled (forced), respects readonly
  assert.ok(registeredCmd && registeredCmd.id === "group-auto-expand-all", "Should register group-auto-expand-all command");
  settingsState.groupAutoExpandEnabled = false;
  settingsState.groupAutoShrinkEnabled = true;
  newCard.setData({ ...newCard.getData(), width: 360 });
  registeredCmd.checkCallback(false);
  assert.strictEqual(innerGroup.x + innerGroup.width, newCard.x + 360 + 24, "Manual command should force auto-fit even when setting is off");
  canvas.readonly = true;
  assert.strictEqual(registeredCmd.checkCallback(true), false, "Command should be disabled on readonly canvas");

  // 9. _ceApplyingHistory guard: undo/redo & history data-loaded never mutate groups or call requestSave
  canvas.readonly = false;
  settingsState.groupAutoExpandEnabled = true;
  settingsState.groupAutoShrinkEnabled = true;
  const savesBeforeHist = saveCount;
  const innerWBeforeHist = innerGroup.width;
  newCard.setData({ ...newCard.getData(), width: 80 });
  canvas._ceApplyingHistory = true;
  emit("canvas-enhance:data-loaded:after", canvas);
  emit("canvas-enhance:node-resized", canvas, newCard);
  emit("canvas-enhance:undo", canvas);
  emit("canvas-enhance:redo", canvas);
  canvas._ceApplyingHistory = false;
  flushTimers();
  assert.strictEqual(innerGroup.width, innerWBeforeHist, "History restore must not auto-expand or auto-shrink groups");
  assert.strictEqual(saveCount, savesBeforeHist, "History restore must not call requestSave");
});

console.log("\nAll checks passed.");
