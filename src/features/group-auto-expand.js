// src/features/group-auto-expand.js
// Regular Canvas Group Auto-Expand Extension for ThoughtNote Canvas

var GROUP_AUTO_EXPAND_DEFAULT_PADDING = 24;
var GROUP_AUTO_EXPAND_MIN_PADDING = 8;
var GROUP_AUTO_EXPAND_MAX_PADDING = 80;
var GROUP_AUTO_EXPAND_DEBOUNCE_MS = 50;

function isNodeInsideGroupForAutoExpand(nodeRect, groupRect, wasMember) {
  if (!nodeRect || !groupRect) return false;
  const nx = Number(nodeRect.x);
  const ny = Number(nodeRect.y);
  const nw = Number(nodeRect.width);
  const nh = Number(nodeRect.height);
  const gx = Number(groupRect.x);
  const gy = Number(groupRect.y);
  const gw = Number(groupRect.width);
  const gh = Number(groupRect.height);
  if (
    !Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nw) || !Number.isFinite(nh) ||
    !Number.isFinite(gx) || !Number.isFinite(gy) || !Number.isFinite(gw) || !Number.isFinite(gh) ||
    nw <= 0 || nh <= 0 || gw <= 0 || gh <= 0
  ) {
    return false;
  }

  const interW = Math.max(0, Math.min(nx + nw, gx + gw) - Math.max(nx, gx));
  const interH = Math.max(0, Math.min(ny + nh, gy + gh) - Math.max(ny, gy));
  const interArea = interW * interH;

  if (wasMember) {
    return interArea > 0;
  }

  const overlapRatio = interArea / Math.max(1, nw * nh);
  const cx = nx + nw / 2;
  const cy = ny + nh / 2;
  const centerInside = cx >= gx && cx <= gx + gw && cy >= gy && cy <= gy + gh;
  return centerInside || overlapRatio >= 0.25;
}

function computeGroupAutoExpandBounds(groupRect, childRects, padding, options) {
  const pad = Number.isFinite(Number(padding)) ? Math.max(0, Number(padding)) : GROUP_AUTO_EXPAND_DEFAULT_PADDING;
  const allowShrink = Boolean(options && options.allowShrink);
  const gx = Number(groupRect && groupRect.x);
  const gy = Number(groupRect && groupRect.y);
  const gw = Number(groupRect && groupRect.width);
  const gh = Number(groupRect && groupRect.height);
  if (!Number.isFinite(gx) || !Number.isFinite(gy) || !Number.isFinite(gw) || !Number.isFinite(gh)) {
    return { x: 0, y: 0, width: 0, height: 0, changed: false };
  }

  let validCount = 0;
  let childMinX = Infinity;
  let childMinY = Infinity;
  let childMaxX = -Infinity;
  let childMaxY = -Infinity;

  if (Array.isArray(childRects)) {
    for (const child of childRects) {
      if (!child) continue;
      const cx = Number(child.x);
      const cy = Number(child.y);
      const cw = Number(child.width);
      const ch = Number(child.height);
      if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(cw) || !Number.isFinite(ch)) continue;
      validCount++;
      if (cx - pad < childMinX) childMinX = cx - pad;
      if (cy - pad < childMinY) childMinY = cy - pad;
      if (cx + cw + pad > childMaxX) childMaxX = cx + cw + pad;
      if (cy + ch + pad > childMaxY) childMaxY = cy + ch + pad;
    }
  }

  if (validCount === 0) {
    return {
      x: Math.round(gx),
      y: Math.round(gy),
      width: Math.round(gw),
      height: Math.round(gh),
      changed: false
    };
  }

  const minX = allowShrink ? childMinX : Math.min(gx, childMinX);
  const minY = allowShrink ? childMinY : Math.min(gy, childMinY);
  const maxX = allowShrink ? childMaxX : Math.max(gx + gw, childMaxX);
  const maxY = allowShrink ? childMaxY : Math.max(gy + gh, childMaxY);

  const nextX = Math.round(minX);
  const nextY = Math.round(minY);
  const nextMaxX = Math.round(maxX);
  const nextMaxY = Math.round(maxY);
  const nextW = Math.max(1, nextMaxX - nextX);
  const nextH = Math.max(1, nextMaxY - nextY);

  const changed =
    Math.abs(nextX - gx) >= 1 ||
    Math.abs(nextY - gy) >= 1 ||
    Math.abs(nextW - gw) >= 1 ||
    Math.abs(nextH - gh) >= 1;

  if (!changed) {
    return {
      x: Math.round(gx),
      y: Math.round(gy),
      width: Math.round(gw),
      height: Math.round(gh),
      changed: false
    };
  }

  return {
    x: nextX,
    y: nextY,
    width: nextW,
    height: nextH,
    changed: true
  };
}

var GroupAutoExpandCanvasExtension = class extends CanvasExtension {
  constructor() {
    super(...arguments);
    this.membershipByCanvas = /* @__PURE__ */ new WeakMap();
    this.dragStateByCanvas = /* @__PURE__ */ new WeakMap();
    this.debounceTimers = /* @__PURE__ */ new Map();
    this.isExpanding = false;
  }

  isEnabled() {
    return true;
  }

  isAutoExpandEnabled() {
    var _a, _b;
    return Boolean((_b = (_a = this.plugin) == null ? void 0 : _a.settings) == null ? void 0 : _b.getSetting("groupAutoExpandEnabled"));
  }

  isAutoShrinkEnabled() {
    var _a, _b;
    const value = (_b = (_a = this.plugin) == null ? void 0 : _a.settings) == null ? void 0 : _b.getSetting("groupAutoShrinkEnabled");
    return value === void 0 ? true : Boolean(value);
  }

  getPadding() {
    var _a, _b;
    const raw = Number((_b = (_a = this.plugin) == null ? void 0 : _a.settings) == null ? void 0 : _b.getSetting("groupAutoExpandPadding"));
    if (!Number.isFinite(raw)) return GROUP_AUTO_EXPAND_DEFAULT_PADDING;
    return Math.max(GROUP_AUTO_EXPAND_MIN_PADDING, Math.min(GROUP_AUTO_EXPAND_MAX_PADDING, raw));
  }

  isTimelineAxis(node, data) {
    if (typeof isTimelineAxisNode === "function") return isTimelineAxisNode(node);
    const d = data || (node && typeof node.getData === "function" ? node.getData() : null);
    return Boolean(d && d.ceTimeline && d.ceTimeline.role === "axis");
  }

  isTimelineSlot(node, data) {
    if (typeof isTimelineSlotNode === "function") return isTimelineSlotNode(node);
    const d = data || (node && typeof node.getData === "function" ? node.getData() : null);
    return Boolean(d && d.ceTimeline && d.ceTimeline.role === "slot");
  }

  getNodeRect(node, data) {
    if (!node) return null;
    const d = data || (typeof node.getData === "function" ? node.getData() : null);
    const x = Number.isFinite(node.x) ? node.x : Number(d && d.x);
    const y = Number.isFinite(node.y) ? node.y : Number(d && d.y);
    const width = Number.isFinite(node.width) ? node.width : Number(d && d.width);
    const height = Number.isFinite(node.height) ? node.height : Number(d && d.height);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(width) || !Number.isFinite(height)) return null;
    return { x, y, width, height };
  }

  clearDebounce(canvas) {
    const entry = this.debounceTimers.get(canvas);
    if (entry !== void 0) {
      clearTimeout(entry.timer);
      this.debounceTimers.delete(canvas);
    }
  }

  scheduleExpand(canvas, options) {
    if (!canvas || canvas._ceApplyingHistory || canvas.readonly || canvas.isDragging || this.isExpanding || !this.isAutoExpandEnabled()) return;
    const prev = this.debounceTimers.get(canvas);
    const requestedShrink = options && typeof options.allowShrink === "boolean"
      ? options.allowShrink
      : this.isAutoShrinkEnabled();
    const mergedAllowShrink = Boolean((prev && prev.allowShrink) || requestedShrink);
    if (prev !== void 0) {
      clearTimeout(prev.timer);
    }
    const timer = setTimeout(() => {
      this.debounceTimers.delete(canvas);
      this.expandCanvas(canvas, { allowShrink: mergedAllowShrink });
    }, GROUP_AUTO_EXPAND_DEBOUNCE_MS);
    this.debounceTimers.set(canvas, { timer, allowShrink: mergedAllowShrink });
  }

  snapshotMembership(canvas, mergeWithPrev) {
    if (!canvas || !canvas.nodes || typeof canvas.nodes.values !== "function") return;
    const allNodes = [...canvas.nodes.values()];
    const dataMap = new Map();
    const rectMap = new Map();
    const areaMap = new Map();
    for (const node of allNodes) {
      if (!node || typeof node.getData !== "function") continue;
      const data = node.getData();
      if (!data) continue;
      const rect = this.getNodeRect(node, data);
      if (!rect) continue;
      dataMap.set(node.id, data);
      rectMap.set(node.id, rect);
      areaMap.set(node.id, rect.width * rect.height);
    }

    const eligibleGroups = [];
    for (const node of allNodes) {
      const data = dataMap.get(node.id);
      if (!data || data.type !== "group" || data.collapsed === true) continue;
      if (this.isTimelineSlot(node, data)) continue;
      const rect = rectMap.get(node.id);
      if (!rect) continue;
      eligibleGroups.push({ node, data, rect, area: areaMap.get(node.id) });
    }

    eligibleGroups.sort((a, b) => a.area - b.area);

    const prevMap = mergeWithPrev ? (this.membershipByCanvas.get(canvas) || null) : null;
    const nextMap = new Map();

    for (const entry of eligibleGroups) {
      const group = entry.node;
      const groupRect = entry.rect;
      const groupArea = entry.area;
      const prevMembers = prevMap ? prevMap.get(group.id) : null;
      const members = new Set();

      for (const candidate of allNodes) {
        if (!candidate || candidate.id === group.id) continue;
        const candData = dataMap.get(candidate.id);
        const candRect = rectMap.get(candidate.id);
        if (!candData || !candRect) continue;
        if (this.isTimelineAxis(candidate, candData) || this.isTimelineSlot(candidate, candData)) continue;

        const wasMember = Boolean(prevMembers && prevMembers.has(candidate.id));
        if (candData.type === "group") {
          const candMembers = nextMap.get(candidate.id);
          if (candMembers && candMembers.has(group.id)) continue;
          const candArea = areaMap.get(candidate.id);
          if (!wasMember && candArea >= groupArea) continue;
        }

        if (isNodeInsideGroupForAutoExpand(candRect, groupRect, wasMember)) {
          members.add(candidate.id);
        }
      }

      nextMap.set(group.id, members);
    }

    this.membershipByCanvas.set(canvas, nextMap);
  }

  recordDragStart(canvas) {
    if (!canvas) return;
    this.snapshotMembership(canvas, true);
    let selectedNonGroup = false;
    let selectedGroup = false;
    if (canvas.selection && typeof canvas.selection[Symbol.iterator] === "function") {
      for (const item of canvas.selection) {
        if (!item || typeof item.getData !== "function") continue;
        const data = item.getData();
        if (!data) continue;
        if (data.type === "group") selectedGroup = true;
        else selectedNonGroup = true;
      }
    }
    this.dragStateByCanvas.set(canvas, {
      selectedNonGroup,
      selectedGroup,
      movedNonGroup: false,
      movedGroup: false
    });
  }

  recordNodeMoved(canvas, node) {
    if (!canvas || !node || typeof node.getData !== "function") return;
    const state = this.dragStateByCanvas.get(canvas);
    if (!state) return;
    const data = node.getData();
    if (!data) return;
    if (data.type === "group") state.movedGroup = true;
    else state.movedNonGroup = true;
  }

  onDragEnd(canvas) {
    if (!canvas) return;
    const state = this.dragStateByCanvas.get(canvas);
    this.dragStateByCanvas.delete(canvas);
    if (!this.isAutoExpandEnabled() || canvas.readonly) return;

    const onlyGroupDragged = state
      ? (state.selectedGroup && !state.selectedNonGroup) || (!state.selectedNonGroup && !state.movedNonGroup && state.movedGroup)
      : false;

    if (onlyGroupDragged) {
      // User manually dragged or resized a group: refresh membership without fighting them.
      this.snapshotMembership(canvas, false);
      return;
    }

    if (!state || state.selectedNonGroup || state.movedNonGroup) {
      this.scheduleExpand(canvas, { allowShrink: this.isAutoShrinkEnabled() });
    } else {
      this.snapshotMembership(canvas, false);
    }
  }

  expandCanvas(canvas, options) {
    const force = Boolean(options && options.force);
    const allowShrink = options && typeof options.allowShrink === "boolean"
      ? options.allowShrink
      : this.isAutoShrinkEnabled();
    if (!canvas || canvas._ceApplyingHistory || canvas.readonly || canvas.isDragging || this.isExpanding) return 0;
    if (!force && !this.isAutoExpandEnabled()) return 0;
    if (!canvas.nodes || typeof canvas.nodes.values !== "function") return 0;

    const padding = this.getPadding();
    const allNodes = [...canvas.nodes.values()];
    const dataMap = new Map();
    const rectMap = new Map();
    const origAreaMap = new Map();

    for (const node of allNodes) {
      if (!node || typeof node.getData !== "function") continue;
      const data = node.getData();
      if (!data) continue;
      const rect = this.getNodeRect(node, data);
      if (!rect) continue;
      dataMap.set(node.id, data);
      rectMap.set(node.id, rect);
      origAreaMap.set(node.id, rect.width * rect.height);
    }

    const eligibleGroups = [];
    for (const node of allNodes) {
      const data = dataMap.get(node.id);
      if (!data || data.type !== "group" || data.collapsed === true) continue;
      if (this.isTimelineSlot(node, data)) continue;
      const rect = rectMap.get(node.id);
      if (!rect) continue;
      eligibleGroups.push({ node, data, origArea: origAreaMap.get(node.id) });
    }

    if (eligibleGroups.length === 0) {
      this.membershipByCanvas.set(canvas, new Map());
      return 0;
    }

    // Innermost (smallest area) groups expand first so outer groups wrap their updated bounds.
    eligibleGroups.sort((a, b) => a.origArea - b.origArea);

    const prevMembership = this.membershipByCanvas.get(canvas) || new Map();
    const nextMembership = new Map();
    let expandedCount = 0;

    this.isExpanding = true;
    try {
      for (const entry of eligibleGroups) {
        const group = entry.node;
        const groupData = dataMap.get(group.id);
        const groupRect = rectMap.get(group.id);
        const groupOrigArea = entry.origArea;
        const prevMembers = prevMembership.get(group.id) || null;
        const currentMembers = new Set();
        const childRects = [];

        for (const candidate of allNodes) {
          if (!candidate || candidate.id === group.id) continue;
          const candData = dataMap.get(candidate.id);
          const candRect = rectMap.get(candidate.id);
          if (!candData || !candRect) continue;
          if (this.isTimelineAxis(candidate, candData) || this.isTimelineSlot(candidate, candData)) continue;

          const wasMember = Boolean(prevMembers && prevMembers.has(candidate.id));

          if (candData.type === "group") {
            const candMembers = nextMembership.get(candidate.id);
            if (candMembers && candMembers.has(group.id)) continue;
            const candOrigArea = origAreaMap.get(candidate.id);
            if (!wasMember && candOrigArea >= groupOrigArea) continue;
          }

          if (isNodeInsideGroupForAutoExpand(candRect, groupRect, wasMember)) {
            currentMembers.add(candidate.id);
            childRects.push(candRect);
          }
        }

        nextMembership.set(group.id, currentMembers);

        if (childRects.length > 0) {
          const nextBounds = computeGroupAutoExpandBounds(groupRect, childRects, padding, { allowShrink });
          if (nextBounds.changed) {
            const updatedData = {
              ...groupData,
              x: nextBounds.x,
              y: nextBounds.y,
              width: nextBounds.width,
              height: nextBounds.height
            };
            group.setData(updatedData);
            dataMap.set(group.id, updatedData);
            rectMap.set(group.id, {
              x: nextBounds.x,
              y: nextBounds.y,
              width: nextBounds.width,
              height: nextBounds.height
            });
            expandedCount++;
          }
        }
      }
    } finally {
      this.isExpanding = false;
    }

    this.membershipByCanvas.set(canvas, nextMembership);
    if (expandedCount > 0 && typeof canvas.requestSave === "function") {
      canvas.requestSave();
    }
    return expandedCount;
  }

  init() {
    const workspace = this.plugin.app.workspace;

    this.plugin.registerEvent(workspace.on(
      "canvas-enhance:data-loaded:after",
      (canvas) => {
        if (canvas && canvas._ceApplyingHistory) {
          this.clearDebounce(canvas);
          this.snapshotMembership(canvas, false);
          return;
        }
        this.snapshotMembership(canvas, false);
        this.scheduleExpand(canvas, { allowShrink: false });
      }
    ));

    const onHistoryRestored = (canvas) => {
      if (!canvas) return;
      this.clearDebounce(canvas);
      this.dragStateByCanvas.delete(canvas);
      this.snapshotMembership(canvas, false);
    };
    this.plugin.registerEvent(workspace.on("canvas-enhance:undo", onHistoryRestored));
    this.plugin.registerEvent(workspace.on("canvas-enhance:redo", onHistoryRestored));

    this.plugin.registerEvent(workspace.on(
      "canvas-enhance:node-resized",
      (canvas, node) => {
        if (this.isExpanding || !canvas || canvas._ceApplyingHistory || !node || typeof node.getData !== "function") return;
        const data = node.getData();
        if (!data) return;
        if (data.type === "group") {
          this.snapshotMembership(canvas, false);
          return;
        }
        if (this.isTimelineAxis(node, data)) return;
        this.scheduleExpand(canvas, { allowShrink: this.isAutoShrinkEnabled() });
      }
    ));

    this.plugin.registerEvent(workspace.on(
      "canvas-enhance:node-text-content-changed",
      (canvas, node) => {
        if (this.isExpanding || !canvas || canvas._ceApplyingHistory || !node || typeof node.getData !== "function") return;
        const data = node.getData();
        if (!data || data.type === "group" || this.isTimelineAxis(node, data)) return;
        this.scheduleExpand(canvas, { allowShrink: this.isAutoShrinkEnabled() });
      }
    ));

    this.plugin.registerEvent(workspace.on(
      "canvas-enhance:node-editing-state-changed",
      (canvas, node, editing) => {
        if (editing || this.isExpanding || !canvas || canvas._ceApplyingHistory || !node || typeof node.getData !== "function") return;
        const data = node.getData();
        if (!data || data.type === "group" || this.isTimelineAxis(node, data)) return;
        this.scheduleExpand(canvas, { allowShrink: this.isAutoShrinkEnabled() });
      }
    ));

    this.plugin.registerEvent(workspace.on(
      "canvas-enhance:node-changed",
      (canvas, node) => {
        if (this.isExpanding || !canvas || canvas._ceApplyingHistory || !node || typeof node.getData !== "function") return;
        const data = node.getData();
        if (!data || data.type === "group" || this.isTimelineAxis(node, data)) return;
        this.scheduleExpand(canvas, { allowShrink: this.isAutoShrinkEnabled() });
      }
    ));

    this.plugin.registerEvent(workspace.on(
      "canvas-enhance:node-removed",
      (canvas, node) => {
        if (this.isExpanding || !canvas || canvas._ceApplyingHistory || !node || typeof node.getData !== "function") return;
        const data = node.getData();
        if (!data || this.isTimelineAxis(node, data) || this.isTimelineSlot(node, data)) return;
        this.scheduleExpand(canvas, { allowShrink: this.isAutoShrinkEnabled() });
      }
    ));

    this.plugin.registerEvent(workspace.on(
      "canvas-enhance:node-moved",
      (canvas, node, ended) => {
        if (this.isExpanding || ended) return;
        this.recordNodeMoved(canvas, node);
      }
    ));

    this.plugin.registerEvent(workspace.on(
      "canvas-enhance:dragging-state-changed",
      (canvas, active) => {
        if (this.isExpanding) return;
        if (active) {
          this.clearDebounce(canvas);
          this.recordDragStart(canvas);
        } else {
          this.onDragEnd(canvas);
        }
      }
    ));

    this.plugin.registerEvent(workspace.on(
      "canvas-enhance:settings-changed",
      () => {
        if (!this.isAutoExpandEnabled()) {
          for (const canvas of this.debounceTimers.keys()) this.clearDebounce(canvas);
          return;
        }
        if (typeof this.plugin.getCanvases === "function") {
          for (const canvas of this.plugin.getCanvases()) {
            this.snapshotMembership(canvas, true);
          }
        }
      }
    ));

    this.plugin.registerEvent(workspace.on(
      "canvas-enhance:canvas-view-unloaded:before",
      (view) => {
        if (view && view.canvas) {
          this.clearDebounce(view.canvas);
          this.dragStateByCanvas.delete(view.canvas);
        }
      }
    ));

    this.plugin.register(() => {
      for (const entry of this.debounceTimers.values()) clearTimeout(entry.timer);
      this.debounceTimers.clear();
    });

    if (typeof this.plugin.addCommand === "function") {
      const commandName = () => {
        if (typeof t === "function") return t("cmd.groupAutoExpandAll");
        return "Group: Auto-fit all groups to content";
      };
      const checkCallback = typeof CanvasHelper !== "undefined" && typeof CanvasHelper.canvasCommand === "function"
        ? CanvasHelper.canvasCommand(
          this.plugin,
          (canvas) => !canvas.readonly,
          (canvas) => {
            this.clearDebounce(canvas);
            this.expandCanvas(canvas, { force: true, allowShrink: this.isAutoShrinkEnabled() });
          }
        )
        : (checking) => {
          const canvas = typeof this.plugin.getCurrentCanvas === "function" ? this.plugin.getCurrentCanvas() : null;
          if (!canvas || canvas.readonly) return false;
          if (!checking) {
            this.clearDebounce(canvas);
            this.expandCanvas(canvas, { force: true, allowShrink: this.isAutoShrinkEnabled() });
          }
          return true;
        };
      this.plugin.addCommand({
        id: "group-auto-expand-all",
        name: commandName,
        checkCallback
      });
    }

    if (typeof this.plugin.getCanvases === "function") {
      for (const canvas of this.plugin.getCanvases()) {
        this.snapshotMembership(canvas, false);
      }
    }
  }
};
