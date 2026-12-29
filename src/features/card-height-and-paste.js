// src/utils/canvas-text-paste.ts
var import_obsidian34 = require("obsidian");

// src/utils/card-size-rules.ts
var sizing = /* @__PURE__ */ new WeakMap();
var gridSize = 20;
function configureCardSizeRules(canvas, settings3) {
  sizing.set(canvas, settings3);
}
function getCardSizeRules(canvas) {
  var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k;
  const settings3 = sizing.get(canvas);
  const fallback = Math.max(1, (_b = (_a = canvas.config) == null ? void 0 : _a.minContainerDimension) != null ? _b : 1);
  return {
    defaultWidth: (_f = (_e = settings3 == null ? void 0 : settings3.textCardDefaultWidth) != null ? _e : (_d = (_c = canvas.config) == null ? void 0 : _c.defaultTextNodeDimensions) == null ? void 0 : _d.width) != null ? _f : 600,
    minWidth: (_g = settings3 == null ? void 0 : settings3.textCardMinWidth) != null ? _g : fallback,
    minHeight: (_h = settings3 == null ? void 0 : settings3.textCardMinHeight) != null ? _h : fallback,
    bottomPadding: (_i = settings3 == null ? void 0 : settings3.textCardBottomPadding) != null ? _i : 0,
    tableMaxWidth: (_j = settings3 == null ? void 0 : settings3.textCardMaxTableWidth) != null ? _j : 1600,
    snap: (_k = settings3 == null ? void 0 : settings3.autoResizeNodeSnapToGrid) != null ? _k : false
  };
}
function annotationCardHeightFloor(node) {
  var _a, _b;
  const incoming = (_b = (_a = node == null ? void 0 : node.canvas) == null ? void 0 : _a.edgeTo) == null ? void 0 : _b.get(node);
  if (!incoming) return null;
  for (const edge of incoming) {
    const attrs = edge.getData().styleAttributes;
    if ((attrs == null ? void 0 : attrs.annotationAnchor) && Number.isFinite(attrs.anchorHeight) && attrs.anchorHeight > 0)
      return Math.max(20, Math.round(attrs.anchorHeight));
  }
  return null;
}
function constrainCardHeight(canvas, contentHeight, heightLimit = Infinity, floorHeight = null) {
  const { minHeight, bottomPadding, snap } = getCardSizeRules(canvas);
  if (floorHeight !== null && contentHeight <= floorHeight)
    return Math.min(floorHeight, heightLimit);
  const effectiveMin = floorHeight !== null ? Math.min(minHeight, floorHeight) : minHeight;
  const padded = Math.ceil(contentHeight + bottomPadding);
  const rounded = snap ? Math.ceil(padded / gridSize) * gridSize : padded;
  return Math.max(effectiveMin, Math.min(rounded, heightLimit));
}
function countTrailingBlankLines(text) {
  const lines = text.split(/\r?\n/);
  let index = lines.length - 1;
  while (index > 0 && !lines[index].trim()) index--;
  return lines.length - 1 - index;
}

// src/utils/node-content-measurement.ts
var MIN_CONTENT_HEIGHT = "min-content";
function measureEditorScroller(scroller, { fullDocument = true } = {}) {
  if (!scroller.isConnected || !scroller.clientWidth) return null;
  const sizer = scroller.querySelector(".cm-sizer");
  const contentContainer = scroller.querySelector(".cm-contentContainer");
  const content = (contentContainer || sizer || scroller).querySelector(".cm-content");
  const savedStyles = [];
  const setTempStyle = (el, prop, value, prio = "important") => {
    if (!el) return;
    savedStyles.push([el, prop, el.style.getPropertyValue(prop), el.style.getPropertyPriority(prop)]);
    el.style.setProperty(prop, value, prio);
  };
  try {
    setTempStyle(scroller, "height", "1px");
    setTempStyle(scroller, "overflow-y", "hidden");
    if (sizer) {
      setTempStyle(sizer, "flex", "0 0 auto");
      setTempStyle(sizer, "min-height", "0");
      setTempStyle(sizer, "height", "auto");
    }
    // Keep flex untouched on contentContainer and content: .cm-contentContainer is a row
    // flex container, so overriding flex to 0 0 auto collapses .cm-content horizontally.
    for (const el of [contentContainer, content]) {
      setTempStyle(el, "min-height", "0");
      setTempStyle(el, "height", "auto");
    }
    let measured = scroller.scrollHeight || 0;
    if (fullDocument && content && !content.querySelector(".cm-gap")) {
      const win = scroller.ownerDocument.defaultView;
      let lastEl = content.lastElementChild;
      while (lastEl && win) {
        const cs = win.getComputedStyle(lastEl);
        if (cs.display === "none" || cs.position === "absolute" || cs.position === "fixed") {
          lastEl = lastEl.previousElementSibling;
          continue;
        }
        break;
      }
      if (lastEl) {
        const scrollerRect = scroller.getBoundingClientRect();
        const contentRect = content.getBoundingClientRect();
        const lastRect = lastEl.getBoundingClientRect();
        const scale = scroller.clientWidth > 0 ? scrollerRect.width / scroller.clientWidth : 1;
        if (scale > 0 && Number.isFinite(scale) && lastRect.bottom >= contentRect.top) {
          const contentTopInScroller = Math.max(0, (contentRect.top - scrollerRect.top) / scale + (scroller.scrollTop || 0));
          let bottomPad = 0;
          if (win) {
            const scrollerCs = win.getComputedStyle(scroller);
            const afterCs = win.getComputedStyle(scroller, "::after");
            bottomPad = (parseFloat(scrollerCs.paddingBottom) || 0)
              + (afterCs && afterCs.content && afterCs.content !== "none" ? (parseFloat(afterCs.minHeight) || parseFloat(afterCs.height) || 0) : 0);
          }
          const intrinsicH = Math.ceil(contentTopInScroller + (lastRect.bottom - contentRect.top) / scale + bottomPad);
          if (intrinsicH > 0 && (measured === 0 || measured - intrinsicH > 24)) {
            measured = intrinsicH;
          }
        }
      }
    }
    return measured || null;
  } finally {
    for (let i = savedStyles.length - 1; i >= 0; i--) {
      const [el, prop, value, prio] = savedStyles[i];
      if (value) el.style.setProperty(prop, value, prio);
      else el.style.removeProperty(prop);
    }
  }
}
function cardEditor(node) {
  var _a, _b, _c;
  return (_c = persistentCardEditors.get(node)) != null ? _c : (_b = (_a = node.child) == null ? void 0 : _a.editMode) == null ? void 0 : _b.cm;
}
function cardHasVerticalOverflow(node, editor = cardEditor(node)) {
  var _a, _b;
  const scroller = (_b = editor == null ? void 0 : editor.scrollDOM) != null ? _b : (_a = node.contentEl) == null ? void 0 : _a.querySelector(".markdown-preview-view");
  return Boolean((scroller == null ? void 0 : scroller.clientHeight) && scroller.scrollHeight - scroller.clientHeight > 2);
}
function resizeCardHeight(node, height) {
  if (height === node.height) return;
  node.resize({ width: node.width, height });
  node.render();
}
function enforceCardMinimumHeight(node, save = true) {
  var _a;
  const minHeight = (_a = annotationCardHeightFloor(node)) != null ? _a : getCardSizeRules(node.canvas).minHeight;
  if (node.height >= minHeight) return;
  resizeCardHeight(node, minHeight);
  if (save) node.canvas.requestSave();
}
var calibratedEditorDocs = /* @__PURE__ */ new WeakMap();
function calibrateCardEditorHeightMap(node) {
  var _a, _b, _c, _d;
  const editor = (_a = cardEditor(node)) != null ? _a : (_c = (_b = node == null ? void 0 : node.child) == null ? void 0 : _b.editMode) == null ? void 0 : _c.cm;
  if (!editor || !((_d = editor.dom) == null ? void 0 : _d.isConnected) || !editor.scrollDOM.clientWidth) return false;
  if (editor.viewport.from <= 0 && editor.viewport.to >= editor.state.doc.length) return false;
  if (calibratedEditorDocs.get(editor) === editor.state.doc) return false;
  const layout = editor.viewState;
  if (!layout || layout.printing !== false || typeof editor.measure !== "function") return false;
  calibratedEditorDocs.set(editor, editor.state.doc);
  try {
    layout.printing = true;
    editor.measure(false);
  } finally {
    layout.printing = false;
    editor.requestMeasure();
  }
  return true;
}
function fitCardEditorHeight(node, editor, heightLimit = Infinity, save = true, direction2 = "both") {
  var _a, _b;
  const scroller = editor.scrollDOM;
  if (!((_a = node.contentEl) == null ? void 0 : _a.clientHeight) || !scroller.isConnected || !scroller.clientWidth) return false;
  const initialHeight = node.height;
  const floor = annotationCardHeightFloor(node);
  const layout = editor.viewState;
  const measureFullDocument = layout && layout.printing === false && typeof editor.measure === "function" && (editor.viewport.from > 0 || editor.viewport.to < editor.state.doc.length);
  let measured = false;
  try {
    if (measureFullDocument) layout.printing = true;
    (_b = editor.measure) == null ? void 0 : _b.call(editor, false);
    for (let pass = 0; pass < 4; pass++) {
      const fullDocument = measureFullDocument || !(editor.viewport.from > 0 || editor.viewport.to < editor.state.doc.length);
      const innerHeight = measureEditorScroller(scroller, { fullDocument });
      if (innerHeight === null) break;
      measured = true;
      const outerPadding = Math.max(0, node.height - scroller.clientHeight);
      if (floor !== null && direction2 === "grow" && innerHeight + outerPadding <= node.height) break;
      const height = constrainCardHeight(node.canvas, innerHeight + outerPadding, heightLimit, floor);
      if (height === node.height || direction2 === "grow" && height < node.height || direction2 === "shrink" && height > node.height) break;
      resizeCardHeight(node, height);
    }
  } finally {
    if (measureFullDocument) {
      layout.printing = false;
      editor.requestMeasure();
    }
  }
  if (save && node.height !== initialHeight) node.canvas.requestSave();
  return measured;
}
function measureNodeContentHeight(node) {
  var _a, _b, _c, _d, _e;
  const cmDom = (_e = (_a = persistentCardEditors.get(node)) == null ? void 0 : _a.dom) != null ? _e : (_d = (_c = (_b = node.child) == null ? void 0 : _b.editMode) == null ? void 0 : _c.cm) == null ? void 0 : _d.dom;
  if (cmDom) {
    const cmScroller = cmDom.querySelector(".cm-scroller");
    return cmScroller ? measureEditorScroller(cmScroller) : null;
  }
  const renderedMarkdownContainer = node.nodeEl.querySelector(".markdown-preview-view.markdown-rendered");
  if (!(renderedMarkdownContainer instanceof HTMLElement)) return null;
  renderedMarkdownContainer.style.height = MIN_CONTENT_HEIGHT;
  const height = renderedMarkdownContainer.clientHeight;
  renderedMarkdownContainer.style.removeProperty("height");
  return height;
}

// src/utils/canvas-text-paste.ts
var pastedTextCardsBeingFitted = /* @__PURE__ */ new WeakSet();
function joinOneNoteLines(html) {
  var _a;
  if (!/<p\b[^>]*\bmargin\s*:\s*0in\b/i.test(html)) return html;
  const { body } = new DOMParser().parseFromString(html, "text/html");
  const isLine = (node) => {
    var _a2;
    if ((node == null ? void 0 : node.nodeName) !== "P") return false;
    const paragraph = node;
    return /^(?:0in|0px)$/.test(paragraph.style.marginTop) && /^(?:0in|0px)$/.test(paragraph.style.marginBottom) && Boolean(((_a2 = paragraph.textContent) == null ? void 0 : _a2.trim()) || paragraph.querySelector("img, input, svg, math"));
  };
  let joined = false;
  for (const paragraph of Array.from(body.querySelectorAll("p[style]"))) {
    if (!isLine(paragraph)) continue;
    let previous = paragraph.previousSibling;
    while ((previous == null ? void 0 : previous.nodeType) === 3 && !((_a = previous.textContent) == null ? void 0 : _a.trim())) previous = previous.previousSibling;
    if (!isLine(previous)) continue;
    previous.append(body.ownerDocument.createElement("br"), ...Array.from(paragraph.childNodes));
    paragraph.remove();
    joined = true;
  }
  return joined ? body.innerHTML : html;
}
function measureTextCardWidth(canvas, text, node) {
  var _a, _b, _c, _d, _e, _f;
  const rules = getCardSizeRules(canvas);
  const container = canvas.wrapperEl;
  const doc = container.ownerDocument;
  const probe = doc.createElement("div");
  probe.className = "ce-pasted-text-measure markdown-preview-view markdown-rendered";
  const isDiagram = Boolean(((_e = node == null ? void 0 : node.getData()) == null ? void 0 : _e.diagramLayout) === true || ((_f = node == null ? void 0 : node.nodeEl) == null ? void 0 : _f.classList.contains("ce-card-diagram-layout")));
  if (isDiagram) {
    const sampleEl = node == null ? void 0 : node.contentEl.querySelector('.cm-line span[style*="font-family"], .markdown-preview-section p span[style*="font-family"], .cm-line, .markdown-preview-section p, pre');
    const sampleStyle = sampleEl ? (_b = doc.defaultView) == null ? void 0 : _b.getComputedStyle(sampleEl) : void 0;
    probe.style.fontFamily = (sampleStyle == null ? void 0 : sampleStyle.fontFamily) || "var(--ce-diagram-font, 'Sarasa Mono SC', 'Maple Mono CN', 'CE-Diagram-Mono', monospace)";
    probe.style.fontSize = (sampleStyle == null ? void 0 : sampleStyle.fontSize) || "14px";
    probe.style.whiteSpace = "pre";
    probe.style.tabSize = "4";
    probe.style.width = "max-content";
    probe.style.maxWidth = "none";
  } else {
    probe.style.fontFamily = "var(--ce-default-card-font, var(--font-text))";
    const wrapperEl = canvas == null ? void 0 : canvas.wrapperEl;
    const isOneNote = Boolean((node == null ? void 0 : node.nodeEl.classList.contains("ce-card-onenote")) || (!node && (wrapperEl == null ? void 0 : wrapperEl.classList.contains("ce-onenote-active"))));
    const isTight = Boolean((node == null ? void 0 : node.nodeEl.classList.contains("ce-card-tight")) || (!node && (wrapperEl == null ? void 0 : wrapperEl.classList.contains("ce-tight-active"))));
    const isCompact = !isTight && Boolean((node == null ? void 0 : node.nodeEl.classList.contains("ce-card-compact")) || (!node && (wrapperEl == null ? void 0 : wrapperEl.classList.contains("ce-compact-active"))));
    if (isOneNote) {
      probe.style.fontSize = "11pt";
    }
    if (isTight) {
      probe.style.lineHeight = "1.28";
    } else if (isCompact) {
      probe.style.lineHeight = "1.35";
    }
  }
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const tables = isDiagram ? [] : findCardMarkdownTables(text);
  const tableLines = /* @__PURE__ */ new Set();
  for (const table of tables)
    for (let line = table.start; line <= table.end; line++) tableLines.add(line);
  const displayText = isDiagram ? (value) => value.replace(/<(?:\/?[a-z][^>]*?)>/gi, "") : (value) => value.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/<(?:\/?[a-z][^>]*?)>/gi, "").replace(/\*\*|__|~~|`/g, "");
  probe.textContent = lines.filter((_line, index) => !tableLines.has(index)).map(displayText).join("\n");
  container.appendChild(probe);
  try {
    const maxWidth = isDiagram ? Math.max(rules.tableMaxWidth, rules.defaultWidth) : rules.defaultWidth;
    const textWidth = Math.min(maxWidth, probe.offsetWidth + (isDiagram ? 12 : 2));
    let tableWidth = 0;
    const widths = (_a = node == null ? void 0 : node.getData()) == null ? void 0 : _a.ceTableWidths;
    const style = (_b = doc.defaultView) == null ? void 0 : _b.getComputedStyle(probe);
    const padding = probe.offsetWidth - probe.clientWidth + (parseFloat((_c = style == null ? void 0 : style.paddingLeft) != null ? _c : "") || 0) + (parseFloat((_d = style == null ? void 0 : style.paddingRight) != null ? _d : "") || 0) + 2;
    probe.textContent = "";
    for (const location of tables) {
      const stored = widths == null ? void 0 : widths[location.key];
      if ((stored == null ? void 0 : stored.length) === location.columns && stored.every((width) => Number.isFinite(width) && width > 0)) {
        tableWidth = Math.max(tableWidth, stored.reduce((sum, width) => sum + width, 0) + padding);
        continue;
      }
      const table = doc.createElement("table");
      table.style.cssText = "width:max-content;max-width:none;table-layout:auto;white-space:nowrap;margin:0";
      for (let index = location.start; index <= location.end; index++) {
        if (index === location.start + 1) continue;
        const row = table.insertRow();
        for (const cell of markdownCells(lines[index])) {
          const element = doc.createElement(index === location.start ? "th" : "td");
          element.style.whiteSpace = "nowrap";
          element.textContent = displayText(cell);
          row.append(element);
        }
      }
      probe.replaceChildren(table);
      tableWidth = Math.max(tableWidth, table.offsetWidth + padding);
    }
    return Math.ceil(Math.max(rules.minWidth, textWidth, Math.min(tableWidth, Math.max(rules.tableMaxWidth, rules.defaultWidth))));
  } finally {
    probe.remove();
  }
}
function readCanvasClipboardText(vault, clipboard, source) {
  var _a;
  const html = clipboard.getData("text/html");
  if (isNativeCanvasClipboardText(clipboard)) return source;
  const markdown2 = clipboard.getData("text/markdown");
  if (markdown2) return markdown2;
  const config = vault;
  if (!html || ((_a = config.getConfig) == null ? void 0 : _a.call(config, "autoConvertHtml")) === false) return source;
  return (0, import_obsidian34.htmlToMarkdown)(joinOneNoteLines(html)) || source;
}
function isNativeCanvasClipboardText(clipboard) {
  return clipboard.getData("text/html").includes("<!-- obsidian -->") && Boolean(clipboard.getData("text/plain"));
}
function convertCanvasClipboardText(vault, clipboard, source) {
  const text = readCanvasClipboardText(vault, clipboard, source);
  const formatted = isNativeCanvasClipboardText(clipboard) ? text : normalizePastedTables(text).text;
  return String(formatted || "").replace(/^(?:[ \t]*\r?\n)+/, "").replace(/(?:\r?\n[ \t]*)+$/, "");
}
function prepareCanvasTextPaste(plugin, canvas, text) {
  text = String(text || "").replace(/^(?:[ \t]*\r?\n)+/, "").replace(/(?:\r?\n[ \t]*)+$/, "");
  const settings3 = plugin.settings;
  const heightLimit = settings3.getSetting("pastedTextLimitHeight") ? settings3.getSetting("pastedTextMaxHeight") : Infinity;
  return {
    text,
    size: { width: measureTextCardWidth(canvas, text), height: getCardSizeRules(canvas).minHeight },
    heightLimit
  };
}
function waitForCardLayout(node, renderer, win, isCurrent, previewRendered = false, refresh = false) {
  return new Promise((resolve) => {
    let frame = 0;
    let readyFrames = 0;
    const finish = (ready) => {
      win.clearTimeout(timer);
      win.cancelAnimationFrame(frame);
      resolve(ready);
    };
    const check = () => {
      if (!isCurrent()) return finish(false);
      const editor = persistentCardEditors.get(node);
      const ready = editor ? editor.dom.isConnected && editor.scrollDOM.clientWidth > 0 && !editor.contentDOM.querySelector(".cm-table-widget.is-loading") : previewRendered && renderer.previewEl.clientWidth > 0;
      readyFrames = ready ? readyFrames + 1 : 0;
      if (readyFrames >= 2) return finish(true);
      frame = win.requestAnimationFrame(check);
    };
    const timer = win.setTimeout(() => finish(false), 5e3);
    if (!previewRendered) renderer.onRendered(() => {
      previewRendered = true;
    });
    if (refresh && !persistentCardEditors.has(node)) renderer.rerender(false);
    frame = win.requestAnimationFrame(check);
  });
}
function measurePreviewHeight(node, renderer, text) {
  var _a, _b, _c, _d, _e;
  const preview = renderer.previewEl;
  const actual = preview.clientHeight;
  if (!actual || !preview.clientWidth) return;
  const expand = typeof renderer.renderExtraMinPx === "number" && renderer.updateVirtualDisplay;
  const buffer = renderer.renderExtraMinPx;
  const heightStyle = preview.style.height;
  try {
    if (expand) {
      renderer.renderExtraMinPx = Infinity;
      (_a = renderer.updateVirtualDisplay) == null ? void 0 : _a.call(renderer);
    }
    const doc = preview.ownerDocument;
    const style = (_b = doc.defaultView) == null ? void 0 : _b.getComputedStyle(preview);
    const lineHeight = parseFloat((_c = style == null ? void 0 : style.lineHeight) != null ? _c : "") || (parseFloat((_d = style == null ? void 0 : style.fontSize) != null ? _d : "") || 16) * 1.5;
    preview.style.height = "1px";
    return Math.max(0, node.height + preview.scrollHeight - actual + 1) + countTrailingBlankLines(text) * lineHeight;
  } finally {
    preview.style.height = heightStyle;
    if (expand) {
      renderer.renderExtraMinPx = buffer;
      (_e = renderer.updateVirtualDisplay) == null ? void 0 : _e.call(renderer);
    }
  }
}
function measureCardHeightForDrag(node) {
  var _a, _b;
  const child = node.child;
  const data = node.getData();
  const editor = cardEditor(node);
  if (editor == null ? void 0 : editor.scrollDOM.clientHeight) {
    const scroller = editor.scrollDOM;
    const outer = Math.max(0, node.height - scroller.clientHeight);
    const fullDocument = !(editor.viewport.from > 0 || editor.viewport.to < editor.state.doc.length);
    const measured = measureEditorScroller(scroller, { fullDocument });
    if (measured !== null) return constrainCardHeight(node.canvas, measured + outer);
  }
  const renderer = (_a = child == null ? void 0 : child.previewMode) == null ? void 0 : _a.renderer;
  const measured = renderer && measurePreviewHeight(node, renderer, (_b = data.text) != null ? _b : "");
  return measured === void 0 ? void 0 : constrainCardHeight(node.canvas, measured);
}
async function fitTextCardHeight(node, { save = true, preserveScrolling = false, limit = Infinity, allowEditing = false } = {}) {
  var _a, _b, _c;
  const canvas = node.canvas;
  const initial = node.getData();
  if (initial.type !== "text" || canvas.readonly || !((_a = node.nodeEl) == null ? void 0 : _a.isConnected) || pastedTextCardsBeingFitted.has(node)) return;
  if (allowEditing && node.isEditing) {
    const liveEditor = cardEditor(node);
    if (liveEditor && fitCardEditorHeight(node, liveEditor, limit, save)) return;
  }
  if ((allowEditing || !node.isEditing) && (!preserveScrolling || !cardHasVerticalOverflow(node))) {
    const persistentEditor = persistentCardEditors.get(node);
    if (persistentEditor && persistentEditor.dom.isConnected && persistentEditor.scrollDOM.clientWidth > 0 && !persistentEditor.contentDOM.querySelector(".cm-table-widget.is-loading")) {
      if (fitCardEditorHeight(node, persistentEditor, limit, save)) return;
    }
  }
  const child = node.child;
  const renderer = (_b = child == null ? void 0 : child.previewMode) == null ? void 0 : _b.renderer;
  const win = node.nodeEl.ownerDocument.defaultView;
  if (preserveScrolling && cardHasVerticalOverflow(node)) {
    enforceCardMinimumHeight(node, save);
    return;
  }
  if (!renderer || !win) {
    enforceCardMinimumHeight(node, save);
    return;
  }
  const stillCurrent = () => {
    const data = node.getData();
    return !canvas.readonly && (allowEditing || !node.isEditing) && node.nodeEl.isConnected && canvas.nodes.get(node.id) === node && node.child === child && data.text === initial.text && node.width === initial.width && node.height === initial.height;
  };
  pastedTextCardsBeingFitted.add(node);
  try {
    if ((_c = initial.text) == null ? void 0 : _c.length) {
      if (!await waitForCardLayout(node, renderer, win, stillCurrent, false, true) || !stillCurrent()) return;
      const editor = persistentCardEditors.get(node) || (allowEditing ? cardEditor(node) : void 0);
      if (editor && fitCardEditorHeight(node, editor, limit, save)) return;
      const floor = annotationCardHeightFloor(node);
      for (let pass = 0; pass < 4; pass++) {
        const measured = measurePreviewHeight(node, renderer, initial.text);
        if (measured === void 0) break;
        const height = constrainCardHeight(canvas, measured, limit, floor);
        if (height === node.height) break;
        resizeCardHeight(node, height);
      }
    } else if (stillCurrent()) {
      var _d;
      resizeCardHeight(node, (_d = annotationCardHeightFloor(node)) != null ? _d : getCardSizeRules(canvas).minHeight);
    }
    if (save && node.height !== initial.height) canvas.requestSave();
  } finally {
    pastedTextCardsBeingFitted.delete(node);
  }
}
async function fitPastedTextCard(canvas, node, paste) {
  const child = node.child;
  if (!child || node.getData().text !== paste.text || canvas.readonly) return;
  if (child.editMode) {
    child.showPreview(true);
    node.setIsEditing(false);
  }
  await fitTextCardHeight(node, { preserveScrolling: false, limit: paste.heightLimit });
}

// vendor/min-director-canvas/src/legacy-inline-format.ts
var markdown = parser.configure(Strikethrough);
var emphasisStyles = {
  StrongEmphasis: "font-weight:bold",
  Emphasis: "font-style:italic",
  Strikethrough: "text-decoration:line-through"
};
function normalizeLegacyInlineFormat(text) {
  if (!text.includes("data-min-director") || !/[*_~]/.test(text)) return text;
  const edits = [];
  let lineStart = -1, lineEnd2 = -1;
  let inline;
  markdown.parse(text).iterate({
    enter(node) {
      const style = emphasisStyles[node.name];
      if (!style) return;
      if (!inline || node.from > lineEnd2) {
        lineStart = text.lastIndexOf("\n", node.from - 1) + 1;
        const newline = text.indexOf("\n", node.from);
        lineEnd2 = newline < 0 ? text.length : newline;
        inline = splitStyledLine(text.slice(lineStart, lineEnd2).replace(/\r$/, ""));
      }
      if (node.to > lineEnd2 || !inline.pieces.some((piece) => !piece.markup && piece.from <= node.from - lineStart && piece.to >= node.to - lineStart && ((inline == null ? void 0 : inline.layout) || Object.keys(piece.styles).length))) return;
      const { firstChild, lastChild } = node.node;
      if (!firstChild || !lastChild || firstChild === lastChild || firstChild.from !== node.from || lastChild.to !== node.to) return;
      edits.push(
        { from: firstChild.from, to: firstChild.to, insert: '<span data-min-director="1" style="' + style + '">' },
        { from: lastChild.from, to: lastChild.to, insert: "</span>" }
      );
    }
  });
  if (!edits.length) return text;
  edits.sort((a, b) => a.from - b.from);
  let cursor = 0;
  const result = [];
  for (const { from, to, insert } of edits) {
    result.push(text.slice(cursor, from), insert);
    cursor = to;
  }
  result.push(text.slice(cursor));
  return result.join("");
}