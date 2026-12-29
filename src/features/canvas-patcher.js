// src/patchers/canvas-patcher.ts
var lastPlainPasteTimestamp = 0;
var lastCanvasPointerPos = /* @__PURE__ */ new WeakMap();
var lastClientPointerPos = null;
var pendingPasteAnchors = /* @__PURE__ */ new WeakMap();
var PASTE_HANDLE_RIGHT_INSET = 22;
var PASTE_HANDLE_TOP_OFFSET = 7.5;
function getCanvasPointerPos(canvas) {
  if (!canvas) return void 0;
  let ptr = lastCanvasPointerPos.get(canvas);
  if ((!ptr || !Number.isFinite(ptr.x) || !Number.isFinite(ptr.y)) && lastClientPointerPos && typeof canvas.posFromEvt === "function") {
    try {
      const computed = canvas.posFromEvt(lastClientPointerPos);
      if (computed && Number.isFinite(computed.x) && Number.isFinite(computed.y)) {
        ptr = computed;
        lastCanvasPointerPos.set(canvas, ptr);
      }
    } catch (err) {
    }
  }
  return ptr && Number.isFinite(ptr.x) && Number.isFinite(ptr.y) ? ptr : void 0;
}
function computeTopRightAnchor(ptr, width, snapToGrid) {
  const safeW = Number.isFinite(width) && width > 0 ? width : 400;
  const rawX = ptr.x - (safeW - PASTE_HANDLE_RIGHT_INSET);
  const rawY = ptr.y + PASTE_HANDLE_TOP_OFFSET;
  return {
    x: snapToGrid ? CanvasHelper.alignToGrid(rawX) : rawX,
    y: snapToGrid ? CanvasHelper.alignToGrid(rawY) : rawY
  };
}
function finalizePasteAnchor(canvas, pending, plugin) {
  if (!canvas || !pending || pending.aligned) return false;
  if (!plugin.settings.getSetting("anchorPastedCardTopLeft")) {
    pending.aligned = true;
    return true;
  }
  const newNodes = [];
  const seen = /* @__PURE__ */ new Set();
  for (const node of pending.createdNodes) {
    if (node && canvas.nodes.get(node.id) === node && !seen.has(node.id)) {
      seen.add(node.id);
      newNodes.push(node);
    }
  }
  for (const node of canvas.nodes.values()) {
    if (node && !pending.beforeIds.has(node.id) && !seen.has(node.id)) {
      seen.add(node.id);
      newNodes.push(node);
    }
  }
  const eligible = newNodes.filter((n) => {
    const d = typeof n.getData === "function" ? n.getData() : null;
    return d && !isTimelineManagedData(d);
  });
  if (!eligible.length) return false;
  const ptr = pending.ptr;
  if (!ptr || !Number.isFinite(ptr.x) || !Number.isFinite(ptr.y)) {
    pending.aligned = true;
    return true;
  }
  const snapToGrid = plugin.settings.getSetting("alignNewNodesToGrid");
  if (eligible.length === 1) {
    const node = eligible[0];
    const d = node.getData();
    const target = computeTopRightAnchor(ptr, d.width, snapToGrid);
    if (Math.abs(d.x - target.x) > 0.5 || Math.abs(d.y - target.y) > 0.5) {
      node.setData({ ...d, x: target.x, y: target.y });
      if (typeof node.render === "function") node.render();
    }
  } else {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    for (const node of eligible) {
      const d = node.getData();
      minX = Math.min(minX, d.x);
      minY = Math.min(minY, d.y);
      maxX = Math.max(maxX, d.x + (Number.isFinite(d.width) ? d.width : 0));
    }
    const target = computeTopRightAnchor(ptr, maxX - minX, snapToGrid);
    const dx = target.x - minX;
    const dy = target.y - minY;
    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
      for (const node of eligible) {
        const d = node.getData();
        node.setData({ ...d, x: d.x + dx, y: d.y + dy });
        if (typeof node.render === "function") node.render();
      }
    }
  }
  if (typeof canvas.requestSave === "function") canvas.requestSave();
  pending.aligned = true;
  if (pendingPasteAnchors.get(canvas) === pending) pendingPasteAnchors.delete(canvas);
  return true;
}
if (typeof document !== "undefined") {
  document.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === "v") {
      lastPlainPasteTimestamp = Date.now();
    }
  }, true);
}
function isPlainPasteShortcutActive() {
  return Date.now() - lastPlainPasteTimestamp < 400;
}
function extractPlainTextFromCanvasNodes(nodes) {
  return nodes.filter((n) => n && n.type === "text" && typeof n.text === "string" && n.text.length > 0).map((n) => n.text).join("\n\n");
}
function isEdgeFreeAnchor(edge, plugin) {
  var _a;
  const attrs = (_a = edge.getData()) == null ? void 0 : _a.styleAttributes;
  if ((attrs == null ? void 0 : attrs.annotationAnchor) && plugin.settings.getSetting("mindmapParagraphAnnotationEnabled")) return true;
  if ((attrs == null ? void 0 : attrs.freeEdge) !== void 0) return Boolean(attrs.freeEdge);
  return plugin.settings.getSetting("mindmapDefaultEdgeAnchorStyle") === "free";
}
function resolveAnnotationBarBounds(nodeHeight, attrs) {
  const safeH = Math.max(20, Number.isFinite(nodeHeight) ? nodeHeight : 60);
  const rawHeight = Math.max(16, Number.isFinite(attrs.anchorHeight) ? attrs.anchorHeight : 22);
  const rawTop = Number.isFinite(attrs.anchorTop) ? attrs.anchorTop : (Number.isFinite(attrs.anchorOffsetY) ? attrs.anchorOffsetY - Math.min(rawHeight, 20) : 0);
  const top = Math.max(0, Math.min(safeH - 16, rawTop));
  const height = Math.max(16, Math.min(safeH - top, rawHeight));
  const bottom = Math.min(safeH, top + height);
  const inset = Math.min(5, Math.max(2, height * 0.22));
  const safeTop = Math.min((top + bottom) / 2, top + inset);
  const safeBottom = Math.max((top + bottom) / 2, bottom - inset);
  return { top, height, bottom, safeTop, safeBottom };
}
function computeEdgeDynamicAnchorY(edge, plugin) {
  var _a;
  const fromBBox = edge.from.node.getBBox();
  const toBBox = edge.to.node.getBBox();
  const targetY = (toBBox.minY + toBBox.maxY) / 2;
  const attrs = (_a = edge.getData()) == null ? void 0 : _a.styleAttributes;
  if ((attrs == null ? void 0 : attrs.annotationAnchor) && plugin.settings.getSetting("mindmapParagraphAnnotationEnabled")) {
    const { safeTop, safeBottom } = resolveAnnotationBarBounds(fromBBox.maxY - fromBBox.minY, attrs);
    return Math.max(fromBBox.minY + safeTop, Math.min(fromBBox.minY + safeBottom, targetY));
  }
  if (isEdgeFreeAnchor(edge, plugin)) {
    return Math.max(fromBBox.minY, Math.min(fromBBox.maxY, targetY));
  }
  return null;
}
function computeEdgeEndTangent(edge, pathEl) {
  const d = pathEl.getAttribute("d") || "";
  if (d) {
    const trimmed = d.trim();
    const lastSegIdx = Math.max(trimmed.lastIndexOf("L"), trimmed.lastIndexOf("l"), trimmed.lastIndexOf("C"), trimmed.lastIndexOf("c"));
    if (lastSegIdx !== -1) {
      const cmd = trimmed[lastSegIdx];
      const nums = trimmed.slice(lastSegIdx + 1).trim().split(/[\s,]+/).map(Number).filter((n) => Number.isFinite(n));
      if ((cmd === "L" || cmd === "l") && nums.length >= 2) {
        const prefixNums = trimmed.slice(0, lastSegIdx).trim().split(/[\s,MLCQmlcq]+/).map(Number).filter((n) => Number.isFinite(n));
        if (prefixNums.length >= 2) {
          const x1 = prefixNums[prefixNums.length - 2];
          const y1 = prefixNums[prefixNums.length - 1];
          const x2 = cmd === "l" ? x1 + nums[nums.length - 2] : nums[nums.length - 2];
          const y2 = cmd === "l" ? y1 + nums[nums.length - 1] : nums[nums.length - 1];
          const dx = x2 - x1;
          const dy = y2 - y1;
          if (Math.hypot(dx, dy) >= 0.1) return { dx, dy };
        }
      } else if (cmd === "C" && nums.length >= 6) {
        const cx2 = nums[nums.length - 4];
        const cy2 = nums[nums.length - 3];
        const x2 = nums[nums.length - 2];
        const y2 = nums[nums.length - 1];
        let dx = x2 - cx2;
        let dy = y2 - cy2;
        if (Math.hypot(dx, dy) < 0.1 && edge.bezier && edge.bezier.from) {
          dx = x2 - edge.bezier.from.x;
          dy = y2 - edge.bezier.from.y;
        }
        if (Math.hypot(dx, dy) >= 0.1) return { dx, dy };
      }
    }
  }
  if (typeof pathEl.getTotalLength === "function") {
    const len = pathEl.getTotalLength();
    if (len > 2) {
      const p2 = pathEl.getPointAtLength(len);
      const p1 = pathEl.getPointAtLength(Math.max(0, len - 8));
      return { dx: p2.x - p1.x, dy: p2.y - p1.y };
    }
  }
  return null;
}
function applyEdgeArrowDirection(edge, plugin) {
  var _a, _b, _c, _d, _e, _f, _g;
  const edgeData = edge.getData();
  const arrowStyle = (_a = edgeData == null ? void 0 : edgeData.styleAttributes) == null ? void 0 : _a.arrow;
  if (!arrowStyle || arrowStyle === "narrow-triangle") {
    const narrowPts = "0,0 4,14 -4,14";
    if ((_b = edge.fromLineEnd) == null ? void 0 : _b.el) (_c = edge.fromLineEnd.el.querySelector("polygon")) == null ? void 0 : _c.setAttribute("points", narrowPts);
    if ((_d = edge.toLineEnd) == null ? void 0 : _d.el) (_e = edge.toLineEnd.el.querySelector("polygon")) == null ? void 0 : _e.setAttribute("points", narrowPts);
  }
  if (!plugin.settings.getSetting("mindmapArrowFollowLineDirection")) return;
  const pathEl = (_f = edge.path) == null ? void 0 : _f.display;
  const endEl = (edge.toLineEnd && edge.toLineEnd.el) || edge.lineEndGroupEl;
  if (!pathEl || !endEl) return;
  try {
    const tangent = computeEdgeEndTangent(edge, pathEl);
    if (!tangent) return;
    const { dx, dy } = tangent;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.1) return;
    const ux = dx / dist;
    const uy = dy / dist;
    if (edge.to && edge.to.node && edge.to.side) {
      const toEdgePt = BBoxHelper.getCenterOfBBoxSide(edge.to.node.getBBox(), edge.to.side);
      const isOutline = arrowStyle === "triangle-outline" || arrowStyle === "diamond-outline" || arrowStyle === "circle-outline" || arrowStyle === "thin-triangle";
      const pullback = (edgeData == null ? void 0 : edgeData.toEnd) === "none" ? 0 : isOutline ? 11 : 4;
      const endX = toEdgePt.x - ux * pullback;
      const endY = toEdgePt.y - uy * pullback;
      const d = pathEl.getAttribute("d") || "";
      const nextD = d.replace(/[-.\d]+[\s,]+[-.\d]+\s*$/, `${endX} ${endY}`);
      if (nextD !== d) {
        pathEl.setAttr("d", nextD);
        if ((_g = edge.path) == null ? void 0 : _g.interaction) edge.path.interaction.setAttr("d", nextD);
      }
    }
    const angle = Math.atan2(ux, -uy) * 180 / Math.PI;
    const styleTf = endEl.style ? endEl.style.transform : "";
    if (styleTf) {
      endEl.style.transform = /rotate\([^)]*\)/.test(styleTf) ? styleTf.replace(/rotate\([^)]*\)/, `rotate(${angle.toFixed(2)}deg)`) : `${styleTf} rotate(${angle.toFixed(2)}deg)`;
    }
    const tf = endEl.getAttribute("transform") || "";
    if (tf) {
      endEl.setAttribute("transform", /rotate\([^)]*\)/.test(tf) ? tf.replace(/rotate\([^)]*\)/, `rotate(${angle.toFixed(2)})`) : `${tf} rotate(${angle.toFixed(2)})`);
    }
  } catch (e) {
  }
}
function applyDynamicHorizontalEdgePath(edge, plugin) {
  var _a, _b, _c;
  const edgeData = edge.getData();
  const attrs = edgeData == null ? void 0 : edgeData.styleAttributes;
  const isAnnotationEdge = Boolean((attrs == null ? void 0 : attrs.annotationAnchor) && plugin.settings.getSetting("mindmapParagraphAnnotationEnabled"));
  (_b = edge.lineGroupEl) == null ? void 0 : _b.classList.toggle("ce-annotation-edge", isAnnotationEdge);
  (_c = edge.lineEndGroupEl) == null ? void 0 : _c.classList.toggle("ce-annotation-edge", isAnnotationEdge);
  if (edge.fromLineEnd && edge.fromLineEnd.el) edge.fromLineEnd.el.classList.toggle("ce-annotation-edge", isAnnotationEdge);
  if (edge.toLineEnd && edge.toLineEnd.el) edge.toLineEnd.el.classList.toggle("ce-annotation-edge", isAnnotationEdge);
  if (!edge.bezier || !edge.from || !edge.to || !edge.from.node || !edge.to.node) return;
  const fromSide = edge.from.side;
  const toSide = edge.to.side;
  if (!((fromSide === "right" || fromSide === "left") && (toSide === "left" || toSide === "right"))) return;
  const anchorY = computeEdgeDynamicAnchorY(edge, plugin);
  if (anchorY === null) return;
  edge.bezier.from.y = anchorY;
  if (edge.bezier.fromCp) edge.bezier.fromCp.y = anchorY;
  if ((edgeData == null ? void 0 : edgeData.fromEnd) !== "arrow") {
    const fromBBox = edge.from.node.getBBox();
    if (fromSide === "right") edge.bezier.from.x = Math.min(edge.bezier.from.x, fromBBox.maxX - 4);
    else if (fromSide === "left") edge.bezier.from.x = Math.max(edge.bezier.from.x, fromBBox.minX + 4);
  }
  if (edge.path && edge.path.display && edge.path.interaction) {
    const d = edge.bezier.fromCp && edge.bezier.toCp ? `M ${edge.bezier.from.x} ${edge.bezier.from.y} C ${edge.bezier.fromCp.x} ${edge.bezier.fromCp.y}, ${edge.bezier.toCp.x} ${edge.bezier.toCp.y}, ${edge.bezier.to.x} ${edge.bezier.to.y}` : `M ${edge.bezier.from.x} ${edge.bezier.from.y} L ${edge.bezier.to.x} ${edge.bezier.to.y}`;
    edge.path.display.setAttr("d", d);
    edge.path.interaction.setAttr("d", d);
    const midX = edge.bezier.fromCp && edge.bezier.toCp ? 0.125 * edge.bezier.from.x + 0.375 * edge.bezier.fromCp.x + 0.375 * edge.bezier.toCp.x + 0.125 * edge.bezier.to.x : (edge.bezier.from.x + edge.bezier.to.x) / 2;
    const midY = edge.bezier.fromCp && edge.bezier.toCp ? 0.125 * edge.bezier.from.y + 0.375 * edge.bezier.fromCp.y + 0.375 * edge.bezier.toCp.y + 0.125 * edge.bezier.to.y : (edge.bezier.from.y + edge.bezier.to.y) / 2;
    edge.center = { x: midX, y: midY };
    if ((edgeData == null ? void 0 : edgeData.label) && edge.labelElement && typeof edge.labelElement.render === "function" && !edge._ceUpdatingLabel) {
      edge._ceUpdatingLabel = true;
      try {
        edge.labelElement.render();
      } finally {
        edge._ceUpdatingLabel = false;
      }
    }
  }
  applyEdgeArrowDirection(edge, plugin);
}
var CanvasPatcher = class extends Patcher {
  constructor() {
    super(...arguments);
    this.resizeEvents = /* @__PURE__ */ new WeakMap();
    this.resizing = /* @__PURE__ */ new WeakMap();
    this.elementUninstallers = /* @__PURE__ */ new Map();
    this.pendingInitUninstallers = /* @__PURE__ */ new Map();
  }
  async patch() {
    let singleToolbarShown = this.plugin.settings.getSetting("showSingleCardSelectionToolbar");
    let multiToolbarShown = this.plugin.settings.getSetting("showMultiCardSelectionToolbar");
    let singleItemsSig = JSON.stringify(this.plugin.settings.getSetting("singleCardToolbarItems"));
    let multiItemsSig = JSON.stringify(this.plugin.settings.getSetting("multiCardToolbarItems"));
    const filterMenuByAllowed = (menu3, rules, settingKey) => {
      const allowedList = this.plugin.settings.getSetting(settingKey);
      if (!Array.isArray(allowedList)) return;
      const allowed = new Set(allowedList);
      const applyFilter = () => {
        if (!menu3 || !menu3.dom) return;
        const container = menu3.dom.querySelector(".menu-scroll") || menu3.dom;
        for (const el of Array.from(container.querySelectorAll(".menu-item"))) {
          const txt = (el.textContent || "").trim();
          for (const [id, pattern] of rules) {
            if (!allowed.has(id) && pattern.test(txt)) {
              const grp = el.parentElement;
              el.remove();
              if (grp && grp !== container && grp.classList.contains("menu-group") && grp.children.length === 0) grp.remove();
              break;
            }
          }
        }
      };
      queueMicrotask(applyFilter);
      window.requestAnimationFrame(applyFilter);
    };
    const singleCardMenuRules = [
      ["zoom", /聚焦当前卡片|Zoom to selection/i],
      ["edit", /^(?:编辑|Edit)$/i],
      ["convert", /转换为笔记|Convert to file/i],
      ["aspectRatio", /设置宽高比|Set aspect ratio/i],
      ["zOrder", /置于顶层|置于底层|Bring to front|Send to back/i],
      ["editBadge", /编辑标记|Edit badge/i],
      ["splitCard", /拆分卡片|Split card/i],
      ["copyMarkdown", /复制 Markdown|Copy Markdown/i],
      ["exportImage", /复制卡片图片|导出卡片图片|Copy card image|Export card image/i],
      ["selectSameColor", /选中同色卡片|Select same color/i],
      ["styleAttributes", /管理卡片属性|Manage card attributes/i],
      ["remove", /^(?:移除|Remove)$/i]
    ];
    const multiCardMenuRules = [
      ["zoom", /聚焦当前卡片|Zoom to selection/i],
      ["rearrange", /重排选中卡片|Rearrange selected/i],
      ["group", /创建分组|Create group/i],
      ["clipboard", /^(?:剪切|复制|粘贴|Cut|Copy|Paste)$/i],
      ["zOrder", /置于顶层|置于底层|Bring to front|Send to back/i],
      ["selectSameColor", /选中同色卡片|Select same color/i],
      ["sequence", /编辑序号|Edit numbers/i],
      ["quickCopy", /一键复制|Quick copy/i],
      ["quickMerge", /一键合并|Quick merge/i],
      ["previewGroup", /预览.*分组|Preview.*group/i],
      ["exportImage", /复制卡片图片|导出卡片图片|Copy card image|Export card image/i],
      ["encapsulate", /封装|Encapsulate/i],
      ["styleAttributes", /管理卡片属性|Manage card attributes/i],
      ["remove", /^(?:移除|Remove)$/i]
    ];
    const editorMenuRules = [
      ["createCard", /向下创建卡片|向右创建卡片|Create card/i],
      ["insertLink", /新增链接|新增外部链接|Add link|Add external link/i],
      ["textFormat", /文本格式|Text format/i],
      ["paragraph", /段落设置|Paragraph/i],
      ["insert", /^(?:插入|Insert)$/i],
      ["clipboard", /^(?:剪切|复制|粘贴|以纯文本形式粘贴|全选|Cut|Copy|Paste|Paste as plain text|Select all)$/i],
      ["annotation", /插入新建标注卡片|链接卡片标注|Create annotation card|Link card as annotation/i]
    ];
    this.plugin.registerEvent(this.plugin.app.workspace.on("canvas:node-menu", (menu3) => {
      filterMenuByAllowed(menu3, singleCardMenuRules, "singleCardContextMenuItems");
    }));
    this.plugin.registerEvent(this.plugin.app.workspace.on("canvas:selection-menu", (menu3, canvas) => {
      if (!canvas || canvas.selection.size < 2) return;
      filterMenuByAllowed(menu3, multiCardMenuRules, "multiCardContextMenuItems");
    }));
    this.plugin.registerEvent(this.plugin.app.workspace.on("editor-menu", (menu3, _editor, info) => {
      if (!(info == null ? void 0 : info.node)) return;
      filterMenuByAllowed(menu3, editorMenuRules, "editorContextMenuItems");
    }));
    this.plugin.registerEvent(this.plugin.app.workspace.on("canvas-enhance:settings-changed", () => {
      const nextSingle = this.plugin.settings.getSetting("showSingleCardSelectionToolbar");
      const nextMulti = this.plugin.settings.getSetting("showMultiCardSelectionToolbar");
      const nextSingleItems = JSON.stringify(this.plugin.settings.getSetting("singleCardToolbarItems"));
      const nextMultiItems = JSON.stringify(this.plugin.settings.getSetting("multiCardToolbarItems"));
      if (nextSingle === singleToolbarShown && nextMulti === multiToolbarShown && nextSingleItems === singleItemsSig && nextMultiItems === multiItemsSig) return;
      singleToolbarShown = nextSingle;
      multiToolbarShown = nextMulti;
      singleItemsSig = nextSingleItems;
      multiItemsSig = nextMultiItems;
      for (const canvas of this.plugin.getCanvases()) {
        if (canvas.selection.size) canvas.menu.render(true);
      }
    }));
    this.plugin.register(() => {
      for (const uninstall of this.elementUninstallers.values()) uninstall();
      this.elementUninstallers.clear();
      for (const uninstall of this.pendingInitUninstallers.values()) uninstall();
      this.pendingInitUninstallers.clear();
    });
    const recordGlobalPointer = (e) => {
      if (Number.isFinite(e.clientX) && Number.isFinite(e.clientY)) {
        lastClientPointerPos = { clientX: e.clientX, clientY: e.clientY };
      }
      for (const canvas of this.plugin.getCanvases()) {
        if (canvas && canvas.wrapperEl && canvas.wrapperEl.contains(e.target) && typeof canvas.posFromEvt === "function") {
          try {
            const pos = canvas.posFromEvt(e);
            if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)) {
              lastCanvasPointerPos.set(canvas, pos);
            }
          } catch (err) {
          }
        }
      }
    };
    this.plugin.registerDomEvent(document, "pointermove", recordGlobalPointer, { capture: true, passive: true });
    this.plugin.registerDomEvent(document, "mousemove", recordGlobalPointer, { capture: true, passive: true });
    this.plugin.registerDomEvent(document, "pointerdown", recordGlobalPointer, { capture: true, passive: true });
    this.plugin.registerDomEvent(document, "contextmenu", recordGlobalPointer, { capture: true, passive: true });
    this.plugin.registerDomEvent(document, "paste", (e) => {
      if (!this.plugin.settings.getSetting("anchorPastedCardTopLeft")) return;
      const doc = e.target && e.target.ownerDocument ? e.target.ownerDocument : document;
      const active = doc.activeElement;
      if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.isContentEditable || (typeof active.closest === "function" && active.closest(".cm-editor, .markdown-source-view")))) return;
      if (e.target && typeof e.target.closest === "function" && e.target.closest(".cm-editor, .markdown-source-view, input, textarea")) return;
      let targetCanvas = null;
      for (const canvas of this.plugin.getCanvases()) {
        if (!canvas || !canvas.wrapperEl) continue;
        if (canvas.wrapperEl === active || canvas.wrapperEl.contains(active) || canvas.wrapperEl.contains(e.target)) {
          targetCanvas = canvas;
          break;
        }
      }
      if (!targetCanvas || targetCanvas.readonly) return;
      if (targetCanvas.selection && [...targetCanvas.selection].some((n) => n && n.isEditing)) return;
      const ptr = getCanvasPointerPos(targetCanvas);
      if (!ptr) return;
      const pending = {
        canvas: targetCanvas,
        ptr: { x: ptr.x, y: ptr.y },
        beforeIds: new Set(targetCanvas.nodes.keys()),
        createdNodes: [],
        time: Date.now(),
        aligned: false
      };
      pendingPasteAnchors.set(targetCanvas, pending);
      const tryFinalize = (attemptsLeft) => {
        if (pending.aligned || pendingPasteAnchors.get(targetCanvas) !== pending) return;
        if (finalizePasteAnchor(targetCanvas, pending, this.plugin)) return;
        if (attemptsLeft > 0 && Date.now() - pending.time < 1500) {
          window.setTimeout(() => tryFinalize(attemptsLeft - 1), 30);
        } else if (pendingPasteAnchors.get(targetCanvas) === pending) {
          pendingPasteAnchors.delete(targetCanvas);
        }
      };
      window.setTimeout(() => tryFinalize(25), 0);
    }, { capture: true });
    const loadedCanvasViewLeafs = this.plugin.app.workspace.getLeavesOfType("canvas").filter((leaf) => !leaf.isDeferred);
    if (loadedCanvasViewLeafs.length > 0) {
      console.debug(`Patching and reloading loaded canvas views (Count: ${loadedCanvasViewLeafs.length})`);
      this.patchCanvas(loadedCanvasViewLeafs.first().view);
      for (const leaf of loadedCanvasViewLeafs) leaf.rebuildView();
    } else {
      await Patcher.waitForViewRequest(this.plugin, "canvas", (view) => this.patchCanvas(view));
      console.debug(`Patched canvas view on first request`);
    }
  }
  patchCanvas(view) {
    const textPaste = /* @__PURE__ */ new WeakMap();
    const pasteAnchorNodes = /* @__PURE__ */ new WeakMap();
    const that = this;
    if (view.canvas && view.canvas.wrapperEl) {
      const recordPointerPos = (e) => {
        try {
          lastCanvasPointerPos.set(view.canvas, view.canvas.posFromEvt(e));
        } catch (err) {
        }
      };
      view.canvas.wrapperEl.addEventListener("pointermove", recordPointerPos, { passive: true });
      view.canvas.wrapperEl.addEventListener("contextmenu", recordPointerPos, { capture: true, passive: true });
      view.canvas.wrapperEl.addEventListener("pointerdown", (e) => {
        recordPointerPos(e);
        if (e.button === 0) {
          view.canvas._ceLastClickClientPos = { x: e.clientX, y: e.clientY, time: Date.now() };
        }
      }, { capture: true, passive: true });
    }
    Patcher.patchPrototype(this.plugin, view, {
      setEphemeralState: Patcher.OverrideExisting((next) => function(state) {
        var _a, _b, _c, _d;
        if (state == null ? void 0 : state.subpath) {
          const nodeId = state.subpath.replace(/^#/, "");
          const node = this.canvas.nodes.get(nodeId);
          if (node) {
            this.canvas.selectOnly(node);
            this.canvas.zoomToSelection();
            return;
          }
        }
        if ((_a = state.match) == null ? void 0 : _a.nodeId) {
          const node = this.canvas.nodes.get(state.match.nodeId);
          if (node) {
            this.canvas.selectOnly(node);
            this.canvas.zoomToSelection();
            return;
          }
        }
        if (((_c = (_b = state.match) == null ? void 0 : _b.matches) == null ? void 0 : _c[0]) && !((_d = state.match) == null ? void 0 : _d.nodeId)) {
          const match = state.match.matches[0];
          const elementType = match[0] === 0 ? "nodes" : "edges";
          const elementIndex = match[1];
          const element = elementType === "nodes" ? Array.from(this.canvas.nodes.values())[elementIndex] : Array.from(this.canvas.edges.values())[elementIndex];
          if (element) {
            this.canvas.selectOnly(element);
            this.canvas.zoomToSelection();
            return;
          }
        }
        return next.call(this, state);
      }),
      setViewData: Patcher.OverrideExisting((next) => function(json, ...args) {
        json = json !== "" ? json : '{"nodes": [], "edges": []}';
        try {
          const canvasData = dist_default.parse(json);
          if (MigrationHelper.needsMigration(canvasData)) {
            if (this.file) that.plugin.createFileSnapshot(this.file.path, json);
            json = JSON.stringify(MigrationHelper.migrate(canvasData));
          }
        } catch (e) {
          console.error("Failed to migrate canvas data:", e);
        }
        let result;
        try {
          result = next.call(this, json, ...args);
        } catch (e) {
          console.error("Invalid JSON, repairing through Canvas Enhance:", e);
          if (this.file) that.plugin.createFileSnapshot(this.file.path, json);
          json = JSON.stringify(dist_default.parse(json), null, 2);
          result = next.call(this, json, ...args);
        }
        that.plugin.app.workspace.trigger("canvas-enhance:canvas-changed", this.canvas);
        return result;
      }),
      close: Patcher.OverrideExisting((next) => function(...args) {
        that.plugin.app.workspace.trigger("canvas-enhance:canvas-view-unloaded:before", this);
        return next.call(this, ...args);
      })
    });
    Patcher.patchPrototype(this.plugin, view.canvas, {
      markViewportChanged: Patcher.OverrideExisting((next) => function(...args) {
        that.plugin.app.workspace.trigger("canvas-enhance:viewport-changed:before", this);
        const result = next.call(this, ...args);
        that.plugin.app.workspace.trigger("canvas-enhance:viewport-changed:after", this);
        return result;
      }),
      handleDragWithPan: Patcher.OverrideExisting((next) => function(event, handlers) {
        const resize = that.resizeEvents.get(event);
        if (!resize) return next.call(this, event, handlers);
        const canvas = this;
        return next.call(canvas, event, {
          ...handlers,
          move(moveEvent) {
            const config = canvas.config;
            const nativeMinimum = config.minContainerDimension;
            const rules = getCardSizeRules(canvas);
            config.minContainerDimension = Math.min(rules.minWidth, rules.minHeight);
            that.resizing.set(resize.node, resize);
            try {
              handlers.move(moveEvent);
            } finally {
              that.resizing.delete(resize.node);
              config.minContainerDimension = nativeMinimum;
            }
          }
        });
      }),
      markMoved: Patcher.OverrideExisting((next) => function(node) {
        const result = next.call(this, node);
        if (!this.viewportChanged) {
          if (node.prevX !== node.x || node.prevY !== node.y)
            that.plugin.app.workspace.trigger("canvas-enhance:node-moved", this, node, !this.isDragging);
          if (node.prevWidth !== node.width || node.prevHeight !== node.height)
            that.plugin.app.workspace.trigger("canvas-enhance:node-resized", this, node);
        }
        node.prevX = node.x;
        node.prevY = node.y;
        node.prevWidth = node.width;
        node.prevHeight = node.height;
        return result;
      }),
      setDragging: Patcher.OverrideExisting((next) => function(dragging) {
        const result = next.call(this, dragging);
        that.plugin.app.workspace.trigger("canvas-enhance:dragging-state-changed", this, dragging);
        return result;
      }),
      // OBSIDIAN-FIX
      cloneData: Patcher.OverrideExisting((next) => function(elements, shift) {
        const result = next.call(this, elements, shift);
        elements.nodes = elements.nodes.map((nodeData) => JSON.parse(JSON.stringify(nodeData)));
        elements.edges = elements.edges.map((edgeData) => JSON.parse(JSON.stringify(edgeData)));
        return result;
      }),
      getContainingNodes: Patcher.OverrideExisting((next) => function(bbox) {
        const result = next.call(this, bbox);
        that.plugin.app.workspace.trigger("canvas-enhance:containing-nodes-requested", this, bbox, result);
        return result;
      }),
      updateSelection: Patcher.OverrideExisting((next) => function(update) {
        const oldSelection = new Set(this.selection);
        const result = next.call(this, update);
        that.plugin.app.workspace.trigger("canvas-enhance:selection-changed", this, oldSelection, (update2) => next.call(this, update2));
        return result;
      }),
      createTextNode: Patcher.OverrideExisting((next) => function(...args) {
        var _a;
        let headingPrefix = null;
        const options = args[0];
        const clipboard = textPaste.get(this);
        let paste = null;
        if (clipboard && (options == null ? void 0 : options.text)) {
          const text = normalizeLegacyInlineFormat(that.plugin.settings.getSetting("pastedTextConvertRichText") ? convertCanvasClipboardText(that.plugin.app.vault, clipboard, options.text) : options.text);
          if (!options.size && that.plugin.settings.getSetting("pastedTextFeatureEnabled"))
            paste = prepareCanvasTextPaste(that.plugin, this, text);
          args[0] = { ...options, text, size: (_a = paste == null ? void 0 : paste.size) != null ? _a : options.size };
        } else if (options == null ? void 0 : options.text) {
          const text = normalizeLegacyInlineFormat(options.text);
          if (text !== options.text) args[0] = { ...options, text };
        } else if (options && that.plugin.settings.getSetting("textCardHeadingEnabled")) {
          headingPrefix = "#".repeat(Number(that.plugin.settings.getSetting("textCardHeadingLevel"))) + " ";
          args[0] = { ...options, text: headingPrefix };
        }
        const activePending = pendingPasteAnchors.get(this);
        const isAnchorPaste = Boolean(that.plugin.settings.getSetting("anchorPastedCardTopLeft") && (this.isPasting || (activePending && !activePending.aligned && Date.now() - activePending.time < 1500)));
        const anchorPtr = isAnchorPaste ? ((activePending && activePending.ptr) || getCanvasPointerPos(this)) : void 0;
        if (anchorPtr && args[0] && typeof args[0] === "object") {
          var _w, _cfg;
          const snapToGrid = that.plugin.settings.getSetting("alignNewNodesToGrid");
          const estW = (_w = args[0].size && args[0].size.width) != null ? _w : (_cfg = this.config && this.config.defaultTextNodeDimensions) == null ? void 0 : _cfg.width;
          const target = computeTopRightAnchor(anchorPtr, estW, snapToGrid);
          args[0] = { ...args[0], pos: target, position: "top-left" };
        }
        const node = next.call(this, ...args);
        if (anchorPtr && node && typeof node.getData === "function") {
          const d = node.getData();
          const snapToGrid = that.plugin.settings.getSetting("alignNewNodesToGrid");
          const target = computeTopRightAnchor(anchorPtr, d.width, snapToGrid);
          if (Math.abs(d.x - target.x) > 0.5 || Math.abs(d.y - target.y) > 0.5) {
            node.setData({ ...d, x: target.x, y: target.y });
            if (typeof node.render === "function") node.render();
          }
          if (activePending) activePending.createdNodes.push(node);
          const tracked = pasteAnchorNodes.get(this);
          if (tracked) tracked.push({ node, ptr: anchorPtr });
        }
        const createdData = node && typeof node.getData === "function" ? node.getData() : null;
        if (createdData && createdData.type === "text" && createdData.diagramLayout !== true && typeof createdData.firstLineIndent !== "boolean" && (options == null ? void 0 : options.firstLineIndent) === void 0) {
          node.setData({ ...createdData, firstLineIndent: Boolean(that.plugin.settings.getSetting("defaultCardFirstLineIndent")) });
        }
        if (headingPrefix) that.placeCaretAt(node, headingPrefix.length);
        if (paste) void fitPastedTextCard(this, node, paste).catch((error) => console.warn("Canvas Enhance: Could not fit pasted text card", error));
        that.plugin.app.workspace.trigger("canvas-enhance:node-created", this, node, options == null ? void 0 : options.skipGridAlignment);
        return node;
      }),
      createFileNode: Patcher.OverrideExisting((next) => function(...args) {
        const node = next.call(this, ...args);
        that.plugin.app.workspace.trigger("canvas-enhance:node-created", this, node);
        return node;
      }),
      createFileNodes: Patcher.OverrideExisting((next) => function(...args) {
        const nodes = next.call(this, ...args);
        nodes.forEach((node) => that.plugin.app.workspace.trigger("canvas-enhance:node-created", this, node));
        return nodes;
      }),
      createGroupNode: Patcher.OverrideExisting((next) => function(...args) {
        const node = next.call(this, ...args);
        that.plugin.app.workspace.trigger("canvas-enhance:node-created", this, node);
        return node;
      }),
      createLinkNode: Patcher.OverrideExisting((next) => function(...args) {
        const node = next.call(this, ...args);
        that.plugin.app.workspace.trigger("canvas-enhance:node-created", this, node);
        return node;
      }),
      addNode: Patcher.OverrideExisting((next) => function(node) {
        that.patchNode(node);
        return next.call(this, node);
      }),
      addEdge: Patcher.OverrideExisting((next) => function(edge) {
        that.patchEdge(edge);
        if (!this.viewportChanged) that.plugin.app.workspace.trigger("canvas-enhance:edge-created", this, edge);
        return next.call(this, edge);
      }),
      removeNode: Patcher.OverrideExisting((next) => function(node) {
        that.releaseElement(node);
        const result = next.call(this, node);
        if (!this.isClearing) that.plugin.app.workspace.trigger("canvas-enhance:node-removed", this, node);
        return result;
      }),
      removeEdge: Patcher.OverrideExisting((next) => function(edge) {
        that.releaseElement(edge);
        const result = next.call(this, edge);
        if (!this.isClearing) that.plugin.app.workspace.trigger("canvas-enhance:edge-removed", this, edge);
        return result;
      }),
      handleCopy: Patcher.OverrideExisting((next) => function(...args) {
        this.isCopying = true;
        const result = next.call(this, ...args);
        this.isCopying = false;
        try {
          const event = args[0];
          const clipboard = event == null ? void 0 : event.clipboardData;
          if (clipboard && this.selection && this.selection.size > 0 && ![...this.selection].some((n) => n.isEditing)) {
            const texts = [...this.selection].map((n) => n.getData()).filter((d) => d && d.type === "text" && typeof d.text === "string" && d.text.length > 0).map((d) => d.text);
            if (texts.length > 0) {
              const joinedMarkdown = texts.join("\n\n");
              const joinedPlain = texts.map((item) => cardMarkdownToPlainText(item)).filter(Boolean).join("\n\n");
              clipboard.setData("text/markdown", joinedMarkdown);
              clipboard.setData("text/plain", joinedPlain || joinedMarkdown);
            }
          }
        } catch (e) {
        }
        return result;
      }),
      handlePaste: Patcher.OverrideExisting((next) => function(event) {
        const previousPaste = textPaste.get(this);
        const wasPasting = this.isPasting;
        const clipboard = event.clipboardData;
        const plainPaste = isPlainPasteShortcutActive();
        if (!this.readonly && !event.defaultPrevented && clipboard && this.selection && this.selection.size === 1 && ![...this.selection].some((n) => n.isEditing)) {
          const rawCanvas = clipboard.getData("obsidian/canvas");
          if (rawCanvas) {
            try {
              const parsed = JSON.parse(rawCanvas);
              const pastedText = Array.isArray(parsed == null ? void 0 : parsed.nodes) ? extractPlainTextFromCanvasNodes(parsed.nodes) : "";
              const targetNode = [...this.selection][0];
              if (pastedText && targetNode && targetNode.getData().type === "text") {
                const targetData = targetNode.getData();
                const existing = typeof targetData.text === "string" ? targetData.text : "";
                const merged = existing ? `${existing.replace(/\s+$/, "")}\n\n${pastedText.replace(/^\s+/, "")}` : pastedText;
                targetNode.setData({ ...targetData, text: merged });
                void fitTextCardHeight(targetNode, { preserveScrolling: false });
                this.requestSave();
                event.preventDefault();
                event.stopPropagation();
                return;
              }
            } catch (e) {
            }
          }
        }
        if (!plainPaste && !this.readonly && !event.defaultPrevented && clipboard && this.wrapperEl.ownerDocument.activeElement === this.wrapperEl && !clipboard.getData("obsidian/canvas") && (that.plugin.settings.getSetting("pastedTextFeatureEnabled") || that.plugin.settings.getSetting("pastedTextConvertRichText"))) textPaste.set(this, clipboard);
        else textPaste.delete(this);
        const trackedAnchors = [];
        const previousTracked = pasteAnchorNodes.get(this);
        pasteAnchorNodes.set(this, trackedAnchors);
        this.isPasting = true;
        const restore = () => {
          const pending = pendingPasteAnchors.get(this);
          if (pending && !pending.aligned) {
            finalizePasteAnchor(this, pending, that.plugin);
          } else if (trackedAnchors.length && that.plugin.settings.getSetting("anchorPastedCardTopLeft")) {
            const snapToGrid = that.plugin.settings.getSetting("alignNewNodesToGrid");
            for (const { node, ptr } of trackedAnchors) {
              if (!node || typeof node.getData !== "function") continue;
              const d = node.getData();
              const target = computeTopRightAnchor(ptr, d.width, snapToGrid);
              if (Math.abs(d.x - target.x) > 0.5 || Math.abs(d.y - target.y) > 0.5) {
                node.setData({ ...d, x: target.x, y: target.y });
                if (typeof node.render === "function") node.render();
              }
            }
          }
          this.isPasting = wasPasting != null ? wasPasting : false;
          if (previousTracked) pasteAnchorNodes.set(this, previousTracked);
          else pasteAnchorNodes.delete(this);
          if (previousPaste) textPaste.set(this, previousPaste);
          else textPaste.delete(this);
        };
        let isAsync = false;
        try {
          const pasteResult = next.call(this, event);
          if (pasteResult && typeof pasteResult.then === "function") {
            isAsync = true;
            return pasteResult.finally(restore);
          }
          if (plainPaste) return pasteResult;
          return pasteResult;
        } finally {
          if (!isAsync) restore();
        }
      }),
      getSelectionData: Patcher.OverrideExisting((next) => function(...args) {
        const result = next.call(this, ...args);
        if (this.isCopying) that.plugin.app.workspace.trigger("canvas-enhance:copy", this, result);
        return result;
      }),
      zoomToBbox: Patcher.OverrideExisting((next) => function(bbox) {
        that.plugin.app.workspace.trigger("canvas-enhance:zoom-to-bbox:before", this, bbox);
        const result = next.call(this, bbox);
        that.plugin.app.workspace.trigger("canvas-enhance:zoom-to-bbox:after", this, bbox);
        return result;
      }),
      // Custom
      zoomToRealBbox: (_next) => function(bbox) {
        if (this.canvasRect.width === 0 || this.canvasRect.height === 0) return;
        that.plugin.app.workspace.trigger("canvas-enhance:zoom-to-bbox:before", this, bbox);
        const widthZoom = this.canvasRect.width / (bbox.maxX - bbox.minX);
        const heightZoom = this.canvasRect.height / (bbox.maxY - bbox.minY);
        const zoom = this.screenshotting ? Math.min(widthZoom, heightZoom) : Math.clamp(Math.min(widthZoom, heightZoom), -4, 1);
        this.tZoom = Math.log2(zoom);
        this.zoomCenter = null;
        this.tx = (bbox.minX + bbox.maxX) / 2;
        this.ty = (bbox.minY + bbox.maxY) / 2;
        this.markViewportChanged();
        that.plugin.app.workspace.trigger("canvas-enhance:zoom-to-bbox:after", this, bbox);
      },
      setReadonly: Patcher.OverrideExisting((next) => function(readonly) {
        const result = next.call(this, readonly);
        that.plugin.app.workspace.trigger("canvas-enhance:readonly-changed", this, readonly);
        return result;
      }),
      undo: Patcher.OverrideExisting((next) => function(...args) {
        const prevApplying = Boolean(this._ceApplyingHistory);
        this._ceApplyingHistory = true;
        try {
          const result = next.call(this, ...args);
          this.importData(this.getData(), true);
          that.plugin.app.workspace.trigger("canvas-enhance:undo", this);
          return result;
        } finally {
          this._ceApplyingHistory = prevApplying;
        }
      }),
      redo: Patcher.OverrideExisting((next) => function(...args) {
        const prevApplying = Boolean(this._ceApplyingHistory);
        this._ceApplyingHistory = true;
        try {
          const result = next.call(this, ...args);
          this.importData(this.getData(), true);
          that.plugin.app.workspace.trigger("canvas-enhance:redo", this);
          return result;
        } finally {
          this._ceApplyingHistory = prevApplying;
        }
      }),
      clear: Patcher.OverrideExisting((next) => function(...args) {
        this.isClearing = true;
        const result = next.call(this, ...args);
        this.isClearing = false;
        return result;
      }),
      getData: Patcher.OverrideExisting((next) => function(...args) {
        const result = next.call(this, ...args);
        that.plugin.app.workspace.trigger("canvas-enhance:data-requested", this, result);
        return result;
      }),
      importData: Patcher.OverrideExisting((next) => function(data, clearCanvas, silent) {
        var _a, _b;
        const targetFilePath = (_a = this.view.file) == null ? void 0 : _a.path;
        const setData = (data2) => {
          if (!this.view.file || this.view.file.path !== targetFilePath) return;
          this.importData(data2, true, true);
        };
        const nodes = (_b = data.nodes) == null ? void 0 : _b.map((node) => {
          if (node.type !== "text" || !("text" in node) || typeof node.text !== "string") return node;
          const text = normalizeLegacyInlineFormat(node.text);
          return text === node.text ? node : { ...node, text };
        });
        if (nodes == null ? void 0 : nodes.some((node, index) => node !== data.nodes[index])) data = { ...data, nodes };
        if (!silent) that.plugin.app.workspace.trigger("canvas-enhance:data-loaded:before", this, data, setData);
        const result = next.call(this, data, clearCanvas);
        if (!silent) that.plugin.app.workspace.trigger("canvas-enhance:data-loaded:after", this, data, setData);
        return result;
      }),
      requestSave: Patcher.OverrideExisting((next) => function(...args) {
        that.plugin.app.workspace.trigger("canvas-enhance:canvas-saved:before", this);
        const result = next.call(this, ...args);
        that.plugin.app.workspace.trigger("canvas-enhance:canvas-saved:after", this);
        return result;
      })
    });
    Patcher.patchPrototype(this.plugin, view.canvas.menu, {
      render: Patcher.OverrideExisting((next) => function(...args) {
        const selected = Array.from(this.canvas.selection);
        const selectedNodes = selected.filter((element) => this.canvas.nodes.get(element.id) === element);
        const hasNodes = selectedNodes.length > 0;
        const hasEdges = selected.some((element) => this.canvas.edges.get(element.id) === element);
        const hideNodeToolbar = selectedNodes.length === 1 ? !that.plugin.settings.getSetting("showSingleCardSelectionToolbar") : !that.plugin.settings.getSetting("showMultiCardSelectionToolbar");
        if (selected.length > 0 && (hasNodes && hideNodeToolbar || !hasNodes && hasEdges && that.plugin.settings.getSetting("hideEdgeSelectionToolbar"))) {
          if (selected.length === 1) this.selection.hide();
          else this.selection.update(BBoxHelper.combineBBoxes(selected.map((element) => element.getBBox())));
          this.containerEl.remove();
          if (this.menuEl.hasChildNodes()) this.menuEl.replaceChildren();
          return;
        }
        const result = next.call(this, ...args);
        that.plugin.app.workspace.trigger("canvas-enhance:popup-menu-created", this.canvas);
        if (hasNodes && this.menuEl) {
          const allowedList = selectedNodes.length === 1 ? that.plugin.settings.getSetting("singleCardToolbarItems") : that.plugin.settings.getSetting("multiCardToolbarItems");
          if (Array.isArray(allowedList)) {
            const allowed = new Set(allowedList);
            const classifyBtn = (btn) => {
              var _a;
              const id = btn.id || "";
              if (id === "style-menu-button") return "style";
              if (id === "select-connected-edges" || id === "select-outgoing-edges" || id === "select-incoming-edges") return "edges";
              if (id === "create-group") return "group";
              const label = (btn.getAttribute("aria-label") || btn.getAttribute("data-tooltip") || "").trim();
              const svgCls = ((_a = btn.querySelector("svg")) == null ? void 0 : _a.getAttribute("class")) || "";
              if (/对齐|分布|Align|Distribute/i.test(label) || /lucide-align-/.test(svgCls)) return "align";
              if (/分组|Group/i.test(label) || /lucide-group/.test(svgCls)) return "group";
              if (/颜色|Color/i.test(label) || /lucide-palette/.test(svgCls)) return "color";
              if (/^(?:编辑|Edit)$/i.test(label) || /lucide-(?:pencil|edit)/.test(svgCls)) return "edit";
              if (/聚焦|缩放|Zoom/i.test(label) || /lucide-(?:maximize|scan|focus)/.test(svgCls)) return "zoom";
              if (/转换为|Convert|打开|Open/i.test(label) || /lucide-(?:file-text|file-plus|arrow-up-right|external-link)/.test(svgCls)) return "convert";
              if (/移除|删除|Remove|Delete/i.test(label) || /lucide-trash/.test(svgCls)) return "remove";
              if (/更多|More/i.test(label) || /lucide-more-/.test(svgCls)) return "more";
              return null;
            };
            for (const el of Array.from(this.menuEl.children)) {
              if (el.tagName !== "BUTTON") continue;
              const category = classifyBtn(el);
              if (category && !allowed.has(category)) el.remove();
            }
            if (!this.menuEl.querySelector("button")) {
              this.containerEl.remove();
              if (this.menuEl.hasChildNodes()) this.menuEl.replaceChildren();
              return result;
            }
          }
        }
        next.call(this);
        if (this.menuEl && this.menuEl.isConnected) {
          this.menuEl.style.transform = "";
          const selected = Array.from(this.canvas.selection);
          const clickPos = this.canvas._ceLastClickClientPos;
          if (selected.length === 1 && this.canvas.edges && this.canvas.edges.has(selected[0].id) && clickPos && Date.now() - clickPos.time < 2e3 && this.canvas.wrapperEl) {
            const menuRect = this.menuEl.getBoundingClientRect();
            const wrapperRect = this.canvas.wrapperEl.getBoundingClientRect();
            if (menuRect.width > 0 && menuRect.height > 0) {
              const desiredLeft = Math.max(wrapperRect.left + 8, Math.min(wrapperRect.right - menuRect.width - 8, clickPos.x - menuRect.width / 2));
              let desiredTop = clickPos.y - menuRect.height - 14;
              if (desiredTop < wrapperRect.top + 8) desiredTop = Math.min(wrapperRect.bottom - menuRect.height - 8, clickPos.y + 18);
              this.menuEl.style.transform = `translate(${Math.round(desiredLeft - menuRect.left)}px, ${Math.round(desiredTop - menuRect.top)}px)`;
            }
          }
        }
        return result;
      })
    });
    Patcher.patchPrototype(this.plugin, view.canvas.nodeInteractionLayer, {
      setTarget: Patcher.OverrideExisting((next) => function(node) {
        const result = next.call(this, node);
        that.plugin.app.workspace.trigger("canvas-enhance:node-interaction", this.canvas, node);
        return result;
      })
    });
    const listenTableDelete = (win) => this.plugin.registerDomEvent(
      win,
      "keydown",
      (event) => this.handleTableAdjacentDelete(event),
      { capture: true }
    );
    for (const win of this.plugin.windowsManager.windows) listenTableDelete(win);
    this.plugin.registerEvent(this.plugin.app.workspace.on("window-open", (_workspaceWindow, win) => listenTableDelete(win)));
    this.plugin.registerEditorExtension(import_state3.Prec.highest(import_view4.EditorView.domEventHandlers({
      paste: (event, editor) => this.pasteMarkdownFromCanvas(event, editor) || this.pasteTableInCard(event, editor)
    })));
    this.plugin.registerEditorExtension([import_view4.EditorView.updateListener.of((update) => {
      if (!update.docChanged) return;
      let editor;
      try {
        editor = update.state.field(import_obsidian35.editorInfoField);
      } catch (e) {
        return;
      }
      const node = editor == null ? void 0 : editor.node;
      if (!node) return;
      that.plugin.app.workspace.trigger("canvas-enhance:node-text-content-changed", node.canvas, node, update);
    })]);
  }
  handleTableAdjacentDelete(event) {
    var _a, _b, _c, _d;
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const isBackspace = event.key === "Backspace";
    const isDelete = event.key === "Delete";
    if (!isBackspace && !isDelete) return;
    const target = event.target;
    if (!target || typeof target.closest !== "function") return;
    const nodeEl = target.closest(".canvas-node.is-editing");
    if (!nodeEl || !target.closest(".cm-content")) return;
    const canvas = this.plugin.getCurrentCanvas();
    if (!canvas || canvas.readonly) return;
    let node = null;
    for (const candidate of canvas.nodes.values()) {
      if (candidate.nodeEl === nodeEl) {
        node = candidate;
        break;
      }
    }
    if (!node || !node.isEditing || node.getData().type !== "text") return;
    const outerView = (_b = (_a = node.child) == null ? void 0 : _a.editMode) == null ? void 0 : _b.cm;
    if (!outerView || outerView.state.readOnly) return;
    const isTableStartAt = (doc, lineNum) => {
      if (lineNum < 1 || lineNum >= doc.lines) return false;
      const header = doc.line(lineNum).text;
      const delim = doc.line(lineNum + 1).text;
      if (!header.includes("|")) return false;
      return /^\s*\|?\s*:?-{1,}:?\s*(?:\|\s*:?-{1,}:?\s*)+\|?\s*$|^\s*\|\s*:?-{1,}:?\s*\|\s*$/.test(delim);
    };
    const canDeleteBlankBeforeTable = (doc, emptyLine) => {
      if (emptyLine.number <= 1) return true;
      const above = doc.line(emptyLine.number - 1).text;
      if (above.trim().length === 0) return true;
      if (/^\s{0,3}#{1,6}(?:\s|$)/.test(above)) return true;
      if (/^\s{0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/.test(above)) return true;
      return false;
    };
    const deleteEmptyLine = (view, emptyLine, placeCursorBefore = true) => {
      const doc = view.state.doc;
      if (emptyLine.text.trim().length !== 0) return false;
      if (!canDeleteBlankBeforeTable(doc, emptyLine)) return "blocked";
      const from = emptyLine.number > 1 ? emptyLine.from - 1 : emptyLine.from;
      const to = emptyLine.number > 1 ? emptyLine.to : Math.min(doc.length, emptyLine.to + 1);
      if (to <= from) return false;
      view.dispatch({
        changes: { from, to, insert: "" },
        selection: placeCursorBefore ? { anchor: from } : void 0,
        scrollIntoView: placeCursorBefore,
        annotations: import_state3.Transaction.userEvent.of(isBackspace ? "delete.backward" : "delete.forward")
      });
      return true;
    };
    const tableWidget = target.closest(".cm-table-widget");
    if (tableWidget) {
      if (!isBackspace) return;
      const cell = target.closest("td, th");
      const row = cell == null ? void 0 : cell.closest("tr");
      const table = row == null ? void 0 : row.closest("table");
      if (!cell || !row || !table || cell.cellIndex !== 0 || ((_c = table.rows) == null ? void 0 : _c[0]) !== row) return;
      const cellEditorDom = target.closest(".cm-editor");
      const cellView = cellEditorDom && typeof import_view4.EditorView.findFromDOM === "function" ? import_view4.EditorView.findFromDOM(cellEditorDom) : null;
      if (cellView) {
        if (cellView.state.selection.ranges.length !== 1 || !cellView.state.selection.main.empty || cellView.state.selection.main.head !== 0) return;
      } else {
        const sel = (_d = target.ownerDocument.defaultView) == null ? void 0 : _d.getSelection();
        if (!sel || !sel.isCollapsed || sel.anchorOffset !== 0) return;
      }
      let tableLineNum;
      try {
        tableLineNum = outerView.state.doc.lineAt(outerView.posAtDOM(tableWidget, 0)).number;
      } catch (_err) {
        return;
      }
      if (!isTableStartAt(outerView.state.doc, tableLineNum) && isTableStartAt(outerView.state.doc, tableLineNum + 1)) {
        tableLineNum += 1;
      }
      if (tableLineNum <= 1 || !isTableStartAt(outerView.state.doc, tableLineNum)) return;
      const prevLine = outerView.state.doc.line(tableLineNum - 1);
      if (prevLine.text.trim().length !== 0) return;
      if (deleteEmptyLine(outerView, prevLine, false)) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
      }
      return;
    }
    if (outerView.state.selection.ranges.length !== 1 || !outerView.state.selection.main.empty) return;
    const cursor = outerView.state.selection.main.head;
    const doc = outerView.state.doc;
    const line = doc.lineAt(cursor);
    if (line.text.trim().length === 0 && isTableStartAt(doc, line.number + 1)) {
      if (deleteEmptyLine(outerView, line, true)) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        return;
      }
    }
    if (isDelete && cursor === line.to && line.number + 2 <= doc.lines) {
      const nextLine = doc.line(line.number + 1);
      if (nextLine.text.trim().length === 0 && isTableStartAt(doc, line.number + 2)) {
        if (deleteEmptyLine(outerView, nextLine, true)) {
          event.preventDefault();
          event.stopPropagation();
          event.stopImmediatePropagation();
        }
      }
    }
  }
  pasteMarkdownFromCanvas(event, editor) {
    if (isPlainPasteShortcutActive() || event.defaultPrevented || !event.clipboardData) return false;
    const clipboard = event.clipboardData;
    if (!clipboard.getData("obsidian/canvas")) return false;
    const md = clipboard.getData("text/markdown");
    if (!md) return false;
    const state = editor.state;
    if (state.readOnly) return false;
    const changes = state.changeByRange((range) => ({
      changes: { from: range.from, to: range.to, insert: md },
      range: import_state3.EditorSelection.cursor(range.from + md.length)
    }));
    editor.dispatch({ ...changes, scrollIntoView: true, annotations: import_state3.Transaction.userEvent.of("input.paste") });
    event.preventDefault();
    return true;
  }
  pasteTableInCard(event, editor) {
    var _a, _b;
    if (isPlainPasteShortcutActive()) return false;
    const clipboard = event.clipboardData;
    if (event.defaultPrevented || !clipboard || clipboard.files.length || clipboard.getData("obsidian/canvas") || !this.plugin.settings.getSetting("pastedTextConvertRichText")) return false;
    const state = editor.state;
    const info = state.field(import_obsidian35.editorInfoField, false);
    const node = info == null ? void 0 : info.node;
    if (!(node == null ? void 0 : node.isEditing) || node.canvas.readonly || node.getData().type !== "text") return false;
    if ((_b = (_a = event.target) == null ? void 0 : _a.closest) == null ? void 0 : _b.call(_a, ".cm-table-widget")) return false;
    if (state.selection.ranges.some((range) => inFencedCode(state.sliceDoc(0, range.from)))) return false;
    const source = clipboard.getData("text/plain");
    const converted = readCanvasClipboardText(this.plugin.app.vault, clipboard, source);
    const paste = normalizePastedTables(converted, !isNativeCanvasClipboardText(clipboard));
    if (!paste.hasTable) return false;
    const changes = state.changeByRange((range) => {
      const before = state.sliceDoc(0, range.from);
      const after = state.sliceDoc(range.to);
      const insert = spacePastedTable(paste.text, before, after);
      return {
        changes: { from: range.from, to: range.to, insert },
        range: import_state3.EditorSelection.cursor(range.from + insert.length)
      };
    });
    editor.dispatch({ ...changes, scrollIntoView: true, annotations: import_state3.Transaction.userEvent.of("input.paste") });
    event.preventDefault();
    return true;
  }
  // Omit pos to focus the end of a native card editor; new headings use an explicit position.
  placeCaretAt(node, pos, attempts = 0) {
    var _a, _b, _c;
    if (pos === void 0 && (!this.elementUninstallers.has(node) || this.plugin.getCurrentCanvas() !== node.canvas || !node.isEditing || node.canvas.readonly || !node.nodeEl.isConnected)) return;
    const cm = (_b = (_a = node.child) == null ? void 0 : _a.editMode) == null ? void 0 : _b.cm;
    if ((_c = cm == null ? void 0 : cm.dom) == null ? void 0 : _c.isConnected) {
      cm.dispatch({ selection: { anchor: pos != null ? pos : cm.state.doc.length }, scrollIntoView: true });
      cm.focus();
      return;
    }
    if (attempts < 20) window.setTimeout(() => this.placeCaretAt(node, pos, attempts + 1), 50);
  }
  // Instance patches are released when the element is removed, not at plugin unload
  releaseElement(element) {
    const uninstaller = this.elementUninstallers.get(element);
    if (uninstaller) {
      uninstaller();
      this.elementUninstallers.delete(element);
    }
    const pendingUninstaller = this.pendingInitUninstallers.get(element);
    if (pendingUninstaller) {
      pendingUninstaller();
      this.pendingInitUninstallers.delete(element);
    }
  }
  patchNode(node) {
    const that = this;
    const uninstallers = [];
    Patcher.patch(this.plugin, node, {
      render: Patcher.OverrideExisting((next) => function(...args) {
        const result = next.call(this, ...args);
        that.plugin.app.workspace.trigger("canvas-enhance:node-rendered", this.canvas, node);
        return result;
      }),
      ...typeof node.onResizePointerdown === "function" ? {
        onResizePointerdown: Patcher.OverrideExisting((next) => function(event, side) {
          var _a;
          if (typeof isTimelineAxisNode === "function" && isTimelineAxisNode(this)) {
            event && typeof event.preventDefault === "function" && event.preventDefault();
            event && typeof event.stopPropagation === "function" && event.stopPropagation();
            return;
          }
          if (this.getData().type === "text" && !this.canvas.readonly && event.button === 0) {
            const scrolling = that.plugin.settings.getSetting("protectScrollableCardHeight") && cardHasVerticalOverflow(this);
            const minHeight = getCardSizeRules(this.canvas).minHeight;
            const protect = !scrolling && /top|bottom/.test(side) && that.plugin.settings.getSetting("preventCardHeightClipping");
            that.resizeEvents.set(event, {
              node: this,
              side,
              scrolling,
              startWidth: this.width,
              floor: protect ? (_a = measureCardHeightForDrag(this)) != null ? _a : Math.max(minHeight, this.height) : minHeight
            });
          }
          next.call(this, event, side);
        })
      } : {},
      ...typeof node.moveAndResize === "function" ? {
        moveAndResize: Patcher.OverrideExisting((next) => function(rect) {
          var _a;
          const resize = that.resizing.get(this);
          if (!resize) return next.call(this, rect);
          const rules = getCardSizeRules(this.canvas);
          const vertical = /top|bottom/.test(resize.side);
          const width = Math.max(rules.minWidth, rect.width);
          let height = Math.max(rules.minHeight, rect.height);
          const x = resize.side.includes("left") ? rect.x + rect.width - width : rect.x;
          const top = resize.side.includes("top");
          if (vertical && !resize.scrolling) {
            let floor = resize.floor;
            if (width !== resize.startWidth && that.plugin.settings.getSetting("preventCardHeightClipping")) {
              next.call(this, { x, y: rect.y, width, height });
              this.render();
              floor = (_a = measureCardHeightForDrag(this)) != null ? _a : floor;
            }
            height = Math.max(height, floor);
          }
          next.call(this, { x, y: top ? rect.y + rect.height - height : rect.y, width, height });
        })
      } : {},
      ...typeof node.onResizeDblclick === "function" ? {
        onResizeDblclick: Patcher.OverrideExisting((next) => function(event, side) {
          if (typeof isTimelineAxisNode === "function" && isTimelineAxisNode(this)) {
            event && typeof event.preventDefault === "function" && event.preventDefault();
            event && typeof event.stopPropagation === "function" && event.stopPropagation();
            return;
          }
          const data = this.getData();
          if (data.type !== "text") return next.call(this, event, side);
          event.preventDefault();
          if (this.canvas.readonly) return;
          const scrolling = that.plugin.settings.getSetting("protectScrollableCardHeight") && cardHasVerticalOverflow(this);
          if (side === "right" && that.plugin.settings.getSetting("fitCardWidthOnRightEdge")) {
            const width = measureTextCardWidth(this.canvas, data.text, this);
            if (width !== this.width) {
              this.resize({ width, height: this.height });
              this.render();
              this.canvas.requestSave();
            }
          } else if (side !== "bottom" && side !== "top") return;
          if (scrolling) enforceCardMinimumHeight(this);
          else void fitTextCardHeight(this, { preserveScrolling: false, allowEditing: true }).catch((error) => console.warn("Could not fit card size", error));
        })
      } : {},
      setData: Patcher.OverrideExisting((next) => function(data, addHistory) {
        const unchanged = JSON.stringify(this.getData()) === JSON.stringify(data);
        const result = next.call(this, data);
        if (!unchanged && node.initialized && !node.isDirty) {
          node.isDirty = true;
          that.plugin.app.workspace.trigger("canvas-enhance:node-changed", this.canvas, node);
          delete node.isDirty;
        }
        if (this.initialized && !unchanged) {
          this.canvas.data = this.canvas.getData();
          this.canvas.view.requestSave();
        }
        if (addHistory && !unchanged) this.canvas.pushHistory(this.canvas.getData());
        return result;
      }),
      setZIndex: (_next) => function(value) {
        this.setData({
          ...this.getData(),
          zIndex: value
        }, true);
        this.updateZIndex();
      },
      updateZIndex: Patcher.OverrideExisting((next) => function() {
        const persistentZIndex = this.getData().zIndex;
        if (persistentZIndex === void 0) return next.call(this);
        this.canvas.zIndexCounter = Math.max(this.canvas.zIndexCounter, persistentZIndex);
        this.renderZIndex();
      }),
      renderZIndex: Patcher.OverrideExisting((next) => function() {
        const persistentZIndex = this.getData().zIndex;
        if (persistentZIndex === void 0) return next.call(this);
        this.zIndex = persistentZIndex;
        if (this.canvas.selection.size === 1 && this.canvas.selection.has(this))
          this.zIndex = this.canvas.zIndexCounter + 1;
        this.nodeEl.style.zIndex = this.zIndex.toString();
      }),
      setIsEditing: Patcher.OverrideExisting((next) => function(editing, ...args) {
        const result = next.call(this, editing, ...args);
        that.plugin.app.workspace.trigger("canvas-enhance:node-editing-state-changed", this.canvas, node, editing);
        return result;
      }),
      ...typeof node.startEditing === "function" ? {
        startEditing: Patcher.OverrideExisting((next) => function(position) {
          var _a, _b;
          if (!this.isEditing && !this.canvas.readonly && ((_a = this.isEditable) == null ? void 0 : _a.call(this)))
            that.plugin.app.workspace.trigger("canvas-enhance:node-start-editing:before", this.canvas, node);
          next.call(this, position);
          if (position === void 0 && ((_b = this.isEditable) == null ? void 0 : _b.call(this)) && that.plugin.settings.getSetting("mindmapFeatureEnabled"))
            window.setTimeout(() => that.placeCaretAt(this), 0);
        })
      } : {},
      updateBreakpoint: Patcher.OverrideExisting((next) => function(breakpoint) {
        const breakpointRef = {
          value: that.plugin.settings.getSetting("bypassNativeZoomBreakpoint") ? true : breakpoint
        };
        that.plugin.app.workspace.trigger("canvas-enhance:node-breakpoint-changed", this.canvas, node, breakpointRef);
        return next.call(this, breakpointRef.value);
      }),
      getBBox: Patcher.OverrideExisting((next) => function(...args) {
        const result = next.call(this, ...args);
        that.plugin.app.workspace.trigger("canvas-enhance:node-bbox-requested", this.canvas, node, result);
        return result;
      }),
      onConnectionPointerdown: Patcher.OverrideExisting((next) => function(e, side) {
        if (typeof isTimelineAxisNode === "function" && isTimelineAxisNode(this)) {
          e && typeof e.preventDefault === "function" && e.preventDefault();
          e && typeof e.stopPropagation === "function" && e.stopPropagation();
          return;
        }
        let edgeAdded = false;
        const addEdgeEventRef = that.plugin.app.workspace.on("canvas-enhance:edge-added", (_canvas, edge) => {
          edgeAdded = true;
          that.plugin.app.workspace.trigger("canvas-enhance:edge-connection-dragging:before", this.canvas, edge, e, true, "to");
          that.plugin.app.workspace.offref(addEdgeEventRef);
          activeDocument.addEventListener("pointerup", (e2) => {
            that.plugin.app.workspace.trigger("canvas-enhance:edge-connection-dragging:after", this.canvas, edge, e2, true, "to");
          }, { once: true });
        });
        activeDocument.addEventListener("pointerup", () => {
          window.setTimeout(() => {
            if (!edgeAdded) that.plugin.app.workspace.offref(addEdgeEventRef);
          }, 0);
        }, { once: true });
        const result = next.call(this, e, side);
        return result;
      }),
      // File nodes
      setFile: (next) => function(...args) {
        const result = next.call(this, ...args);
        that.plugin.app.workspace.trigger("canvas-enhance:node-changed", this.canvas, this);
        return result;
      },
      setFilePath: (next) => function(...args) {
        const result = next.call(this, ...args);
        that.plugin.app.workspace.trigger("canvas-enhance:node-changed", this.canvas, this);
        return result;
      }
    }, false, uninstallers, false);
    if (uninstallers[0]) this.elementUninstallers.set(node, uninstallers[0]);
    this.runAfterInitialized(node, () => {
      this.plugin.app.workspace.trigger("canvas-enhance:node-added", node.canvas, node);
      this.plugin.app.workspace.trigger("canvas-enhance:node-changed", node.canvas, node);
    });
  }
  patchEdge(edge) {
    const that = this;
    const uninstallers = [];
    Patcher.patch(this.plugin, edge, {
      setData: Patcher.OverrideExisting((next) => function(data, addHistory) {
        const unchanged = JSON.stringify(this.getData()) === JSON.stringify(data);
        const result = next.call(this, data);
        if (!unchanged && this.initialized && !this.isDirty) {
          this.isDirty = true;
          that.plugin.app.workspace.trigger("canvas-enhance:edge-changed", this.canvas, this);
          delete this.isDirty;
        }
        if (this.initialized && !unchanged) {
          this.canvas.data = this.canvas.getData();
          this.canvas.view.requestSave();
        }
        if (addHistory && !unchanged) this.canvas.pushHistory(this.canvas.getData());
        return result;
      }),
      render: Patcher.OverrideExisting((next) => function(...args) {
        const result = next.call(this, ...args);
        applyDynamicHorizontalEdgePath(this, that.plugin);
        applyEdgeArrowDirection(this, that.plugin);
        that.plugin.app.workspace.trigger("canvas-enhance:edge-changed", this.canvas, this);
        return result;
      }),
      ...typeof edge.updatePath === "function" ? {
        updatePath: Patcher.OverrideExisting((next) => function(...args) {
          const result = next.call(this, ...args);
          applyDynamicHorizontalEdgePath(this, that.plugin);
          applyEdgeArrowDirection(this, that.plugin);
          return result;
        })
      } : {},
      getCenter: Patcher.OverrideExisting((next) => function(...args) {
        const result = next.call(this, ...args);
        that.plugin.app.workspace.trigger("canvas-enhance:edge-center-requested", this.canvas, this, result);
        return result;
      }),
      onConnectionPointerdown: Patcher.OverrideExisting((next) => function(e) {
        const cancelRef = { value: false };
        that.plugin.app.workspace.trigger("canvas-enhance:edge-connection-try-dragging:before", this.canvas, this, e, cancelRef);
        if (cancelRef.value) return;
        const previousEnds = { from: this.from, to: this.to };
        const result = next.call(this, e);
        const eventPos = this.canvas.posFromEvt(e);
        const fromPos = BBoxHelper.getCenterOfBBoxSide(this.from.node.getBBox(), this.from.side);
        const toPos = BBoxHelper.getCenterOfBBoxSide(this.to.node.getBBox(), this.to.side);
        const draggingSide = Math.hypot(eventPos.x - fromPos.x, eventPos.y - fromPos.y) > Math.hypot(eventPos.x - toPos.x, eventPos.y - toPos.y) ? "to" : "from";
        that.plugin.app.workspace.trigger("canvas-enhance:edge-connection-dragging:before", this.canvas, this, e, false, draggingSide, previousEnds);
        activeDocument.addEventListener("pointerup", (e2) => {
          that.plugin.app.workspace.trigger("canvas-enhance:edge-connection-dragging:after", this.canvas, this, e2, false, draggingSide, previousEnds);
        }, { once: true });
        return result;
      })
    }, false, uninstallers, false);
    if (uninstallers[0]) this.elementUninstallers.set(edge, uninstallers[0]);
    this.runAfterInitialized(edge, () => {
      this.plugin.app.workspace.trigger("canvas-enhance:edge-added", edge.canvas, edge);
    });
  }
  runAfterInitialized(canvasElement, onReady) {
    if (canvasElement.initialized) {
      onReady();
      return;
    }
    const that = this;
    const uninstall = around(canvasElement, {
      initialize: (next) => function(...args) {
        const result = next.call(this, ...args);
        onReady();
        uninstall();
        that.pendingInitUninstallers.delete(canvasElement);
        return result;
      }
    });
    that.pendingInitUninstallers.set(canvasElement, uninstall);
  }
};