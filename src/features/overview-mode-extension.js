var OVERVIEW_IMAGE_EXT_RE = /\.(?:png|jpe?g|gif|webp|svg|bmp|avif|ico|tiff?|heic)$/i;
var OverviewModeCanvasExtension = class extends CanvasExtension {
  constructor() {
    super(...arguments);
    this.overlayEls = /* @__PURE__ */ new Map();
    this.contentCache = /* @__PURE__ */ new Map();
    this.activeCanvases = /* @__PURE__ */ new Set();
    this.rafIds = /* @__PURE__ */ new Map();
    this.pendingRefit = /* @__PURE__ */ new Set();
    this.pendingHandoffs = /* @__PURE__ */ new Set();
    this.reattachObservers = /* @__PURE__ */ new Map();
  }
  isEnabled() {
    return "overviewModeFeatureEnabled";
  }
  init() {
    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas-enhance:card-preview-ready",
      (_canvas, node) => {
        if (this.pendingHandoffs.has(node)) this.removeOverlay(node);
      }
    ));
    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas-enhance:viewport-changed:after",
      (canvas) => this.scheduleUpdate(canvas)
    ));
    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas-enhance:zoom-settled",
      (canvas) => this.scheduleUpdate(canvas)
    ));
    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas-enhance:data-loaded:after",
      (canvas) => {
        const existing = this.rafIds.get(canvas.wrapperEl);
        if (existing !== void 0) {
          window.cancelAnimationFrame(existing);
          this.rafIds.delete(canvas.wrapperEl);
        }
        this.update(canvas);
      }
    ));
    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas-enhance:node-rendered",
      (_canvas, node) => {
        if (this.activeCanvases.has(node.canvas.wrapperEl)) this.updateNodeOverlay(node);
      }
    ));
    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas-enhance:node-changed",
      (_canvas, node) => {
        this.contentCache.delete(node);
        if (this.activeCanvases.has(node.canvas.wrapperEl)) void this.updateNodeOverlay(node);
      }
    ));
    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas-enhance:node-text-content-changed",
      (_canvas, node) => {
        this.contentCache.delete(node);
        if (this.activeCanvases.has(node.canvas.wrapperEl)) void this.updateNodeOverlay(node);
      }
    ));
    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas-enhance:node-resized",
      (_canvas, node) => {
        if (this.activeCanvases.has(node.canvas.wrapperEl)) void this.updateNodeOverlay(node);
      }
    ));
    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas-enhance:node-editing-state-changed",
      (_canvas, node, editing) => {
        if (editing) this.removeOverlay(node);
        else if (this.activeCanvases.has(node.canvas.wrapperEl)) void this.updateNodeOverlay(node);
      }
    ));
    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas-enhance:settings-changed",
      () => {
        this.contentCache.clear();
        for (const canvas of this.plugin.getCanvases()) {
          for (const node of canvas.nodes.values()) this.removeOverlay(node);
          this.scheduleUpdate(canvas);
        }
      }
    ));
    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "css-change",
      () => {
        for (const canvas of this.plugin.getCanvases()) {
          if (!this.activeCanvases.has(canvas.wrapperEl)) continue;
          for (const node of canvas.nodes.values()) {
            const overlay = this.overlayEls.get(node);
            if (overlay) this.applyNodeColor(overlay, node.color);
          }
        }
      }
    ));
    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas-enhance:node-removed",
      (_canvas, node) => {
        this.removeOverlay(node);
        this.contentCache.delete(node);
      }
    ));
    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas-enhance:canvas-view-unloaded:before",
      (view) => this.cleanupCanvas(view.canvas)
    ));
    this.plugin.register(() => {
      for (const canvas of this.plugin.getCanvases()) this.cleanupCanvas(canvas);
    });
  }
  scheduleUpdate(canvas) {
    const wrapperEl = canvas.wrapperEl;
    const existing = this.rafIds.get(wrapperEl);
    if (existing !== void 0) window.cancelAnimationFrame(existing);
    this.rafIds.set(wrapperEl, window.requestAnimationFrame(() => {
      this.rafIds.delete(wrapperEl);
      this.update(canvas);
    }));
  }
  cleanupCanvas(canvas) {
    const wrapperEl = canvas.wrapperEl;
    const rafId = this.rafIds.get(wrapperEl);
    if (rafId !== void 0) {
      window.cancelAnimationFrame(rafId);
      this.rafIds.delete(wrapperEl);
    }
    this.activeCanvases.delete(wrapperEl);
    this.stopObservingReattaches(wrapperEl);
    wrapperEl.classList.remove("ce-overview-active");
    for (const node of canvas.nodes.values()) {
      this.removeOverlay(node);
      this.contentCache.delete(node);
    }
  }
  isTimelineAxis(node) {
    var _a, _b;
    return Boolean(node && typeof node.getData === "function" && ((_b = (_a = node.getData()) == null ? void 0 : _a.ceTimeline) == null ? void 0 : _b.role) === "axis");
  }
  isImageFileNode(nodeData) {
    return Boolean(nodeData && nodeData.type === "file" && typeof nodeData.file === "string" && OVERVIEW_IMAGE_EXT_RE.test(nodeData.file));
  }
  getZoom(canvas) {
    return Math.pow(2, canvas.tZoom);
  }
  update(canvas) {
    if (!this.plugin.settings.getSetting("overviewModeFeatureEnabled")) {
      if (this.activeCanvases.has(canvas.wrapperEl)) this.cleanupCanvas(canvas);
      canvas.wrapperEl.style.removeProperty("--ce-group-label-scale");
      return;
    }
    if (isCanvasZoomFrozen(this.plugin, canvas)) return;
    this.updateGroupLabelScale(canvas);
    const threshold = this.plugin.settings.getSetting("overviewModeZoomThreshold");
    const shouldActivate = this.getZoom(canvas) < threshold;
    const isActive = this.activeCanvases.has(canvas.wrapperEl);
    if (shouldActivate !== isActive) {
      if (shouldActivate) {
        this.activeCanvases.add(canvas.wrapperEl);
        canvas.wrapperEl.classList.add("ce-overview-active");
        this.observeReattaches(canvas);
        for (const node of this.pendingHandoffs) {
          if (node.canvas === canvas) this.pendingHandoffs.delete(node);
        }
      } else {
        this.activeCanvases.delete(canvas.wrapperEl);
        this.stopObservingReattaches(canvas.wrapperEl);
        canvas.wrapperEl.classList.remove("ce-overview-active");
        for (const node of canvas.nodes.values()) {
          if (this.overlayEls.has(node) && this.canHoldOverview(node)) this.pendingHandoffs.add(node);
          else this.removeOverlay(node);
        }
        return;
      }
    }
    if (!shouldActivate) {
      for (const node of this.pendingHandoffs) {
        if (node.canvas === canvas && !this.canHoldOverview(node)) this.removeOverlay(node);
      }
      return;
    }
    for (const node of canvas.nodes.values()) {
      if (this.isTimelineAxis(node)) {
        if (this.overlayEls.has(node)) this.removeOverlay(node);
        continue;
      }
      const overlay = this.overlayEls.get(node);
      if (!overlay || this.pendingRefit.has(node)) void this.updateNodeOverlay(node);
      else if (overlay.classList.contains("ce-overview-summary") && overlay.isConnected) {
        const text = overlay.querySelector("." + TEXT_CLASS);
        if (text) this.fitSummary(text, node);
      }
    }
  }
  canHoldOverview(node) {
    if (this.isTimelineAxis(node)) return false;
    const canvas = node.canvas;
    const settings3 = this.plugin.settings;
    const zoomSettings = settings3.getCardSizingSettings();
    const overviewOn = settings3.getSetting("overviewModeFeatureEnabled");
    const overviewThreshold = overviewOn ? settings3.getSetting("overviewModeZoomThreshold") : 0;
    const cmThreshold = overviewOn ? Math.max(overviewThreshold, settings3.getSetting("cardCodeMirrorZoomThreshold")) : 0;
    return settings3.getSetting("cardCodeMirrorPreviewEnabled") && !settings3.getSetting("canvasHtmlPreviewOnly") && (zoomSettings.bypassNativeZoomBreakpoint || canvas.tZoom > canvas.zoomBreakpoint) && (!overviewOn || 2 ** canvas.tZoom >= cmThreshold) && node.getData().type === "text" && node.nodeEl.isConnected && !node.isEditing && !node.nodeEl.classList.contains("ce-card-cm-preview-ready");
  }
  // Obsidian re-attaches culled node elements without calling render(),
  // so node-rendered never fires for them; watch the DOM to catch the re-attachment
  observeReattaches(canvas) {
    const wrapperEl = canvas.wrapperEl;
    if (this.reattachObservers.has(wrapperEl)) return;
    const observer = new MutationObserver(() => this.scheduleUpdate(canvas));
    observer.observe(wrapperEl, { childList: true, subtree: true });
    this.reattachObservers.set(wrapperEl, observer);
  }
  stopObservingReattaches(wrapperEl) {
    var _a;
    (_a = this.reattachObservers.get(wrapperEl)) == null ? void 0 : _a.disconnect();
    this.reattachObservers.delete(wrapperEl);
  }
  updateGroupLabelScale(canvas) {
    if (!this.plugin.settings.getSetting("overviewModeGroupLabelScale")) {
      canvas.wrapperEl.style.removeProperty("--ce-group-label-scale");
      return;
    }
    const zoom = this.getZoom(canvas);
    const scale = zoom < 1 ? Math.min(1 / zoom, MAX_GROUP_LABEL_SCALE) : 1;
    canvas.wrapperEl.style.setProperty("--ce-group-label-scale", `${scale}`);
  }
  updateNodeOverlay(node) {
    var _a, _b, _c;
    if (this.isTimelineAxis(node)) {
      this.removeOverlay(node);
      return;
    }
    if (node.isEditing || !node.nodeEl.isConnected) return;
    const nodeData = node.getData();
    if (nodeData.type === "group" || nodeData.type === "link") return;
    if (this.isImageFileNode(nodeData)) {
      this.removeOverlay(node);
      return;
    }
    if (nodeData.type === "text") {
      const cached = this.contentCache.get(node);
      let content;
      if (cached && !(cached instanceof Promise)) {
        content = cached;
      } else {
        const prioritize = Boolean(this.plugin.settings.getSetting("overviewModePrioritizeHighlighted"));
        content = overviewExcerptStructured((_c = (_b = nodeData.text) != null ? _b : (_a = node.child) == null ? void 0 : _a.data) != null ? _c : "", prioritize);
        this.contentCache.set(node, content);
      }
      this.applyNodeOverlay(node, content);
      return;
    }
    const pending = this.getContent(node);
    void pending.then((content) => {
      if (this.contentCache.get(node) !== pending || node.isEditing || node.canvas.nodes.get(node.id) !== node || !this.activeCanvases.has(node.canvas.wrapperEl)) return;
      this.applyNodeOverlay(node, content);
    });
  }
  applyNodeOverlay(node, content) {
    if (!content) {
      this.removeOverlay(node);
      return;
    }
    let overlay = this.overlayEls.get(node);
    if (!overlay) {
      overlay = node.nodeEl.ownerDocument.createElement("div");
      overlay.className = OVERLAY_CLASS;
      this.overlayEls.set(node, overlay);
      node.nodeEl.appendChild(overlay);
    }
    let textEl = overlay.querySelector(`.${TEXT_CLASS}`);
    if (!textEl) {
      textEl = node.nodeEl.ownerDocument.createElement("div");
      textEl.className = TEXT_CLASS;
      overlay.appendChild(textEl);
    }
    this.applyNodeColor(overlay, node.color);
    overlay.classList.toggle("ce-overview-summary", content.summary);
    const nodeData = node.getData();
    const firstLineIndentOn = Boolean(nodeData && nodeData.type === "text" && nodeData.diagramLayout !== true && nodeData.firstLineIndent === true);
    const noIndentArr = firstLineIndentOn && Array.isArray(nodeData.noIndentLines) ? nodeData.noIndentLines : [];
    const noIndentSet = new Set(noIndentArr);
    overlay.classList.toggle("ce-overview-first-line-indent", firstLineIndentOn);
    if (content.summary && (content.hasHeadings || firstLineIndentOn) && Array.isArray(content.items)) {
      textEl.classList.add("ce-overview-structured");
      const fullSig = (firstLineIndentOn ? "i:" + noIndentArr.join(",") : "p") + "\u0001" + content.sig;
      if (textEl.dataset.ceOverviewSig !== fullSig) {
        const doc = textEl.ownerDocument;
        const frag = doc.createDocumentFragment();
        for (const item of content.items) {
          const lineEl = doc.createElement("div");
          if (item.level >= 1 && item.level <= 3) {
            lineEl.className = "ce-overview-line ce-overview-heading ce-overview-h" + item.level;
            lineEl.textContent = item.text;
          } else if (!item.text.length) {
            lineEl.className = "ce-overview-line ce-overview-blank";
          } else {
            const skipIndent = Boolean(item.noIndent || noIndentSet.has(item.lineNo));
            lineEl.className = skipIndent ? "ce-overview-line ce-overview-body ce-overview-no-indent" : "ce-overview-line ce-overview-body";
            lineEl.textContent = item.text;
          }
          frag.appendChild(lineEl);
        }
        textEl.replaceChildren(frag);
        textEl.dataset.ceOverviewSig = fullSig;
      }
    } else {
      textEl.classList.remove("ce-overview-structured");
      delete textEl.dataset.ceOverviewSig;
      if (textEl.textContent !== content.text) textEl.textContent = content.text;
    }
    if (content.summary) this.fitSummary(textEl, node);
    else this.fitText(textEl, node);
  }
  applyNodeColor(overlay, color) {
    var _a;
    if (!color) {
      overlay.classList.remove("ce-overview-colored");
      overlay.style.removeProperty("--ce-overview-node-color");
      return;
    }
    const colorValue = /^[1-6]$/.test(color) ? `var(--canvas-color-${color})` : color;
    const isDark = Boolean((_a = overlay.ownerDocument.body) == null ? void 0 : _a.classList.contains("theme-dark"));
    if (isDark && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(colorValue.trim())) {
      const hex = colorValue.trim().slice(1);
      const full = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex;
      const r = parseInt(full.slice(0, 2), 16) / 255;
      const g = parseInt(full.slice(2, 4), 16) / 255;
      const b = parseInt(full.slice(4, 6), 16) / 255;
      const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (luminance < 0.08) {
        overlay.classList.remove("ce-overview-colored");
        overlay.style.removeProperty("--ce-overview-node-color");
        return;
      }
      if (luminance < 0.22) {
        overlay.style.setProperty("--ce-overview-node-color", `color-mix(in srgb, ${colorValue} 45%, var(--text-normal))`);
        overlay.classList.add("ce-overview-colored");
        return;
      }
    }
    overlay.style.setProperty("--ce-overview-node-color", colorValue);
    overlay.classList.add("ce-overview-colored");
  }
  getContent(node) {
    const cached = this.contentCache.get(node);
    if (cached) return cached;
    const pending = this.readContent(node);
    this.contentCache.set(node, pending);
    return pending;
  }
  async readContent(node) {
    var _a, _b, _c, _d, _e, _f;
    if (this.isTimelineAxis(node)) return null;
    const data = node.getData();
    const prioritize = Boolean(this.plugin.settings.getSetting("overviewModePrioritizeHighlighted"));
    if (data.type === "text") {
      return overviewExcerptStructured((_c = (_b = data.text) != null ? _b : (_a = node.child) == null ? void 0 : _a.data) != null ? _c : "", prioritize);
    }
    if (data.type !== "file") return null;
    if (this.isImageFileNode(data)) return null;
    const path = data.file;
    const name = (_f = (_d = node.file) == null ? void 0 : _d.basename) != null ? _f : (_e = path == null ? void 0 : path.split("/").pop()) == null ? void 0 : _e.replace(/\.\w+$/, "");
    if (node.file && (path == null ? void 0 : path.toLowerCase().endsWith(".md")) && this.plugin.settings.getSetting("overviewModeFileNodeTitle") === "first-line") {
      try {
        const structured = overviewExcerptStructured(await this.plugin.app.vault.cachedRead(node.file), prioritize);
        if (structured) return structured;
      } catch (e) {
      }
    }
    return name ? { text: name, summary: false } : null;
  }
  fitSummary(text, node) {
    var _a;
    const padding = Math.min(CARD_PADDING, Math.floor(Math.min(node.width, node.height) / 8));
    const size = getOverviewSummarySize(
      node.width - 2 * padding,
      node.height - 2 * padding,
      this.getZoom(node.canvas),
      this.plugin.settings.getSetting("overviewModeMaxFontSize"),
      this.plugin.settings.getSetting("overviewModeScreenFontSize")
    );
    const font = size.fontSize + "px";
    if (text.style.fontSize !== font) text.style.fontSize = font;
    text.style.setProperty("--ce-line-clamp", String(size.lines));
    (_a = text.parentElement) == null ? void 0 : _a.style.setProperty("--ce-overview-padding", padding + "px");
    text.style.removeProperty("width");
    text.classList.toggle("ce-overview-clamped", !text.classList.contains("ce-overview-structured"));
  }
  fitText(textEl, node) {
    var _a;
    if (!node.nodeEl.isConnected) {
      this.pendingRefit.add(node);
      return;
    }
    this.pendingRefit.delete(node);
    (_a = textEl.parentElement) == null ? void 0 : _a.style.removeProperty("--ce-overview-padding");
    const availW = node.width - CARD_PADDING * 2;
    const availH = node.height - CARD_PADDING * 2;
    if (availW <= 0 || availH <= 0) return;
    textEl.style.width = `${availW}px`;
    const maxFontSize = this.plugin.settings.getSetting("overviewModeMaxFontSize");
    let lo = MIN_FONT_SIZE2;
    let hi = Math.min(Math.max(availW, availH), maxFontSize);
    if (hi < lo) lo = hi;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      textEl.style.fontSize = `${mid}px`;
      if (textEl.scrollHeight <= availH) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    textEl.style.fontSize = `${lo}px`;
    if (textEl.scrollHeight > availH) {
      const lineHeight = lo * 1.15;
      const maxLines = Math.max(1, Math.floor(availH / lineHeight));
      textEl.style.setProperty("--ce-line-clamp", `${maxLines}`);
      textEl.classList.add("ce-overview-clamped");
    } else {
      textEl.classList.remove("ce-overview-clamped");
      textEl.style.removeProperty("--ce-line-clamp");
    }
  }
  removeOverlay(node) {
    const overlay = this.overlayEls.get(node);
    if (overlay) {
      overlay.remove();
      this.overlayEls.delete(node);
    }
    this.pendingRefit.delete(node);
    this.pendingHandoffs.delete(node);
  }
};