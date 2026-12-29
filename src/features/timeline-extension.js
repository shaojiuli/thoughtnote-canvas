// src/features/timeline-extension.js
// Novel / Event Timeline Canvas Extension for ThoughtNote Canvas

var TIMELINE_AXIS_THICKNESS_V = 148;
var TIMELINE_AXIS_THICKNESS_H = 92;
var TIMELINE_MIN_AXIS_LENGTH = 360;
var TIMELINE_START_PADDING = 44;
var TIMELINE_TAIL_PADDING = 72;
var TIMELINE_DOT_ANCHOR_OFFSET = 22;
var TIMELINE_DROP_HIT_MARGIN = 24;
var TIMELINE_CARD_STACK_GAP = 12;

function padTimelineNum(n, len) {
  const s = String(Math.abs(Math.trunc(n)));
  return s.length >= len ? s : "0".repeat(len - s.length) + s;
}

function parseTimelineDateLabel(label) {
  const raw = String(label == null ? "" : label).trim();
  if (!raw) return { kind: "plain", raw: "" };

  let m = /^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})$/.exec(raw);
  if (m) {
    return {
      kind: "ymd",
      sep: m[2],
      year: Number(m[1]),
      month: Number(m[3]),
      day: Number(m[4]),
      padMonth: m[3].length >= 2,
      padDay: m[4].length >= 2
    };
  }

  m = /^(\d{4})\u5E74(\d{1,2})\u6708(\d{1,2})\u65E5?$/.exec(raw);
  if (m) {
    return {
      kind: "ymd-zh",
      year: Number(m[1]),
      month: Number(m[2]),
      day: Number(m[3]),
      hasRi: raw.endsWith("\u65E5")
    };
  }

  m = /^(\d{1,2})([-/.])(\d{1,2})$/.exec(raw);
  if (m) {
    return {
      kind: "md",
      sep: m[2],
      year: 2026,
      month: Number(m[1]),
      day: Number(m[3]),
      padMonth: m[1].length >= 2,
      padDay: m[3].length >= 2
    };
  }

  m = /^(\d{1,2})\u6708(\d{1,2})\u65E5?$/.exec(raw);
  if (m) {
    return {
      kind: "md-zh",
      year: 2026,
      month: Number(m[1]),
      day: Number(m[2]),
      hasRi: raw.endsWith("\u65E5")
    };
  }

  m = /^(.*?)(\d+)([^\d]*)$/.exec(raw);
  if (m) {
    return {
      kind: "numeric",
      prefix: m[1],
      value: Number(m[2]),
      padLen: m[2].length > 1 && m[2].startsWith("0") ? m[2].length : 0,
      suffix: m[3]
    };
  }

  return { kind: "plain", raw };
}

function formatTimelineParsedDate(parsed) {
  if (!parsed) return "";
  if (parsed.kind === "ymd") {
    const mm = parsed.padMonth ? padTimelineNum(parsed.month, 2) : String(parsed.month);
    const dd = parsed.padDay ? padTimelineNum(parsed.day, 2) : String(parsed.day);
    return `${padTimelineNum(parsed.year, 4)}${parsed.sep}${mm}${parsed.sep}${dd}`;
  }
  if (parsed.kind === "ymd-zh") {
    return `${parsed.year}\u5E74${parsed.month}\u6708${parsed.day}${parsed.hasRi ? "\u65E5" : ""}`;
  }
  if (parsed.kind === "md") {
    const mm = parsed.padMonth ? padTimelineNum(parsed.month, 2) : String(parsed.month);
    const dd = parsed.padDay ? padTimelineNum(parsed.day, 2) : String(parsed.day);
    return `${mm}${parsed.sep}${dd}`;
  }
  if (parsed.kind === "md-zh") {
    return `${parsed.month}\u6708${parsed.day}${parsed.hasRi ? "\u65E5" : ""}`;
  }
  if (parsed.kind === "numeric") {
    const numStr = parsed.padLen > 0 ? padTimelineNum(parsed.value, parsed.padLen) : String(parsed.value);
    return `${parsed.prefix}${numStr}${parsed.suffix}`;
  }
  return parsed.raw || "";
}

function timelineParsedToUtcMs(parsed) {
  if (!parsed) return null;
  if (parsed.kind === "ymd" || parsed.kind === "ymd-zh" || parsed.kind === "md" || parsed.kind === "md-zh") {
    return Date.UTC(parsed.year, parsed.month - 1, parsed.day);
  }
  return null;
}

function addTimelineDateStep(baseLabel, stepCount, stepUnit, multiplier) {
  const mult = multiplier == null ? 1 : multiplier;
  const count = Number(stepCount);
  const delta = (Number.isFinite(count) && count !== 0 ? count : 1) * mult;
  const unit = stepUnit || "day";
  const parsed = parseTimelineDateLabel(baseLabel);

  if (parsed.kind === "ymd" || parsed.kind === "ymd-zh" || parsed.kind === "md" || parsed.kind === "md-zh") {
    const dt = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day));
    if (unit === "year") {
      dt.setUTCFullYear(dt.getUTCFullYear() + delta);
    } else if (unit === "month") {
      const targetMonth = dt.getUTCMonth() + delta;
      const origDay = dt.getUTCDate();
      dt.setUTCDate(1);
      dt.setUTCMonth(targetMonth);
      const maxDay = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
      dt.setUTCDate(Math.min(origDay, maxDay));
    } else if (unit === "week") {
      dt.setUTCDate(dt.getUTCDate() + delta * 7);
    } else {
      dt.setUTCDate(dt.getUTCDate() + delta);
    }
    return formatTimelineParsedDate({
      ...parsed,
      year: dt.getUTCFullYear(),
      month: dt.getUTCMonth() + 1,
      day: dt.getUTCDate()
    });
  }

  if (parsed.kind === "numeric") {
    return formatTimelineParsedDate({
      ...parsed,
      value: parsed.value + delta
    });
  }

  return `${parsed.raw || "T"} +${delta}`;
}

function generateTimelineForwardDates(startLabel, stepCount, stepUnit, count) {
  const safeCount = Math.max(0, Math.min(200, Math.trunc(Number(count) || 0)));
  const out = [];
  for (let i = 1; i <= safeCount; i++) {
    out.push(addTimelineDateStep(startLabel, stepCount, stepUnit, i));
  }
  return out;
}

function generateTimelineRangeDates(startLabel, endLabel, stepCount, stepUnit, maxCount) {
  const cap = maxCount || 200;
  const step = Math.max(1, Math.trunc(Number(stepCount) || 1));
  const unit = stepUnit || "day";
  const pStart = parseTimelineDateLabel(startLabel);
  const pEnd = parseTimelineDateLabel(endLabel);

  const startMs = timelineParsedToUtcMs(pStart);
  const endMs = timelineParsedToUtcMs(pEnd);
  if (startMs !== null && endMs !== null) {
    const dir = endMs >= startMs ? 1 : -1;
    const out = [formatTimelineParsedDate(pStart)];
    for (let i = 1; i < cap; i++) {
      const nextLabel = addTimelineDateStep(startLabel, step * dir, unit, i);
      const nextMs = timelineParsedToUtcMs(parseTimelineDateLabel(nextLabel));
      if (nextMs === null) break;
      if ((dir > 0 && nextMs > endMs) || (dir < 0 && nextMs < endMs)) break;
      out.push(nextLabel);
      if (nextMs === endMs) break;
    }
    return out;
  }

  if (pStart.kind === "numeric" && pEnd.kind === "numeric") {
    const dir = pEnd.value >= pStart.value ? 1 : -1;
    const out = [];
    for (let i = 0; i < cap; i++) {
      const val = pStart.value + dir * step * i;
      if ((dir > 0 && val > pEnd.value) || (dir < 0 && val < pEnd.value)) break;
      out.push(formatTimelineParsedDate({ ...pStart, value: val }));
      if (val === pEnd.value) break;
    }
    return out;
  }

  return [String(startLabel || "").trim() || "2026-01-01"];
}

function inferTimelineNextDateLabel(entries, defaultStartDate, defaultStepCount, defaultStepUnit) {
  if (!Array.isArray(entries) || entries.length === 0) {
    return defaultStartDate || "2026-01-01";
  }
  const last = entries[entries.length - 1];
  if (entries.length >= 2) {
    const prev = entries[entries.length - 2];
    const pPrev = parseTimelineDateLabel(prev.label);
    const pLast = parseTimelineDateLabel(last.label);
    const msPrev = timelineParsedToUtcMs(pPrev);
    const msLast = timelineParsedToUtcMs(pLast);
    if (msPrev !== null && msLast !== null) {
      const diffDays = Math.round((msLast - msPrev) / 86400000);
      if (diffDays !== 0) {
        return addTimelineDateStep(last.label, diffDays, "day", 1);
      }
    } else if (pPrev.kind === "numeric" && pLast.kind === "numeric") {
      const diff = pLast.value - pPrev.value;
      if (diff !== 0) {
        return addTimelineDateStep(last.label, diff, "custom", 1);
      }
    }
  }
  return addTimelineDateStep(last.label, defaultStepCount || 1, defaultStepUnit || "day", 1);
}

function cloneTimelineCanvasData(data) {
  if (data == null) return data;
  try {
    return JSON.parse(JSON.stringify(data));
  } catch (_) {
    return data;
  }
}

function resolveTimelineCanvasScale(canvas) {
  if (!canvas) return 1;
  if (typeof canvas.scale === "number" && Number.isFinite(canvas.scale) && canvas.scale > 0) {
    return canvas.scale;
  }
  if (typeof canvas.tZoom === "number" && Number.isFinite(canvas.tZoom)) {
    return Math.pow(2, canvas.tZoom);
  }
  if (typeof canvas.zoom === "number" && Number.isFinite(canvas.zoom)) {
    return Math.pow(2, canvas.zoom);
  }
  return 1;
}

function resolveTimelineSlotGap(val, fallback) {
  const def = Number.isFinite(fallback) ? Math.max(0, fallback) : 6;
  if (val === "" || val === null || val === void 0) return def;
  const n = Number(val);
  return Number.isFinite(n) ? Math.max(0, n) : def;
}

function computeTimelineCascadeLayout(axisRect, meta, slotSizesById) {
  const orientation = meta.orientation === "horizontal" ? "horizontal" : "vertical";
  const minGapPx = Math.max(8, Number(meta.minGapPx) || 36);
  const slotGapFromAxis = resolveTimelineSlotGap(meta.slotGapFromAxis, 6);
  const axisCrossThickness = orientation === "vertical" ? TIMELINE_AXIS_THICKNESS_V : TIMELINE_AXIS_THICKNESS_H;
  const defaultW = Math.max(120, Number(meta.defaultSlotWidth) || 360);
  const defaultH = Math.max(60, Number(meta.defaultSlotHeight) || 140);
  const entries = Array.isArray(meta.entries) ? [...meta.entries] : [];
  entries.sort((a, b) => (Number(a.offset) || 0) - (Number(b.offset) || 0));

  let cursor = TIMELINE_START_PADDING;
  const placements = [];

  for (const entry of entries) {
    const measured = slotSizesById && entry.slotNodeId ? slotSizesById[entry.slotNodeId] : null;
    const slotWidth = Math.max(defaultW, measured && Number.isFinite(measured.width) ? measured.width : defaultW);
    const slotHeight = Math.max(defaultH, measured && Number.isFinite(measured.height) ? measured.height : defaultH);
    const desired = Math.max(TIMELINE_START_PADDING, Number(entry.offset) || TIMELINE_START_PADDING);
    const actualOffset = Math.max(desired, cursor);
    const span = orientation === "vertical" ? slotHeight : slotWidth;

    const slotX = orientation === "vertical"
      ? axisRect.x + axisCrossThickness + slotGapFromAxis
      : axisRect.x + actualOffset;
    const slotY = orientation === "vertical"
      ? axisRect.y + actualOffset
      : axisRect.y + axisCrossThickness + slotGapFromAxis;

    placements.push({
      entryId: entry.id,
      slotNodeId: entry.slotNodeId,
      actualOffset,
      slotX,
      slotY,
      slotWidth,
      slotHeight
    });

    cursor = actualOffset + span + minGapPx;
  }

  const requiredAxisLength = Math.max(
    TIMELINE_MIN_AXIS_LENGTH,
    entries.length > 0 ? cursor - minGapPx + TIMELINE_TAIL_PADDING : TIMELINE_MIN_AXIS_LENGTH
  );
  const currentLength = orientation === "vertical" ? axisRect.height : axisRect.width;
  const nextLength = Math.max(currentLength, requiredAxisLength);

  return {
    placements,
    requiredAxisLength,
    nextAxisWidth: orientation === "vertical" ? TIMELINE_AXIS_THICKNESS_V : nextLength,
    nextAxisHeight: orientation === "vertical" ? nextLength : TIMELINE_AXIS_THICKNESS_H
  };
}

function expandTimelineRect(rect, margin) {
  const m = Number.isFinite(margin) ? margin : 0;
  return {
    x: rect.x - m,
    y: rect.y - m,
    width: rect.width + m * 2,
    height: rect.height + m * 2
  };
}

function timelineRectIntersectionArea(a, b) {
  if (!a || !b) return 0;
  const xOverlap = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  if (xOverlap <= 0) return 0;
  const yOverlap = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  if (yOverlap <= 0) return 0;
  return xOverlap * yOverlap;
}

function findBestTimelineSlotDropTarget(draggedRect, slotCandidates, margin) {
  if (!draggedRect || !Array.isArray(slotCandidates) || slotCandidates.length === 0) return null;
  const padMargin = Number.isFinite(margin) ? margin : TIMELINE_DROP_HIT_MARGIN;
  const dragCx = draggedRect.x + draggedRect.width / 2;
  const dragCy = draggedRect.y + draggedRect.height / 2;

  let best = null;
  let bestExactOverlap = -1;
  let bestExpandedOverlap = -1;
  let bestDistSq = Infinity;

  for (const candidate of slotCandidates) {
    if (!candidate || !candidate.rect) continue;
    const expanded = expandTimelineRect(candidate.rect, padMargin);
    const expandedOverlap = timelineRectIntersectionArea(draggedRect, expanded);
    if (expandedOverlap <= 0) continue;

    const exactOverlap = timelineRectIntersectionArea(draggedRect, candidate.rect);
    const candCx = candidate.rect.x + candidate.rect.width / 2;
    const candCy = candidate.rect.y + candidate.rect.height / 2;
    const dx = dragCx - candCx;
    const dy = dragCy - candCy;
    const distSq = dx * dx + dy * dy;

    const isBetter =
      exactOverlap > bestExactOverlap ||
      (exactOverlap === bestExactOverlap && expandedOverlap > bestExpandedOverlap) ||
      (exactOverlap === bestExactOverlap && expandedOverlap === bestExpandedOverlap && distSq < bestDistSq);

    if (isBetter) {
      best = candidate;
      bestExactOverlap = exactOverlap;
      bestExpandedOverlap = expandedOverlap;
      bestDistSq = distSq;
    }
  }

  return best;
}

function isCardOutsideTimelineSlot(cardRect, slotRect, margin) {
  if (!cardRect || !slotRect) return true;
  const m = Number.isFinite(margin) ? margin : TIMELINE_DROP_HIT_MARGIN;
  const cx = cardRect.x + cardRect.width / 2;
  const cy = cardRect.y + cardRect.height / 2;
  return (
    cx < slotRect.x - m ||
    cx > slotRect.x + slotRect.width + m ||
    cy < slotRect.y - m ||
    cy > slotRect.y + slotRect.height + m
  );
}

function computeTimelineCardDropPositions(slotRect, existingCardRects, droppedCardSizes, pad, gap) {
  const padding = Math.max(8, Number.isFinite(pad) ? pad : 16);
  const stackGap = Math.max(4, Number.isFinite(gap) ? gap : TIMELINE_CARD_STACK_GAP);
  let cursorY = slotRect.y + padding;

  if (Array.isArray(existingCardRects) && existingCardRects.length > 0) {
    let maxY = -Infinity;
    for (const r of existingCardRects) {
      if (!r) continue;
      const bottom = r.y + r.height;
      if (bottom > maxY) maxY = bottom;
    }
    if (Number.isFinite(maxY)) {
      cursorY = maxY + stackGap;
    }
  }

  const out = [];
  const list = Array.isArray(droppedCardSizes) ? droppedCardSizes : [];
  for (const sz of list) {
    const h = sz && Number.isFinite(sz.height) && sz.height > 0 ? sz.height : 110;
    out.push({
      x: Math.round(slotRect.x + padding),
      y: Math.round(cursorY)
    });
    cursorY += h + stackGap;
  }
  return out;
}

function createTimelineBatchModal(app, options, onSubmit) {
  const ModalCtor = typeof import_obsidian53 !== "undefined" ? import_obsidian53.Modal : null;
  const SettingCtor = typeof import_obsidian53 !== "undefined" ? import_obsidian53.Setting : null;
  if (!ModalCtor || !SettingCtor) return;

  const isEn = typeof getActiveLanguage === "function" && getActiveLanguage() === "en";
  const tr = (zh, en) => (isEn ? en : zh);

  class TimelineBatchGenerateModal extends ModalCtor {
    constructor() {
      super(app);
      this.mode = options.mode === "range" ? "range" : "forward";
      this.startLabel = options.startLabel || "2026-01-01";
      this.endLabel = options.endLabel || addTimelineDateStep(this.startLabel, 5, options.stepUnit || "day", 1);
      this.stepCount = Math.max(1, Number(options.stepCount) || 1);
      this.stepUnit = options.stepUnit || "day";
      this.count = Math.max(1, Number(options.count) || 5);
      this.spacingPx = Math.max(0, Number(options.spacingPx) || 0);
    }

    onOpen() {
      const { contentEl } = this;
      contentEl.empty();
      contentEl.classList.add("ce-timeline-modal");
      contentEl.createEl("h3", {
        text: this.mode === "range"
          ? tr("按起止日期生成时间节点", "Generate Dates by Start & End Range")
          : tr("向后等长批量生成日期", "Generate Dates Forward")
      });

      const previewEl = contentEl.createDiv({ cls: "ce-timeline-modal-preview" });
      const updatePreview = () => {
        const list = this.computePreview();
        if (!list.length) {
          previewEl.setText(tr("暂无可生成的日期，请检查输入。", "No dates to generate."));
        } else if (list.length <= 5) {
          previewEl.setText(tr(`将生成 ${list.length} 个节点：${list.join("  →  ")}`, `Will create ${list.length} nodes: ${list.join(" → ")}`));
        } else {
          previewEl.setText(tr(
            `将生成 ${list.length} 个节点：${list[0]} → ${list[1]} → ... → ${list[list.length - 1]}`,
            `Will create ${list.length} nodes: ${list[0]} → ${list[1]} → ... → ${list[list.length - 1]}`
          ));
        }
      };

      new SettingCtor(contentEl)
        .setName(tr("生成模式", "Mode"))
        .addDropdown((dd) => {
          dd.addOption("forward", tr("向后等长生成（间隔 + 数量）", "Forward (interval + count)"));
          dd.addOption("range", tr("起止日期生成（起始 + 结束 + 间隔）", "Range (start + end + interval)"));
          dd.setValue(this.mode);
          dd.onChange((val) => {
            this.mode = val;
            this.onOpen();
          });
        });

      new SettingCtor(contentEl)
        .setName(tr("起始日期 / 编号", "Start date / label"))
        .setDesc(tr("支持如 2026-01-01、01-15、2026年1月1日、第1章、Day 1", "e.g. 2026-01-01, 01-15, Day 1, 第1章"))
        .addText((text) => {
          text.setValue(this.startLabel).onChange((v) => {
            this.startLabel = v.trim();
            updatePreview();
          });
        });

      if (this.mode === "range") {
        new SettingCtor(contentEl)
          .setName(tr("结束日期 / 编号", "End date / label"))
          .addText((text) => {
            text.setValue(this.endLabel).onChange((v) => {
              this.endLabel = v.trim();
              updatePreview();
            });
          });
      }

      new SettingCtor(contentEl)
        .setName(tr("间隔时长数值", "Interval step"))
        .addText((text) => {
          text.inputEl.type = "number";
          text.inputEl.min = "1";
          text.setValue(String(this.stepCount)).onChange((v) => {
            const n = Number(v);
            if (Number.isFinite(n) && n >= 1) {
              this.stepCount = Math.round(n);
              updatePreview();
            }
          });
        });

      new SettingCtor(contentEl)
        .setName(tr("间隔单位", "Interval unit"))
        .addDropdown((dd) => {
          dd.addOption("day", tr("天（Day）", "Day"));
          dd.addOption("week", tr("周（Week）", "Week"));
          dd.addOption("month", tr("月（Month）", "Month"));
          dd.addOption("year", tr("年（Year）", "Year"));
          dd.addOption("custom", tr("数字 / 章节步长", "Numeric / Chapter"));
          dd.setValue(this.stepUnit);
          dd.onChange((v) => {
            this.stepUnit = v;
            updatePreview();
          });
        });

      if (this.mode === "forward") {
        new SettingCtor(contentEl)
          .setName(tr("生成数量", "Count"))
          .addText((text) => {
            text.inputEl.type = "number";
            text.inputEl.min = "1";
            text.inputEl.max = "100";
            text.setValue(String(this.count)).onChange((v) => {
              const n = Number(v);
              if (Number.isFinite(n) && n >= 1) {
                this.count = Math.min(100, Math.round(n));
                updatePreview();
              }
            });
          });
      }

      new SettingCtor(contentEl)
        .setName(tr("节点等距步长（px，0 表示自动按容器+最小间隔）", "Equal distance step (px, 0 = auto)"))
        .addText((text) => {
          text.inputEl.type = "number";
          text.inputEl.min = "0";
          text.setValue(String(this.spacingPx)).onChange((v) => {
            const n = Number(v);
            if (Number.isFinite(n) && n >= 0) this.spacingPx = Math.round(n);
          });
        });

      updatePreview();

      new SettingCtor(contentEl)
        .addButton((btn) => {
          btn.setButtonText(tr("取消", "Cancel")).onClick(() => this.close());
        })
        .addButton((btn) => {
          btn.setButtonText(tr("生成节点", "Generate")).setCta().onClick(() => {
            const labels = this.computePreview();
            if (!labels.length) return;
            this.close();
            onSubmit({
              mode: this.mode,
              labels,
              stepCount: this.stepCount,
              stepUnit: this.stepUnit,
              spacingPx: this.spacingPx
            });
          });
        });
    }

    computePreview() {
      if (this.mode === "range") {
        return generateTimelineRangeDates(this.startLabel, this.endLabel, this.stepCount, this.stepUnit, 100);
      }
      return generateTimelineForwardDates(this.startLabel, this.stepCount, this.stepUnit, this.count);
    }
  }

  new TimelineBatchGenerateModal().open();
}

function createTimelineAxisConfigModal(app, meta, onSubmit) {
  const ModalCtor = typeof import_obsidian53 !== "undefined" ? import_obsidian53.Modal : null;
  const SettingCtor = typeof import_obsidian53 !== "undefined" ? import_obsidian53.Setting : null;
  if (!ModalCtor || !SettingCtor) return;

  const isEn = typeof getActiveLanguage === "function" && getActiveLanguage() === "en";
  const tr = (zh, en) => (isEn ? en : zh);

  class TimelineAxisConfigModal extends ModalCtor {
    constructor() {
      super(app);
      this.orientation = meta.orientation === "horizontal" ? "horizontal" : "vertical";
      this.minGapPx = Math.max(8, Number(meta.minGapPx) || 36);
      this.slotGapFromAxis = resolveTimelineSlotGap(meta.slotGapFromAxis, 6);
      this.defaultSlotWidth = Math.max(120, Number(meta.defaultSlotWidth) || 360);
      this.defaultSlotHeight = Math.max(60, Number(meta.defaultSlotHeight) || 140);
      this.accentColor = meta.accentColor || "#10b981";
    }

    onOpen() {
      const { contentEl } = this;
      contentEl.empty();
      contentEl.classList.add("ce-timeline-modal");
      contentEl.createEl("h3", { text: tr("此时间轴参数设置", "Timeline Axis Settings") });

      new SettingCtor(contentEl)
        .setName(tr("显示方向", "Orientation"))
        .addDropdown((dd) => {
          dd.addOption("vertical", tr("竖向", "Vertical"));
          dd.addOption("horizontal", tr("横向", "Horizontal"));
          dd.setValue(this.orientation);
          dd.onChange((v) => { this.orientation = v; });
        });

      new SettingCtor(contentEl)
        .setName(tr("最小间隔（px）", "Minimum gap (px)"))
        .addText((text) => {
          text.inputEl.type = "number";
          text.inputEl.min = "8";
          text.setValue(String(this.minGapPx)).onChange((v) => {
            const n = Number(v);
            if (Number.isFinite(n) && n >= 8) this.minGapPx = Math.round(n);
          });
        });

      new SettingCtor(contentEl)
        .setName(tr("容器与轴线距离（px）", "Container gap from axis (px)"))
        .addText((text) => {
          text.inputEl.type = "number";
          text.inputEl.min = "0";
          text.inputEl.max = "200";
          text.setValue(String(this.slotGapFromAxis)).onChange((v) => {
            if (String(v).trim() === "") return;
            const n = Number(v);
            if (Number.isFinite(n) && n >= 0) this.slotGapFromAxis = Math.round(n);
          });
        });

      new SettingCtor(contentEl)
        .setName(tr("默认容器宽度（px）", "Default container width (px)"))
        .addText((text) => {
          text.inputEl.type = "number";
          text.inputEl.min = "140";
          text.setValue(String(this.defaultSlotWidth)).onChange((v) => {
            const n = Number(v);
            if (Number.isFinite(n) && n >= 140) this.defaultSlotWidth = Math.round(n);
          });
        });

      new SettingCtor(contentEl)
        .setName(tr("默认容器高度（px）", "Default container height (px)"))
        .addText((text) => {
          text.inputEl.type = "number";
          text.inputEl.min = "70";
          text.setValue(String(this.defaultSlotHeight)).onChange((v) => {
            const n = Number(v);
            if (Number.isFinite(n) && n >= 70) this.defaultSlotHeight = Math.round(n);
          });
        });

      new SettingCtor(contentEl)
        .setName(tr("主题强调色", "Accent color"))
        .addColorPicker((picker) => {
          picker.setValue(this.accentColor).onChange((v) => { this.accentColor = v; });
        });

      new SettingCtor(contentEl)
        .addButton((btn) => btn.setButtonText(tr("取消", "Cancel")).onClick(() => this.close()))
        .addButton((btn) => {
          btn.setButtonText(tr("应用并重排", "Apply & Reflow")).setCta().onClick(() => {
            this.close();
            onSubmit({
              orientation: this.orientation,
              minGapPx: this.minGapPx,
              slotGapFromAxis: this.slotGapFromAxis,
              defaultSlotWidth: this.defaultSlotWidth,
              defaultSlotHeight: this.defaultSlotHeight,
              accentColor: this.accentColor
            });
          });
        });
    }
  }

  new TimelineAxisConfigModal().open();
}

var TimelineCanvasExtension = class extends CanvasExtension {
  constructor() {
    super(...arguments);
    this.isReflowing = false;
    this.axisPositions = /* @__PURE__ */ new Map();
    this.reflowTimers = /* @__PURE__ */ new Map();
    this.selectedEntry = null; // { canvas, axisId, entryId }
    this.inlineEditing = false;
    this.pendingBlankContextMenu = null;
    this.activeAxisDrag = /* @__PURE__ */ new Map(); // axisId -> { canvas, axisNode, startAxis, slots, cards }
    this.activeSlotDrag = /* @__PURE__ */ new Map(); // slotId -> { canvas, axisId, entryId, slotNode }
    this.pendingCardDrop = null; // { canvas, axisNode, entryId, slotNode, draggedNodes, hintEl }
    this.activeCardDrag = null; // { canvas, draggedNodes, releasedCardIds: Set }
    this.draggedCardOrigins = /* @__PURE__ */ new Map(); // cardId -> { canvas, axisId, entryId, slotNodeId } | null
    this.hoveredSlotByCanvas = /* @__PURE__ */ new WeakMap(); // canvas -> slotNode
    this.hoverLastNodeElByCanvas = /* @__PURE__ */ new WeakMap(); // canvas -> Element | null
    this.hoverBoundWrappers = /* @__PURE__ */ new WeakSet(); // wrapperEl
    this.hoverCleanupFns = /* @__PURE__ */ new Map(); // wrapperEl -> cleanup fn
    this.historyTxDepth = 0;
    this.dragHistoryBaselines = /* @__PURE__ */ new WeakMap(); // canvas -> tx baseline
  }

  isEnabled() {
    return "timelineFeatureEnabled";
  }

  getSetting(key) {
    return getTimelineSetting(this.plugin.settings, key);
  }

  tr(zh, en) {
    return timelineText(zh, en);
  }

  isTimelineAxisData(data) {
    return Boolean(data && data.ceTimeline && data.ceTimeline.role === "axis");
  }

  isTimelineSlotData(data) {
    return Boolean(data && data.ceTimeline && data.ceTimeline.role === "slot");
  }

  isTimelineAxisNode(node) {
    if (!node || typeof node.getData !== "function") return false;
    return this.isTimelineAxisData(node.getData());
  }

  isTimelineSlotNode(node) {
    if (!node || typeof node.getData !== "function") return false;
    return this.isTimelineSlotData(node.getData());
  }

  makeId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  init() {
    this.plugin.timelineExtension = this;

    this.plugin.addCommand({
      id: "timeline-create-vertical",
      name: () => this.tr("时间轴：新建竖向时间轴", "Timeline: Create vertical timeline"),
      checkCallback: CanvasHelper.canvasCommand(
        this.plugin,
        () => true,
        (canvas) => this.createTimeline(canvas, "vertical")
      )
    });

    this.plugin.addCommand({
      id: "timeline-create-horizontal",
      name: () => this.tr("时间轴：新建横向时间轴", "Timeline: Create horizontal timeline"),
      checkCallback: CanvasHelper.canvasCommand(
        this.plugin,
        () => true,
        (canvas) => this.createTimeline(canvas, "horizontal")
      )
    });

    this.plugin.addCommand({
      id: "timeline-reflow-all",
      name: () => this.tr("时间轴：重新排版当前画布所有时间轴", "Timeline: Reflow all timelines"),
      checkCallback: CanvasHelper.canvasCommand(
        this.plugin,
        () => true,
        (canvas) => this.runTimelineHistoryTransaction(canvas, () => this.reflowAllAxes(canvas))
      )
    });

    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas-enhance:data-loaded:after",
      (canvas) => {
        if (canvas && canvas._ceApplyingHistory) {
          this.onHistoryRestored(canvas);
          return;
        }
        this.syncAllAxes(canvas, false);
      }
    ));

    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas-enhance:undo",
      (canvas) => {
        this.onHistoryRestored(canvas);
      }
    ));

    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas-enhance:redo",
      (canvas) => {
        this.onHistoryRestored(canvas);
      }
    ));

    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas-enhance:node-rendered",
      (canvas, node) => {
        if (this.isTimelineAxisNode(node)) {
          this.rememberAxisPosition(node);
          this.renderAxisOverlay(canvas, node);
        } else if (this.isTimelineSlotNode(node)) {
          this.decorateSlotNode(node, canvas);
        }
      }
    ));

    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas-enhance:node-editing-state-changed",
      (_canvas, node, editing) => {
        if (_canvas && _canvas._ceApplyingHistory) return;
        if (editing && this.isTimelineAxisNode(node)) {
          if (typeof node.setIsEditing === "function") node.setIsEditing(false);
          return;
        }
        if (!editing && !this.isReflowing && this.getSetting("timelineAutoReflow")) {
          this.scheduleReflow(_canvas);
        }
      }
    ));

    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas-enhance:node-moved",
      (canvas, node, ended) => {
        if (this.isReflowing || !canvas || !node || canvas._ceApplyingHistory) return;
        if (this.isTimelineAxisNode(node)) {
          if (!ended && canvas.isDragging) {
            this.onAxisDraggingMove(canvas, node);
          } else if (this.activeAxisDrag.has(node.id)) {
            const baseline = this.dragHistoryBaselines.get(canvas) || null;
            if (baseline) this.dragHistoryBaselines.delete(canvas);
            this.historyTxDepth++;
            try {
              this.finalizeAxisDragForNode(canvas, node);
            } finally {
              this.historyTxDepth = Math.max(0, this.historyTxDepth - 1);
            }
            if (baseline) this.commitTimelineHistoryTransaction(canvas, baseline, { mergeIfAdvanced: true });
            else this.mergeTimelineHistoryHead(canvas);
          } else {
            this.handleAxisMoved(canvas, node);
          }
          return;
        }
        if (this.isTimelineSlotNode(node)) {
          if (!ended && canvas.isDragging) {
            this.ensureSlotDragSnapshot(canvas, node);
          } else {
            const baseline = this.dragHistoryBaselines.get(canvas) || null;
            if (baseline) this.dragHistoryBaselines.delete(canvas);
            let hadSlot = false;
            this.historyTxDepth++;
            try {
              hadSlot = this.finalizeSlotDrag(canvas);
            } finally {
              this.historyTxDepth = Math.max(0, this.historyTxDepth - 1);
            }
            if (hadSlot) {
              if (baseline) this.commitTimelineHistoryTransaction(canvas, baseline, { mergeIfAdvanced: true });
              else this.mergeTimelineHistoryHead(canvas);
            }
          }
          return;
        }
        // Normal non-timeline card
        if (!ended && canvas.isDragging) {
          this.onCardDraggingMove(canvas, node);
        } else {
          const baseline = this.dragHistoryBaselines.get(canvas) || null;
          if (baseline) this.dragHistoryBaselines.delete(canvas);
          let hadCard = false;
          this.historyTxDepth++;
          try {
            hadCard = this.finalizeCardDrag(canvas, node);
          } finally {
            this.historyTxDepth = Math.max(0, this.historyTxDepth - 1);
          }
          if (hadCard) {
            if (baseline) this.commitTimelineHistoryTransaction(canvas, baseline, { mergeIfAdvanced: true });
            else this.mergeTimelineHistoryHead(canvas);
          }
        }
      }
    ));

    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas-enhance:node-changed",
      (canvas, node) => {
        if (this.isReflowing || !canvas || canvas._ceApplyingHistory) return;
        if (canvas.isDragging || this.activeAxisDrag.size > 0 || this.activeCardDrag) return;
        if (this.isTimelineAxisNode(node)) {
          this.handleAxisMoved(canvas, node);
          this.renderAxisOverlay(canvas, node);
          return;
        }
        if (this.isTimelineSlotNode(node)) {
          this.decorateSlotNode(node, canvas);
        }
        if (this.getSetting("timelineAutoReflow")) {
          this.scheduleReflow(canvas);
        }
      }
    ));

    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas-enhance:node-interaction",
      (canvas, node) => {
        this.syncInteractionLayerForAxis(canvas, node);
      }
    ));

    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas-enhance:node-resized",
      (canvas, node) => {
        if (this.isReflowing || !canvas || canvas._ceApplyingHistory) return;
        if (canvas.isDragging || this.activeAxisDrag.size > 0) return;
        if (this.isTimelineAxisNode(node)) {
          if (!canvas.readonly && this.hasAxisThicknessMismatch(node)) {
            this.reflowAxis(canvas, node, null, { historyMode: "merge" });
            return;
          }
          this.renderAxisOverlay(canvas, node);
          this.scheduleReflow(canvas);
          return;
        }
        if (this.getSetting("timelineAutoReflow")) {
          this.scheduleReflow(canvas);
        }
      }
    ));

    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas-enhance:node-removed",
      (canvas, node) => {
        if (!canvas || !node || canvas._ceApplyingHistory) return;
        if (this.isTimelineAxisNode(node)) {
          this.axisPositions.delete(node.id);
          this.activeAxisDrag.delete(node.id);
          const interactionEl = canvas.nodeInteractionLayer && canvas.nodeInteractionLayer.interactionEl;
          if (interactionEl && typeof interactionEl.removeAttribute === "function") {
            interactionEl.removeAttribute("data-ce-timeline-axis");
          }
          if (this.selectedEntry && this.selectedEntry.axisId === node.id) {
            this.selectedEntry = null;
          }
          return;
        }
        if (this.isReflowing) return;
        if (this.isTimelineSlotNode(node)) {
          this.activeSlotDrag.delete(node.id);
          if (this.hoveredSlotByCanvas.get(canvas) === node) {
            this.setHoveredTimelineSlot(canvas, null, true);
          }
          const sData = node.getData();
          const slotMeta = sData && sData.ceTimeline;
          if (slotMeta && slotMeta.axisNodeId) {
            const axisNode = canvas.nodes.get(slotMeta.axisNodeId);
            if (axisNode && this.isTimelineAxisNode(axisNode)) {
              const aData = axisNode.getData();
              const aMeta = aData && aData.ceTimeline;
              if (aMeta && Array.isArray(aMeta.entries)) {
                const nextEntries = aMeta.entries.filter((e) => e.slotNodeId !== node.id && e.id !== slotMeta.entryId);
                if (nextEntries.length !== aMeta.entries.length) {
                  this.isReflowing = true;
                  try {
                    axisNode.setData({ ...aData, ceTimeline: { ...aMeta, entries: nextEntries } });
                  } finally {
                    this.isReflowing = false;
                  }
                  this.scheduleReflow(canvas);
                }
              }
            }
          }
          return;
        }
        // Normal card removed: prune from any owning entry's cardIds and reflow
        const removedSet = new Set([node.id]);
        let prunedAny = false;
        for (const axisNode of canvas.nodes.values()) {
          if (this.isTimelineAxisNode(axisNode) && this.removeCardIdsFromAxis(axisNode, removedSet)) {
            prunedAny = true;
          }
        }
        if (prunedAny && this.getSetting("timelineAutoReflow")) {
          this.scheduleReflow(canvas);
        }
      }
    ));

    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas-enhance:canvas-view-unloaded:before",
      (view) => {
        const canvas = view && view.canvas;
        const wrapperEl = canvas && canvas.wrapperEl;
        if (wrapperEl && this.hoverCleanupFns.has(wrapperEl)) {
          this.hoverCleanupFns.get(wrapperEl)();
          this.hoverCleanupFns.delete(wrapperEl);
        } else if (canvas) {
          this.setHoveredTimelineSlot(canvas, null, true);
        }
      }
    ));

    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas-enhance:dragging-state-changed",
      (canvas, active) => {
        if (!canvas || canvas._ceApplyingHistory) return;
        if (active) {
          this.setHoveredTimelineSlot(canvas, null, true);
          this.onCanvasDragStart(canvas);
          return;
        }
        if (this.isReflowing) return;

        const dragBaseline = this.dragHistoryBaselines.get(canvas) || null;
        this.dragHistoryBaselines.delete(canvas);

        let hadAxisDrag = false;
        let hadSlotDrag = false;
        let hadCardAction = false;
        let anyFallbackAxisMoved = false;
        let anyAxisHealed = false;

        this.historyTxDepth++;
        try {
          hadAxisDrag = this.finalizeAxisDrag(canvas);
          hadSlotDrag = this.finalizeSlotDrag(canvas);
          hadCardAction = this.finalizeCardDrag(canvas, null);

          // Fallback sync if an axis moved without firing node-moved, and heal any corrupted axis thickness
          for (const node of canvas.nodes.values()) {
            if (!this.isTimelineAxisNode(node)) continue;
            if (!hadAxisDrag && this.handleAxisMoved(canvas, node)) {
              anyFallbackAxisMoved = true;
            }
            if (!canvas.readonly && this.hasAxisThicknessMismatch(node)) {
              this.reflowAxis(canvas, node);
              anyAxisHealed = true;
            }
          }
        } finally {
          this.historyTxDepth = Math.max(0, this.historyTxDepth - 1);
        }

        if (hadAxisDrag || hadSlotDrag || hadCardAction || anyFallbackAxisMoved || anyAxisHealed) {
          if (dragBaseline) {
            this.commitTimelineHistoryTransaction(canvas, dragBaseline, { mergeIfAdvanced: true });
          } else {
            this.mergeTimelineHistoryHead(canvas);
          }
        } else if (this.getSetting("timelineAutoReflow")) {
          this.scheduleReflow(canvas);
        }
      }
    ));

    this.plugin.register(() => {
      this.clearPendingCardDrop();
      this.activeAxisDrag.clear();
      this.activeSlotDrag.clear();
      this.activeCardDrag = null;
      this.draggedCardOrigins.clear();
      for (const timer of this.reflowTimers.values()) window.clearTimeout(timer);
      this.reflowTimers.clear();
      for (const cleanup of Array.from(this.hoverCleanupFns.values())) {
        try { cleanup(); } catch (_) {}
      }
      this.hoverCleanupFns.clear();
      if (this.plugin && typeof this.plugin.getCanvases === "function") {
        for (const canvas of this.plugin.getCanvases()) {
          const interactionEl = canvas && canvas.nodeInteractionLayer && canvas.nodeInteractionLayer.interactionEl;
          if (interactionEl && typeof interactionEl.removeAttribute === "function") {
            interactionEl.removeAttribute("data-ce-timeline-axis");
          }
        }
      }
    });

    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas-enhance:timeline-settings-changed",
      () => {
        for (const canvas of this.plugin.getCanvases()) {
          this.syncAllAxes(canvas, false);
        }
      }
    ));

    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas:node-menu",
      (menu, node) => {
        const canvas = node && node.canvas;
        if (!canvas) return;
        if (this.isTimelineAxisNode(node)) {
          this.populateAxisMenu(menu, canvas, node, null);
        } else if (this.isTimelineSlotNode(node)) {
          const data = node.getData();
          const axisNode = canvas.nodes.get(data.ceTimeline.axisNodeId);
          if (axisNode && this.isTimelineAxisNode(axisNode)) {
            this.populateEntryMenu(menu, canvas, axisNode, data.ceTimeline.entryId);
          }
        }
      }
    ));

    // Keyboard Delete / Backspace for selected date entry
    this.plugin.registerDomEvent(document, "keydown", (event) => {
      if (!this.selectedEntry || this.inlineEditing) return;
      if (event.key !== "Delete" && event.key !== "Backspace") return;

      const activeEl = document.activeElement;
      if (activeEl && (
        activeEl.tagName === "INPUT" ||
        activeEl.tagName === "TEXTAREA" ||
        activeEl.isContentEditable ||
        activeEl.closest(".cm-editor")
      )) {
        return;
      }

      const { canvas, axisId, entryId } = this.selectedEntry;
      if (!canvas || !canvas.nodes) {
        this.selectedEntry = null;
        return;
      }
      for (const n of canvas.nodes.values()) {
        if (n.isEditing) return;
      }
      const axisNode = canvas.nodes.get(axisId);
      if (!axisNode || !this.isTimelineAxisNode(axisNode)) {
        this.selectedEntry = null;
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      this.deleteDateEntry(canvas, axisNode, entryId);
    });

    // Clear selected date entry when clicking elsewhere on canvas
    this.plugin.registerDomEvent(document, "pointerdown", (event) => {
      if (!this.selectedEntry) return;
      const target = event.target;
      if (target && target.closest && target.closest(".ce-timeline-entry")) return;
      if (target && target.closest && target.closest(".menu")) return;
      this.clearSelectedEntry();
    });

    // Inject "Add vertical/horizontal timeline" into blank canvas right-click menu
    this.plugin.registerDomEvent(document, "contextmenu", (event) => {
      if (!this.getSetting("timelineFeatureEnabled")) return;
      const target = event.target;
      if (!target || !target.closest) return;
      const wrapper = target.closest(".canvas-wrapper");
      if (!wrapper) return;
      if (target.closest(".canvas-node, .canvas-menu, .canvas-controls, .canvas-card-menu, .canvas-path-interaction")) {
        this.pendingBlankContextMenu = null;
        return;
      }
      const canvas = this.plugin.getCanvases().find((c) => c && c.wrapperEl === wrapper);
      if (!canvas || canvas.readonly) return;
      const pos = typeof canvas.posFromEvt === "function" ? canvas.posFromEvt(event) : null;
      this.pendingBlankContextMenu = { canvas, pos, time: Date.now() };
    }, true);

    const MenuCtor = typeof import_obsidian53 !== "undefined" ? import_obsidian53.Menu : null;
    if (MenuCtor && MenuCtor.prototype && typeof Patcher !== "undefined") {
      const ext = this;
      Patcher.patchPrototype(this.plugin, MenuCtor.prototype, {
        showAtMouseEvent: Patcher.OverrideExisting((next) => function(event) {
          const pending = ext.pendingBlankContextMenu;
          if (pending && ext.getSetting("timelineFeatureEnabled") && Date.now() - pending.time < 300 && !this._ceTimelineInjected) {
            this._ceTimelineInjected = true;
            ext.pendingBlankContextMenu = null;
            const beforeLen = Array.isArray(this.items) ? this.items.length : -1;
            let insertAfterIdx = -1;
            if (Array.isArray(this.items)) {
              insertAfterIdx = this.items.findIndex((it) => {
                const title = String((it && it.titleEl && it.titleEl.textContent) || (it && it.title) || "");
                return /\u521B\u5EFA\u5206\u7EC4|Add group|Create group/i.test(title);
              });
            }
            this.addItem((item) => {
              item
                .setTitle(ext.tr("\u6DFB\u52A0\u7AD6\u5411\u65F6\u95F4\u8F74", "Add vertical timeline"))
                .setIcon("git-commit-vertical")
                .onClick(() => ext.createTimeline(pending.canvas, "vertical", pending.pos));
            });
            this.addItem((item) => {
              item
                .setTitle(ext.tr("\u6DFB\u52A0\u6A2A\u5411\u65F6\u95F4\u8F74", "Add horizontal timeline"))
                .setIcon("git-commit-horizontal")
                .onClick(() => ext.createTimeline(pending.canvas, "horizontal", pending.pos));
            });
            if (insertAfterIdx >= 0 && beforeLen >= 0 && Array.isArray(this.items) && this.items.length === beforeLen + 2) {
              const added = this.items.splice(beforeLen, 2);
              this.items.splice(insertAfterIdx + 1, 0, ...added);
            }
          }
          return next.call(this, event);
        })
      });
    }

    // Initial sync for already-open canvases
    window.setTimeout(() => {
      for (const canvas of this.plugin.getCanvases()) {
        this.syncAllAxes(canvas, false);
      }
    }, 200);
  }

  rememberAxisPosition(axisNode) {
    this.axisPositions.set(axisNode.id, { x: axisNode.x, y: axisNode.y });
  }

  cancelScheduledReflow(canvas) {
    if (!canvas || !canvas.wrapperEl) return;
    const prevTimer = this.reflowTimers.get(canvas.wrapperEl);
    if (prevTimer) {
      window.clearTimeout(prevTimer);
      this.reflowTimers.delete(canvas.wrapperEl);
    }
  }

  beginTimelineHistoryTransaction(canvas) {
    if (!canvas) return null;
    this.cancelScheduledReflow(canvas);
    const rawBefore = typeof canvas.getData === "function" ? canvas.getData() : null;
    const beforeData = cloneTimelineCanvasData(rawBefore);
    const beforeJson = beforeData != null ? JSON.stringify(beforeData) : "";
    let baseIndex = -1;

    if (canvas.history && Array.isArray(canvas.history.data)) {
      if (canvas.history.data.length === 0 && typeof canvas.pushHistory === "function" && beforeData != null) {
        canvas.pushHistory(beforeData);
      } else if (
        canvas.history.current === canvas.history.data.length - 1 &&
        typeof canvas.overrideHistory === "function"
      ) {
        canvas.overrideHistory();
      }
      baseIndex = Number.isInteger(canvas.history.current)
        ? canvas.history.current
        : canvas.history.data.length - 1;
    }

    return { canvas, beforeData, beforeJson, baseIndex };
  }

  commitTimelineHistoryTransaction(canvas, tx, _options) {
    if (!canvas || !tx || canvas._ceApplyingHistory) return false;
    this.cancelScheduledReflow(canvas);
    const rawAfter = typeof canvas.getData === "function" ? canvas.getData() : null;
    const afterData = cloneTimelineCanvasData(rawAfter);
    const afterJson = afterData != null ? JSON.stringify(afterData) : "";

    if (tx.beforeData != null && afterData != null && afterJson === tx.beforeJson) {
      return false;
    }

    if (
      canvas.history &&
      Array.isArray(canvas.history.data) &&
      typeof canvas.pushHistory === "function" &&
      afterData != null
    ) {
      if (tx.baseIndex >= 0) {
        canvas.history.data.length = Math.min(canvas.history.data.length, tx.baseIndex + 1);
        canvas.history.current = Math.min(tx.baseIndex, canvas.history.data.length - 1);
      }
      canvas.pushHistory(afterData);
      if (typeof canvas.updateHistoryUI === "function") {
        canvas.updateHistoryUI();
      }
      if (typeof canvas.requestSave === "function") {
        canvas.requestSave(false);
      }
      return true;
    }

    if (typeof canvas.requestSave === "function") {
      canvas.requestSave();
    }
    return true;
  }

  runTimelineHistoryTransaction(canvas, fn, options) {
    if (!canvas || canvas._ceApplyingHistory || this.historyTxDepth > 0) {
      return fn();
    }
    const tx = this.beginTimelineHistoryTransaction(canvas);
    this.historyTxDepth++;
    let result;
    try {
      result = fn();
    } finally {
      this.historyTxDepth = Math.max(0, this.historyTxDepth - 1);
    }
    this.commitTimelineHistoryTransaction(canvas, tx, options);
    return result;
  }

  mergeTimelineHistoryHead(canvas) {
    if (!canvas || canvas._ceApplyingHistory) return;
    if (canvas.history && Array.isArray(canvas.history.data) && canvas.history.data.length > 0) {
      const cur = canvas.history.current;
      if (cur === canvas.history.data.length - 1 && typeof canvas.getData === "function") {
        canvas.history.data[cur] = cloneTimelineCanvasData(canvas.getData());
      }
      if (typeof canvas.requestSave === "function") {
        canvas.requestSave(false);
      }
      return;
    }
    if (typeof canvas.requestSave === "function") {
      canvas.requestSave();
    }
  }

  onHistoryRestored(canvas) {
    if (!canvas || !canvas.nodes) return;
    this.cancelScheduledReflow(canvas);

    // Clear transient drag/drop/hover/inline-editing states for this canvas
    if (this.pendingCardDrop && this.pendingCardDrop.canvas === canvas) {
      this.clearPendingCardDrop();
    }
    for (const [axisId, snap] of Array.from(this.activeAxisDrag.entries())) {
      if (snap.canvas === canvas) {
        if (snap.axisNode && snap.axisNode.nodeEl) {
          snap.axisNode.nodeEl.classList.remove("is-dragging");
        }
        this.activeAxisDrag.delete(axisId);
      }
    }
    for (const [slotId, info] of Array.from(this.activeSlotDrag.entries())) {
      if (info.canvas === canvas) this.activeSlotDrag.delete(slotId);
    }
    if (this.activeCardDrag && this.activeCardDrag.canvas === canvas) {
      this.activeCardDrag = null;
      this.draggedCardOrigins.clear();
    }
    this.dragHistoryBaselines.delete(canvas);
    this.setHoveredTimelineSlot(canvas, null, true);
    this.inlineEditing = false;

    // Reconcile selectedEntry: keep if axis & entry still exist on canvas, clear otherwise
    if (this.selectedEntry && this.selectedEntry.canvas === canvas) {
      const selAxis = canvas.nodes.get(this.selectedEntry.axisId);
      const selMeta = selAxis && this.isTimelineAxisNode(selAxis) ? selAxis.getData().ceTimeline : null;
      const exists = Boolean(
        selMeta &&
        Array.isArray(selMeta.entries) &&
        selMeta.entries.some((e) => e.id === this.selectedEntry.entryId)
      );
      if (!exists) {
        this.selectedEntry = null;
      }
    }

    // Refresh axisPositions for restored axes & prune stale IDs not present on any open canvas
    const liveAxisIdsOnCanvas = new Set();
    for (const node of canvas.nodes.values()) {
      if (this.isTimelineAxisNode(node)) {
        liveAxisIdsOnCanvas.add(node.id);
        this.rememberAxisPosition(node);
      }
    }
    const openCanvases = this.plugin && typeof this.plugin.getCanvases === "function"
      ? this.plugin.getCanvases()
      : [canvas];
    for (const axisId of Array.from(this.axisPositions.keys())) {
      if (liveAxisIdsOnCanvas.has(axisId)) continue;
      const existsElsewhere = openCanvases.some((c) => c && c !== canvas && c.nodes && c.nodes.has(axisId));
      if (!existsElsewhere) {
        this.axisPositions.delete(axisId);
      }
    }

    // Re-render overlays and re-decorate slots without mutating data or calling requestSave
    this.ensureSlotHoverTracking(canvas);
    for (const node of canvas.nodes.values()) {
      if (this.isTimelineAxisNode(node)) {
        this.renderAxisOverlay(canvas, node);
      } else if (this.isTimelineSlotNode(node)) {
        this.decorateSlotNode(node, canvas);
      }
    }

    const targetNode = canvas.nodeInteractionLayer ? canvas.nodeInteractionLayer.target : null;
    this.syncInteractionLayerForAxis(canvas, targetNode);
  }

  moveNodePosition(node, nextX, nextY) {
    if (!node || typeof node.getData !== "function") return false;
    const rx = Math.round(nextX);
    const ry = Math.round(nextY);
    if (Math.abs(node.x - rx) < 0.01 && Math.abs(node.y - ry) < 0.01) return false;
    if (typeof node.moveTo === "function") {
      node.moveTo({ x: rx, y: ry });
    }
    const nData = node.getData();
    if (nData && (nData.x !== rx || nData.y !== ry)) {
      node.setData({ ...nData, x: rx, y: ry });
    }
    return true;
  }

  collectAxisSlotsAndCards(canvas, axisNode) {
    const data = axisNode.getData();
    const meta = data && data.ceTimeline;
    const slots = [];
    const cards = [];
    if (!meta || !Array.isArray(meta.entries)) return { slots, cards };

    const seenSlotIds = new Set();
    const seenCardIds = new Set();
    const sel = canvas && canvas.selection;

    for (const entry of meta.entries) {
      const slotNode = entry.slotNodeId ? canvas.nodes.get(entry.slotNodeId) : null;
      if (!slotNode || seenSlotIds.has(slotNode.id)) continue;
      seenSlotIds.add(slotNode.id);
      const slotInSelection = Boolean(sel && typeof sel.has === "function" && sel.has(slotNode));
      slots.push({
        entry,
        node: slotNode,
        startX: slotNode.x,
        startY: slotNode.y,
        inSelection: slotInSelection
      });

      const slotRect = { x: slotNode.x, y: slotNode.y, width: slotNode.width, height: slotNode.height };
      const entryCards = this.getEntryChildCards(canvas, axisNode, entry, slotNode, null, seenCardIds);
      for (const cardNode of entryCards) {
        seenCardIds.add(cardNode.id);
        const cardInSelection = Boolean(sel && typeof sel.has === "function" && sel.has(cardNode));
        // If the slot group itself is selected in canvas.selection, Obsidian already drags cards geometrically inside it
        const geoInside = !isCardOutsideTimelineSlot(
          { x: cardNode.x, y: cardNode.y, width: cardNode.width, height: cardNode.height },
          slotRect,
          8
        );
        cards.push({
          entryId: entry.id,
          node: cardNode,
          startX: cardNode.x,
          startY: cardNode.y,
          inSelection: cardInSelection || (slotInSelection && geoInside)
        });
      }
    }

    return { slots, cards };
  }

  onCanvasDragStart(canvas) {
    if (!canvas || canvas._ceApplyingHistory || !canvas.selection || canvas.selection.size === 0) return;
    if (!this.dragHistoryBaselines.has(canvas)) {
      const baseline = this.beginTimelineHistoryTransaction(canvas);
      if (baseline) this.dragHistoryBaselines.set(canvas, baseline);
    }
    const selectedNormalCards = [];
    let hasTimelineAxisSelected = false;

    for (const node of canvas.selection) {
      if (!node || !canvas.nodes || !canvas.nodes.has(node.id)) continue;
      if (this.isTimelineAxisNode(node)) {
        hasTimelineAxisSelected = true;
        this.ensureAxisDragSnapshot(canvas, node);
      } else if (this.isTimelineSlotNode(node)) {
        this.ensureSlotDragSnapshot(canvas, node);
      } else {
        selectedNormalCards.push(node);
      }
    }

    if (!hasTimelineAxisSelected && selectedNormalCards.length > 0) {
      this.draggedCardOrigins.clear();
      for (const card of selectedNormalCards) {
        this.draggedCardOrigins.set(card.id, this.findCardOwningSlot(canvas, card, false));
      }
      this.activeCardDrag = {
        canvas,
        draggedNodes: selectedNormalCards,
        releasedCardIds: new Set()
      };
    }
  }

  ensureAxisDragSnapshot(canvas, axisNode) {
    let snap = this.activeAxisDrag.get(axisNode.id);
    if (snap && snap.canvas === canvas) return snap;

    const prev = this.axisPositions.get(axisNode.id);
    const startX = prev && Number.isFinite(prev.x)
      ? prev.x
      : (Number.isFinite(axisNode.prevX) ? axisNode.prevX : axisNode.x);
    const startY = prev && Number.isFinite(prev.y)
      ? prev.y
      : (Number.isFinite(axisNode.prevY) ? axisNode.prevY : axisNode.y);

    const { slots, cards } = this.collectAxisSlotsAndCards(canvas, axisNode);
    snap = {
      canvas,
      axisNode,
      startAxis: { x: startX, y: startY },
      slots,
      cards
    };
    this.activeAxisDrag.set(axisNode.id, snap);
    return snap;
  }

  onAxisDraggingMove(canvas, axisNode) {
    // Cancel any stray card drop UI if an axis drag starts
    if (this.pendingCardDrop) this.clearPendingCardDrop();
    this.activeCardDrag = null;

    const snap = this.ensureAxisDragSnapshot(canvas, axisNode);
    const dx = axisNode.x - snap.startAxis.x;
    const dy = axisNode.y - snap.startAxis.y;

    if (axisNode.nodeEl) axisNode.nodeEl.classList.add("is-dragging");

    this.isReflowing = true;
    try {
      for (const slot of snap.slots) {
        if (slot.inSelection || !canvas.nodes.has(slot.node.id)) continue;
        this.moveNodePosition(slot.node, slot.startX + dx, slot.startY + dy);
      }
      for (const card of snap.cards) {
        if (card.inSelection || !canvas.nodes.has(card.node.id)) continue;
        this.moveNodePosition(card.node, card.startX + dx, card.startY + dy);
      }
    } finally {
      this.isReflowing = false;
    }
  }

  finalizeAxisDragForNode(canvas, axisNode) {
    const snap = this.activeAxisDrag.get(axisNode.id);
    if (!snap || snap.canvas !== canvas) return false;
    this.activeAxisDrag.delete(axisNode.id);

    if (axisNode.nodeEl) axisNode.nodeEl.classList.remove("is-dragging");

    const dx = axisNode.x - snap.startAxis.x;
    const dy = axisNode.y - snap.startAxis.y;

    this.isReflowing = true;
    try {
      for (const slot of snap.slots) {
        if (slot.inSelection || !canvas.nodes.has(slot.node.id)) continue;
        this.moveNodePosition(slot.node, slot.startX + dx, slot.startY + dy);
      }
      for (const card of snap.cards) {
        if (card.inSelection || !canvas.nodes.has(card.node.id)) continue;
        this.moveNodePosition(card.node, card.startX + dx, card.startY + dy);
      }
    } finally {
      this.isReflowing = false;
    }

    this.rememberAxisPosition(axisNode);
    if (this.historyTxDepth === 0 && typeof canvas.requestSave === "function") {
      canvas.requestSave();
    }
    return true;
  }

  finalizeAxisDrag(canvas) {
    let finalized = false;
    for (const [axisId, snap] of Array.from(this.activeAxisDrag.entries())) {
      if (snap.canvas !== canvas) continue;
      if (this.finalizeAxisDragForNode(canvas, snap.axisNode)) {
        finalized = true;
      } else {
        this.activeAxisDrag.delete(axisId);
      }
    }
    return finalized;
  }

  ensureSlotDragSnapshot(canvas, slotNode) {
    if (this.activeSlotDrag.has(slotNode.id)) return;
    const sData = slotNode.getData();
    const slotMeta = sData && sData.ceTimeline;
    if (!slotMeta || !slotMeta.axisNodeId || !slotMeta.entryId) return;
    const axisNode = canvas.nodes.get(slotMeta.axisNodeId);
    if (!axisNode || !this.isTimelineAxisNode(axisNode)) return;

    // Persist any geometric children into entry.cardIds right before slot drag so no card is ever lost
    const aData = axisNode.getData();
    const aMeta = aData && aData.ceTimeline;
    if (aMeta && Array.isArray(aMeta.entries)) {
      const entry = aMeta.entries.find((e) => e.id === slotMeta.entryId);
      if (entry) {
        const children = this.getEntryChildCards(canvas, axisNode, entry, slotNode);
        const mergedIds = children.map((c) => c.id);
        const prevIds = Array.isArray(entry.cardIds) ? entry.cardIds : [];
        if (mergedIds.length !== prevIds.length || mergedIds.some((id, i) => prevIds[i] !== id)) {
          this.isReflowing = true;
          try {
            const nextEntries = aMeta.entries.map((e) => e.id === entry.id ? { ...e, cardIds: mergedIds, cardCount: mergedIds.length } : e);
            axisNode.setData({ ...aData, ceTimeline: { ...aMeta, entries: nextEntries } });
          } finally {
            this.isReflowing = false;
          }
        }
      }
    }

    this.activeSlotDrag.set(slotNode.id, {
      canvas,
      axisId: slotMeta.axisNodeId,
      entryId: slotMeta.entryId,
      slotNode
    });
  }

  finalizeSlotDrag(canvas) {
    let hadAny = false;
    const affectedAxisIds = new Set();
    for (const [slotId, info] of Array.from(this.activeSlotDrag.entries())) {
      if (info.canvas !== canvas) continue;
      this.activeSlotDrag.delete(slotId);
      affectedAxisIds.add(info.axisId);
      hadAny = true;
    }
    if (hadAny && this.activeAxisDrag.size === 0) {
      for (const axisId of affectedAxisIds) {
        const axisNode = canvas.nodes.get(axisId);
        if (axisNode && this.isTimelineAxisNode(axisNode)) {
          this.reflowAxis(canvas, axisNode);
        }
      }
    }
    return hadAny;
  }

  handleAxisMoved(canvas, axisNode) {
    const prev = this.axisPositions.get(axisNode.id);
    if (!prev) {
      this.rememberAxisPosition(axisNode);
      return false;
    }
    const dx = axisNode.x - prev.x;
    const dy = axisNode.y - prev.y;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return false;

    this.rememberAxisPosition(axisNode);
    const { slots, cards } = this.collectAxisSlotsAndCards(canvas, axisNode);
    if (slots.length === 0 && cards.length === 0) return false;

    this.isReflowing = true;
    try {
      for (const slot of slots) {
        if (slot.inSelection) continue;
        this.moveNodePosition(slot.node, slot.startX + dx, slot.startY + dy);
      }
      for (const card of cards) {
        if (card.inSelection) continue;
        this.moveNodePosition(card.node, card.startX + dx, card.startY + dy);
      }
      if (this.historyTxDepth === 0) {
        this.mergeTimelineHistoryHead(canvas);
      }
    } finally {
      this.isReflowing = false;
    }
    return true;
  }

  findCardOwningSlot(canvas, cardNode, usePrevPos) {
    if (!canvas || !cardNode) return null;
    // 1. Explicit persisted cardIds take priority
    for (const axisNode of canvas.nodes.values()) {
      if (!this.isTimelineAxisNode(axisNode)) continue;
      const meta = axisNode.getData().ceTimeline;
      if (!meta || !Array.isArray(meta.entries)) continue;
      for (const entry of meta.entries) {
        if (Array.isArray(entry.cardIds) && entry.cardIds.includes(cardNode.id) && entry.slotNodeId) {
          return { canvas, axisId: axisNode.id, entryId: entry.id, slotNodeId: entry.slotNodeId };
        }
      }
    }
    // 2. Fallback to geometric containment (using pre-move coords if requested)
    const cx = (usePrevPos && Number.isFinite(cardNode.prevX) ? cardNode.prevX : cardNode.x) + cardNode.width / 2;
    const cy = (usePrevPos && Number.isFinite(cardNode.prevY) ? cardNode.prevY : cardNode.y) + cardNode.height / 2;
    const tol = 8;
    for (const axisNode of canvas.nodes.values()) {
      if (!this.isTimelineAxisNode(axisNode)) continue;
      const meta = axisNode.getData().ceTimeline;
      if (!meta || !Array.isArray(meta.entries)) continue;
      for (const entry of meta.entries) {
        const slotNode = entry.slotNodeId ? canvas.nodes.get(entry.slotNodeId) : null;
        if (!slotNode) continue;
        if (
          cx >= slotNode.x - tol &&
          cx <= slotNode.x + slotNode.width + tol &&
          cy >= slotNode.y - tol &&
          cy <= slotNode.y + slotNode.height + tol
        ) {
          return { canvas, axisId: axisNode.id, entryId: entry.id, slotNodeId: slotNode.id };
        }
      }
    }
    return null;
  }

  getDraggedNormalCards(canvas, draggedNode) {
    const out = [];
    if (canvas && canvas.selection && canvas.selection.size > 1 && canvas.selection.has(draggedNode)) {
      for (const n of canvas.selection) {
        if (!n || !canvas.nodes || !canvas.nodes.has(n.id)) continue;
        if (this.isTimelineAxisNode(n) || this.isTimelineSlotNode(n)) continue;
        out.push(n);
      }
    } else if (draggedNode && !this.isTimelineAxisNode(draggedNode) && !this.isTimelineSlotNode(draggedNode)) {
      out.push(draggedNode);
    }
    return out;
  }

  onCardDraggingMove(canvas, draggedNode) {
    if (!canvas || canvas.readonly || !canvas.isDragging) {
      this.clearPendingCardDrop();
      return;
    }
    // Skip card drop-in when an axis or slot itself is being dragged
    if (this.activeAxisDrag.size > 0 || this.activeSlotDrag.size > 0) {
      this.clearPendingCardDrop();
      return;
    }

    const draggedNodes = this.getDraggedNormalCards(canvas, draggedNode);
    if (draggedNodes.length === 0) {
      this.clearPendingCardDrop();
      return;
    }

    // Lazily initialize origins on first move tick if dragging-state-changed didn't pre-populate
    if (!this.activeCardDrag || this.activeCardDrag.canvas !== canvas) {
      this.draggedCardOrigins.clear();
      for (const c of draggedNodes) {
        this.draggedCardOrigins.set(c.id, this.findCardOwningSlot(canvas, c, true));
      }
      this.activeCardDrag = {
        canvas,
        draggedNodes,
        releasedCardIds: new Set()
      };
    } else {
      this.activeCardDrag.draggedNodes = draggedNodes;
      for (const c of draggedNodes) {
        if (!this.draggedCardOrigins.has(c.id)) {
          this.draggedCardOrigins.set(c.id, this.findCardOwningSlot(canvas, c, true));
        }
      }
    }

    // Combined bounding box of dragged card(s)
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const c of draggedNodes) {
      if (c.x < minX) minX = c.x;
      if (c.y < minY) minY = c.y;
      if (c.x + c.width > maxX) maxX = c.x + c.width;
      if (c.y + c.height > maxY) maxY = c.y + c.height;
    }
    const draggedRect = {
      x: minX,
      y: minY,
      width: Math.max(1, maxX - minX),
      height: Math.max(1, maxY - minY)
    };

    // Gather all timeline slot candidates on canvas
    const candidates = [];
    for (const axisNode of canvas.nodes.values()) {
      if (!this.isTimelineAxisNode(axisNode)) continue;
      const meta = axisNode.getData().ceTimeline;
      if (!meta || !Array.isArray(meta.entries)) continue;
      for (const entry of meta.entries) {
        const slotNode = entry.slotNodeId ? canvas.nodes.get(entry.slotNodeId) : null;
        if (!slotNode || !slotNode.nodeEl) continue;
        candidates.push({
          axisId: axisNode.id,
          axisNode,
          entryId: entry.id,
          slotNodeId: slotNode.id,
          slotNode,
          label: entry.label || "",
          rect: { x: slotNode.x, y: slotNode.y, width: slotNode.width, height: slotNode.height }
        });
      }
    }

    const bestTarget = findBestTimelineSlotDropTarget(draggedRect, candidates, TIMELINE_DROP_HIT_MARGIN);

    if (bestTarget) {
      // Skip drop hint if EVERY dragged card already originated inside this exact same slot
      const allAlreadyInSameSlot = draggedNodes.every((c) => {
        const origin = this.draggedCardOrigins.get(c.id);
        return Boolean(origin && origin.slotNodeId === bestTarget.slotNodeId);
      });

      for (const c of draggedNodes) {
        this.activeCardDrag.releasedCardIds.delete(c.id);
      }

      if (allAlreadyInSameSlot) {
        this.clearPendingCardDrop();
      } else {
        this.showCardDropHint(canvas, bestTarget, draggedNodes);
      }
      return;
    }

    // No target slot hovered: clear green hint and check for drag-out release
    this.clearPendingCardDrop();
    for (const c of draggedNodes) {
      const origin = this.draggedCardOrigins.get(c.id);
      if (!origin) continue;
      const originSlot = canvas.nodes.get(origin.slotNodeId);
      if (!originSlot) continue;
      const outside = isCardOutsideTimelineSlot(
        { x: c.x, y: c.y, width: c.width, height: c.height },
        { x: originSlot.x, y: originSlot.y, width: originSlot.width, height: originSlot.height },
        TIMELINE_DROP_HIT_MARGIN
      );
      if (outside) {
        this.activeCardDrag.releasedCardIds.add(c.id);
      } else {
        this.activeCardDrag.releasedCardIds.delete(c.id);
      }
    }
  }

  showCardDropHint(canvas, target, draggedNodes) {
    const slotNode = target.slotNode;
    if (!slotNode || !slotNode.nodeEl) return;

    const label = target.label || "";
    const count = draggedNodes.length;
    const hintText = count > 1
      ? this.tr(`+ 松开加入 ${count} 张卡片到「${label}」`, `+ Drop ${count} cards into "${label}"`)
      : this.tr(`+ 松开加入「${label}」`, `+ Drop to add to "${label}"`);

    if (
      this.pendingCardDrop &&
      this.pendingCardDrop.slotNode === slotNode &&
      this.pendingCardDrop.hintEl &&
      slotNode.nodeEl.contains(this.pendingCardDrop.hintEl)
    ) {
      this.pendingCardDrop.draggedNodes = draggedNodes;
      if (this.pendingCardDrop.hintEl.textContent !== hintText) {
        this.pendingCardDrop.hintEl.textContent = hintText;
      }
      return;
    }

    this.clearPendingCardDrop();

    slotNode.nodeEl.classList.add("ce-timeline-slot-drop-target");
    const hintEl = slotNode.nodeEl.ownerDocument.createElement("div");
    hintEl.className = "ce-timeline-drop-hint";
    hintEl.textContent = hintText;
    slotNode.nodeEl.appendChild(hintEl);

    this.pendingCardDrop = {
      canvas,
      axisNode: target.axisNode,
      entryId: target.entryId,
      slotNode,
      draggedNodes,
      hintEl
    };
  }

  clearPendingCardDrop() {
    if (!this.pendingCardDrop) return;
    const { slotNode, hintEl } = this.pendingCardDrop;
    if (hintEl && hintEl.parentNode) {
      hintEl.remove();
    }
    if (slotNode && slotNode.nodeEl) {
      slotNode.nodeEl.classList.remove("ce-timeline-slot-drop-target");
    }
    this.pendingCardDrop = null;
  }

  removeCardIdsFromAxis(axisNode, cardIdSet) {
    if (!axisNode || !cardIdSet || cardIdSet.size === 0) return false;
    const data = axisNode.getData();
    const meta = data && data.ceTimeline;
    if (!meta || !Array.isArray(meta.entries)) return false;

    let changed = false;
    const nextEntries = meta.entries.map((entry) => {
      if (!Array.isArray(entry.cardIds) || entry.cardIds.length === 0) return entry;
      const filtered = entry.cardIds.filter((id) => !cardIdSet.has(id));
      if (filtered.length !== entry.cardIds.length) {
        changed = true;
        return { ...entry, cardIds: filtered, cardCount: filtered.length };
      }
      return entry;
    });

    if (changed) {
      const prevReflowing = this.isReflowing;
      this.isReflowing = true;
      try {
        axisNode.setData({ ...data, ceTimeline: { ...meta, entries: nextEntries } });
      } finally {
        this.isReflowing = prevReflowing;
      }
    }
    return changed;
  }

  finalizeCardDrag(canvas, fallbackNode) {
    const pending = this.pendingCardDrop;
    const dragState = this.activeCardDrag;
    const origins = new Map(this.draggedCardOrigins);

    this.clearPendingCardDrop();
    if (dragState && dragState.canvas === canvas) {
      this.activeCardDrag = null;
      this.draggedCardOrigins.clear();
    }

    // 1. Active green drop target -> snap dropped card(s) neatly inside target slot & reflow
    if (pending && pending.canvas === canvas) {
      const { axisNode, entryId, slotNode, draggedNodes } = pending;
      if (axisNode && slotNode && canvas.nodes.has(axisNode.id) && canvas.nodes.has(slotNode.id)) {
        const droppedCards = draggedNodes.filter((n) => n && canvas.nodes.has(n.id));
        if (droppedCards.length > 0) {
          const droppedIds = new Set(droppedCards.map((c) => c.id));
          const affectedAxisIds = new Set([axisNode.id]);

          // Remove dropped IDs from any previous slot's cardIds across all axes
          for (const otherAxis of canvas.nodes.values()) {
            if (!this.isTimelineAxisNode(otherAxis)) continue;
            if (this.removeCardIdsFromAxis(otherAxis, droppedIds)) {
              affectedAxisIds.add(otherAxis.id);
            }
          }

          const aData = axisNode.getData();
          const aMeta = aData && aData.ceTimeline;
          const targetEntry = aMeta && Array.isArray(aMeta.entries)
            ? aMeta.entries.find((e) => e.id === entryId)
            : null;

          if (targetEntry) {
            const pad = Math.max(8, Number(aMeta.cardPadding) || Number(this.getSetting("timelineCardPadding")) || 16);
            const existingChildren = this.getEntryChildCards(canvas, axisNode, targetEntry, slotNode, droppedIds);
            const existingRects = existingChildren.map((c) => ({ x: c.x, y: c.y, width: c.width, height: c.height }));
            const slotRect = { x: slotNode.x, y: slotNode.y, width: slotNode.width, height: slotNode.height };
            const dropPositions = computeTimelineCardDropPositions(
              slotRect,
              existingRects,
              droppedCards.map((c) => ({ width: c.width, height: c.height })),
              pad,
              TIMELINE_CARD_STACK_GAP
            );

            this.isReflowing = true;
            try {
              for (let i = 0; i < droppedCards.length; i++) {
                this.moveNodePosition(droppedCards[i], dropPositions[i].x, dropPositions[i].y);
              }
              const mergedIds = Array.from(new Set([
                ...existingChildren.map((c) => c.id),
                ...droppedCards.map((c) => c.id)
              ]));
              const nextEntries = aMeta.entries.map((e) =>
                e.id === entryId ? { ...e, cardIds: mergedIds, cardCount: mergedIds.length } : e
              );
              axisNode.setData({ ...aData, ceTimeline: { ...aMeta, entries: nextEntries } });
            } finally {
              this.isReflowing = false;
            }

            // Immediately reflow target axis so slot auto-resizes & cascades subsequent slots
            this.reflowAxis(canvas, axisNode);
            // Also shrink any other axis that lost a card
            for (const otherAxisId of affectedAxisIds) {
              if (otherAxisId === axisNode.id) continue;
              const otherAxis = canvas.nodes.get(otherAxisId);
              if (otherAxis && this.isTimelineAxisNode(otherAxis)) {
                this.reflowAxis(canvas, otherAxis, droppedIds);
              }
            }
          }
        }
      }
      return true;
    }

    // 2. Card(s) dragged OUT of a previous slot -> detach cleanly and shrink old slot without snapping back
    const candidatesToCheck = dragState && dragState.canvas === canvas
      ? dragState.draggedNodes
      : (fallbackNode && !this.isTimelineAxisNode(fallbackNode) && !this.isTimelineSlotNode(fallbackNode) ? [fallbackNode] : []);

    if (candidatesToCheck.length > 0) {
      const releasedByAxis = new Map();
      for (const c of candidatesToCheck) {
        if (!c || !canvas.nodes.has(c.id)) continue;
        const origin = origins.has(c.id) ? origins.get(c.id) : this.findCardOwningSlot(canvas, c, true);
        if (!origin) continue;
        const originSlot = canvas.nodes.get(origin.slotNodeId);
        if (!originSlot) continue;
        const markedReleased = Boolean(dragState && dragState.releasedCardIds && dragState.releasedCardIds.has(c.id));
        const outsideNow = isCardOutsideTimelineSlot(
          { x: c.x, y: c.y, width: c.width, height: c.height },
          { x: originSlot.x, y: originSlot.y, width: originSlot.width, height: originSlot.height },
          TIMELINE_DROP_HIT_MARGIN
        );
        if (markedReleased || outsideNow) {
          if (!releasedByAxis.has(origin.axisId)) releasedByAxis.set(origin.axisId, new Set());
          releasedByAxis.get(origin.axisId).add(c.id);
        }
      }

      if (releasedByAxis.size > 0) {
        for (const [axisId, releasedSet] of releasedByAxis.entries()) {
          const axisNode = canvas.nodes.get(axisId);
          if (!axisNode || !this.isTimelineAxisNode(axisNode)) continue;
          this.removeCardIdsFromAxis(axisNode, releasedSet);
          this.reflowAxis(canvas, axisNode, releasedSet);
        }
        return true;
      }

      // Keyboard nudge or in-slot move when ended
      if (fallbackNode && this.getSetting("timelineAutoReflow")) {
        this.scheduleReflow(canvas);
      }
    }

    return false;
  }

  scheduleReflow(canvas) {
    if (!canvas || !canvas.wrapperEl || canvas._ceApplyingHistory) return;
    const prevTimer = this.reflowTimers.get(canvas.wrapperEl);
    if (prevTimer) window.clearTimeout(prevTimer);
    const timer = window.setTimeout(() => {
      this.reflowTimers.delete(canvas.wrapperEl);
      if (canvas._ceApplyingHistory || canvas.isDragging || this.activeAxisDrag.size > 0 || this.activeCardDrag) return;
      this.reflowAllAxes(canvas, { historyMode: "merge" });
    }, 60);
    this.reflowTimers.set(canvas.wrapperEl, timer);
  }

  migrateTimelineMetaIfNeeded(axisNode) {
    if (!axisNode || typeof axisNode.getData !== "function") return false;
    const data = axisNode.getData();
    const meta = data && data.ceTimeline;
    if (!meta || meta.role !== "axis") return false;
    const version = Number(meta.version) || 0;
    if (version >= 2) return false;

    const nextMeta = { ...meta, version: 2 };
    let needsReflow = false;
    if (Number(meta.slotGapFromAxis) === 28) {
      nextMeta.slotGapFromAxis = 6;
      needsReflow = true;
    }

    const prevReflowing = this.isReflowing;
    this.isReflowing = true;
    try {
      axisNode.setData({ ...data, ceTimeline: nextMeta });
    } finally {
      this.isReflowing = prevReflowing;
    }
    return needsReflow;
  }

  syncInteractionLayerForAxis(canvas, targetNode) {
    const interactionEl = canvas && canvas.nodeInteractionLayer && canvas.nodeInteractionLayer.interactionEl;
    if (!interactionEl) return;
    if (targetNode && this.isTimelineAxisNode(targetNode)) {
      if (typeof interactionEl.setAttribute === "function") {
        interactionEl.setAttribute("data-ce-timeline-axis", "true");
      }
    } else if (typeof interactionEl.removeAttribute === "function") {
      interactionEl.removeAttribute("data-ce-timeline-axis");
    }
  }

  hasAxisThicknessMismatch(axisNode) {
    if (!axisNode || typeof axisNode.getData !== "function") return false;
    const data = axisNode.getData();
    const meta = data && data.ceTimeline;
    if (!meta || meta.role !== "axis") return false;
    const isVert = meta.orientation !== "horizontal";
    return isVert
      ? Math.abs(axisNode.width - TIMELINE_AXIS_THICKNESS_V) >= 1
      : Math.abs(axisNode.height - TIMELINE_AXIS_THICKNESS_H) >= 1;
  }

  needsAxisGeometryHeal(canvas, axisNode) {
    if (!canvas || !axisNode || typeof axisNode.getData !== "function") return false;
    if (this.hasAxisThicknessMismatch(axisNode)) return true;

    const data = axisNode.getData();
    const meta = data && data.ceTimeline;
    if (!meta || meta.role !== "axis") return false;

    const isVert = meta.orientation !== "horizontal";
    const expectedThickness = isVert ? TIMELINE_AXIS_THICKNESS_V : TIMELINE_AXIS_THICKNESS_H;
    const slotGap = resolveTimelineSlotGap(meta.slotGapFromAxis, 6);
    const expectedCross = isVert
      ? axisNode.x + expectedThickness + slotGap
      : axisNode.y + expectedThickness + slotGap;

    const entries = Array.isArray(meta.entries) ? meta.entries : [];
    for (const entry of entries) {
      const slotNode = entry.slotNodeId ? canvas.nodes.get(entry.slotNodeId) : null;
      if (!slotNode) continue;
      const actualCross = isVert ? slotNode.x : slotNode.y;
      if (Math.abs(actualCross - expectedCross) >= 2) return true;
    }
    return false;
  }

  setHoveredTimelineSlot(canvas, nextSlotNode, resetLast) {
    if (!canvas) return;
    if (resetLast && this.hoverLastNodeElByCanvas) {
      this.hoverLastNodeElByCanvas.delete(canvas);
    }
    const prevSlot = this.hoveredSlotByCanvas.get(canvas) || null;
    if (prevSlot === nextSlotNode) {
      if (nextSlotNode && nextSlotNode.nodeEl && nextSlotNode.nodeEl.classList) {
        nextSlotNode.nodeEl.classList.add("ce-timeline-slot-card-hovered");
      }
      return;
    }
    if (prevSlot && prevSlot.nodeEl && prevSlot.nodeEl.classList) {
      prevSlot.nodeEl.classList.remove("ce-timeline-slot-card-hovered");
    }
    if (nextSlotNode && nextSlotNode.nodeEl && nextSlotNode.nodeEl.classList) {
      nextSlotNode.nodeEl.classList.add("ce-timeline-slot-card-hovered");
      this.hoveredSlotByCanvas.set(canvas, nextSlotNode);
    } else {
      this.hoveredSlotByCanvas.delete(canvas);
    }
  }

  findNodeByElement(canvas, nodeEl) {
    if (!canvas || !canvas.nodes || !nodeEl) return null;
    for (const node of canvas.nodes.values()) {
      if (node && node.nodeEl === nodeEl) return node;
    }
    return null;
  }

  handleSlotHoverPointerOver(canvas, event) {
    if (!canvas || canvas.readonly || canvas.isDragging || this.activeAxisDrag.size > 0 || this.activeCardDrag) {
      this.setHoveredTimelineSlot(canvas, null);
      return;
    }
    const target = event && event.target;
    const nodeEl = target && typeof target.closest === "function" ? target.closest(".canvas-node") : null;
    if (!nodeEl) {
      this.setHoveredTimelineSlot(canvas, null);
      return;
    }
    if (nodeEl.classList && nodeEl.classList.contains("ce-timeline-slot")) {
      const slotNode = this.findNodeByElement(canvas, nodeEl);
      this.setHoveredTimelineSlot(canvas, slotNode || null);
      return;
    }
    if (nodeEl.classList && nodeEl.classList.contains("ce-timeline-axis")) {
      this.setHoveredTimelineSlot(canvas, null);
      return;
    }
    const cardNode = this.findNodeByElement(canvas, nodeEl);
    if (!cardNode || this.isTimelineAxisNode(cardNode) || this.isTimelineSlotNode(cardNode)) {
      this.setHoveredTimelineSlot(canvas, null);
      return;
    }
    const owner = this.findCardOwningSlot(canvas, cardNode, true);
    const ownerSlot = owner && owner.slotNodeId ? canvas.nodes.get(owner.slotNodeId) : null;
    this.setHoveredTimelineSlot(canvas, ownerSlot || null);
  }

  ensureSlotHoverTracking(canvas) {
    const wrapperEl = canvas && canvas.wrapperEl;
    if (!wrapperEl || this.hoverBoundWrappers.has(wrapperEl)) return;
    this.hoverBoundWrappers.add(wrapperEl);

    const onPointerOver = (event) => {
      if (canvas.readonly || canvas.isDragging || this.activeAxisDrag.size > 0 || this.activeCardDrag) {
        this.setHoveredTimelineSlot(canvas, null, true);
        return;
      }
      const target = event && event.target;
      const nodeEl = target && typeof target.closest === "function" ? target.closest(".canvas-node") : null;
      if (this.hoverLastNodeElByCanvas.has(canvas) && this.hoverLastNodeElByCanvas.get(canvas) === nodeEl) return;
      this.hoverLastNodeElByCanvas.set(canvas, nodeEl);
      this.handleSlotHoverPointerOver(canvas, event);
    };
    const onPointerLeave = () => {
      this.setHoveredTimelineSlot(canvas, null, true);
    };

    wrapperEl.addEventListener("pointerover", onPointerOver);
    wrapperEl.addEventListener("pointerleave", onPointerLeave);
    this.hoverCleanupFns.set(wrapperEl, () => {
      wrapperEl.removeEventListener("pointerover", onPointerOver);
      wrapperEl.removeEventListener("pointerleave", onPointerLeave);
      this.hoverBoundWrappers.delete(wrapperEl);
      this.setHoveredTimelineSlot(canvas, null, true);
    });
  }

  syncAllAxes(canvas, doReflow) {
    if (!canvas || !canvas.nodes) return;
    if (canvas._ceApplyingHistory) {
      this.onHistoryRestored(canvas);
      return;
    }
    this.ensureSlotHoverTracking(canvas);
    if (canvas.nodeInteractionLayer && canvas.nodeInteractionLayer.target) {
      this.syncInteractionLayerForAxis(canvas, canvas.nodeInteractionLayer.target);
    }
    for (const node of canvas.nodes.values()) {
      if (this.isTimelineAxisNode(node)) {
        this.rememberAxisPosition(node);
        const migrated = !canvas.readonly && this.migrateTimelineMetaIfNeeded(node);
        const needsHeal = !canvas.readonly && this.needsAxisGeometryHeal(canvas, node);
        if (doReflow || migrated || needsHeal) {
          this.reflowAxis(canvas, node, null, doReflow ? null : { historyMode: "merge" });
        } else {
          this.renderAxisOverlay(canvas, node);
        }
      } else if (this.isTimelineSlotNode(node)) {
        this.decorateSlotNode(node, canvas);
      }
    }
  }

  reflowAllAxes(canvas, options) {
    if (!canvas || !canvas.nodes || this.isReflowing || canvas._ceApplyingHistory) return;
    for (const node of canvas.nodes.values()) {
      if (this.isTimelineAxisNode(node)) {
        this.reflowAxis(canvas, node, null, options);
      }
    }
  }

  createTimeline(canvas, orientationOverride, posOverride) {
    if (!canvas) return null;
    const orientation = orientationOverride || this.getSetting("timelineDefaultOrientation") || "vertical";
    const isVert = orientation === "vertical";
    const axisNode = this.runTimelineHistoryTransaction(canvas, () => {
      const width = isVert ? TIMELINE_AXIS_THICKNESS_V : 760;
      const height = isVert ? 680 : TIMELINE_AXIS_THICKNESS_H;
      const pos = posOverride && Number.isFinite(posOverride.x) && Number.isFinite(posOverride.y)
        ? { x: posOverride.x, y: posOverride.y }
        : CanvasHelper.getCenterCoordinates(canvas, { width, height });

      const startDate = String(this.getSetting("timelineDefaultStartDate") || "2026-01-01");
      const stepCount = Math.max(1, Number(this.getSetting("timelineDefaultStepCount")) || 1);
      const stepUnit = String(this.getSetting("timelineDefaultStepUnit") || "day");

      const createdAxis = canvas.createTextNode({
        pos: { x: Math.round(pos.x), y: Math.round(pos.y) },
        size: { width, height },
        text: "",
        focus: false
      });

      const meta = {
        role: "axis",
        version: 2,
        orientation,
        minGapPx: Math.max(8, Number(this.getSetting("timelineDefaultMinGapPx")) || 36),
        slotGapFromAxis: resolveTimelineSlotGap(this.getSetting("timelineSlotGapFromAxis"), 6),
        defaultSlotWidth: Math.max(140, Number(this.getSetting("timelineDefaultSlotWidth")) || 360),
        defaultSlotHeight: Math.max(70, Number(this.getSetting("timelineDefaultSlotHeight")) || 140),
        cardPadding: Math.max(8, Number(this.getSetting("timelineCardPadding")) || 16),
        defaultStepCount: stepCount,
        defaultStepUnit: stepUnit,
        accentColor: String(this.getSetting("timelineAccentColor") || "#10b981"),
        entries: []
      };

      createdAxis.setData({
        ...createdAxis.getData(),
        text: "",
        ceTimeline: meta
      });
      this.rememberAxisPosition(createdAxis);

      // Create initial 2 date entries so the user immediately sees the timeline structure
      this.addDateEntry(canvas, createdAxis, { label: startDate, offset: TIMELINE_START_PADDING, skipReflow: true });
      const secondLabel = addTimelineDateStep(startDate, stepCount, stepUnit, 1);
      const firstSpan = isVert ? meta.defaultSlotHeight : meta.defaultSlotWidth;
      this.addDateEntry(canvas, createdAxis, {
        label: secondLabel,
        offset: TIMELINE_START_PADDING + firstSpan + meta.minGapPx,
        skipReflow: true
      });

      this.reflowAxis(canvas, createdAxis);
      return createdAxis;
    });

    const NoticeCtor = typeof import_obsidian53 !== "undefined" ? import_obsidian53.Notice : null;
    if (NoticeCtor) {
      new NoticeCtor(this.tr(
        `已创建${isVert ? "竖向" : "横向"}时间轴（双击轴线可快速等距新增日期，右键打开管理菜单）`,
        `Created ${orientation} timeline (double-click axis to quick-add dates, right-click for menu)`
      ));
    }
    return axisNode;
  }

  addDateEntry(canvas, axisNode, opts) {
    return this.runTimelineHistoryTransaction(canvas, () => {
      const data = axisNode.getData();
      const meta = data && data.ceTimeline;
      if (!meta || meta.role !== "axis") return null;

      const entries = Array.isArray(meta.entries) ? [...meta.entries] : [];
      const orientation = meta.orientation === "horizontal" ? "horizontal" : "vertical";
      const defaultW = Math.max(140, Number(meta.defaultSlotWidth) || 360);
      const defaultH = Math.max(70, Number(meta.defaultSlotHeight) || 140);
      const slotGap = resolveTimelineSlotGap(meta.slotGapFromAxis, 6);

      const label = opts && opts.label
        ? String(opts.label)
        : inferTimelineNextDateLabel(
            entries,
            String(this.getSetting("timelineDefaultStartDate") || "2026-01-01"),
            meta.defaultStepCount || this.getSetting("timelineDefaultStepCount") || 1,
            meta.defaultStepUnit || this.getSetting("timelineDefaultStepUnit") || "day"
          );

      let offset = opts && Number.isFinite(opts.offset) ? opts.offset : null;
      if (offset === null) {
        if (entries.length === 0) {
          offset = TIMELINE_START_PADDING;
        } else if (entries.length === 1) {
          const prevSlot = canvas.nodes.get(entries[0].slotNodeId);
          const prevSpan = orientation === "vertical"
            ? (prevSlot ? prevSlot.height : defaultH)
            : (prevSlot ? prevSlot.width : defaultW);
          offset = (Number(entries[0].offset) || TIMELINE_START_PADDING) + prevSpan + (Number(meta.minGapPx) || 36);
        } else {
          const sorted = [...entries].sort((a, b) => (Number(a.offset) || 0) - (Number(b.offset) || 0));
          const last = sorted[sorted.length - 1];
          const prev = sorted[sorted.length - 2];
          const lastGap = Math.max(
            (orientation === "vertical" ? defaultH : defaultW) + (Number(meta.minGapPx) || 36),
            (Number(last.actualOffset != null ? last.actualOffset : last.offset) || 0) -
            (Number(prev.actualOffset != null ? prev.actualOffset : prev.offset) || 0)
          );
          offset = (Number(last.actualOffset != null ? last.actualOffset : last.offset) || 0) + lastGap;
        }
      }

      const entryId = this.makeId("tle");
      const slotX = orientation === "vertical"
        ? axisNode.x + axisNode.width + slotGap
        : axisNode.x + offset;
      const slotY = orientation === "vertical"
        ? axisNode.y + offset
        : axisNode.y + axisNode.height + slotGap;

      const slotNode = canvas.createGroupNode({
        pos: { x: Math.round(slotX), y: Math.round(slotY) },
        size: { width: defaultW, height: defaultH },
        label
      });

      slotNode.setData({
        ...slotNode.getData(),
        label,
        ceTimeline: {
          role: "slot",
          axisNodeId: axisNode.id,
          entryId
        }
      });
      this.decorateSlotNode(slotNode, canvas, axisNode);

      const newEntry = {
        id: entryId,
        label,
        subtitle: "",
        offset: Math.max(TIMELINE_START_PADDING, Math.round(offset)),
        actualOffset: Math.max(TIMELINE_START_PADDING, Math.round(offset)),
        slotNodeId: slotNode.id,
        cardIds: [],
        cardCount: 0
      };

      entries.push(newEntry);
      entries.sort((a, b) => (Number(a.offset) || 0) - (Number(b.offset) || 0));

      axisNode.setData({
        ...data,
        ceTimeline: {
          ...meta,
          entries
        }
      });

      if (!opts || !opts.skipReflow) {
        this.reflowAxis(canvas, axisNode);
      }
      return newEntry;
    });
  }

  deleteDateEntry(canvas, axisNode, entryId) {
    this.runTimelineHistoryTransaction(canvas, () => {
      const data = axisNode.getData();
      const meta = data && data.ceTimeline;
      if (!meta || !Array.isArray(meta.entries)) return;

      const idx = meta.entries.findIndex((e) => e.id === entryId);
      if (idx < 0) return;

      const entry = meta.entries[idx];
      const slotNode = entry.slotNodeId ? canvas.nodes.get(entry.slotNodeId) : null;
      const removeCards = Boolean(this.getSetting("timelineDeleteRemovesCards"));

      this.isReflowing = true;
      try {
        if (slotNode) {
          if (removeCards) {
            const children = this.getEntryChildCards(canvas, axisNode, entry, slotNode);
            for (const child of children) {
              if (typeof canvas.removeNode === "function") canvas.removeNode(child);
            }
          }
          if (typeof canvas.removeNode === "function") canvas.removeNode(slotNode);
        }

        const nextEntries = meta.entries.filter((e) => e.id !== entryId);
        axisNode.setData({
          ...data,
          ceTimeline: {
            ...meta,
            entries: nextEntries
          }
        });

        if (this.selectedEntry && this.selectedEntry.entryId === entryId) {
          this.selectedEntry = null;
        }
      } finally {
        this.isReflowing = false;
      }

      this.reflowAxis(canvas, axisNode);
    });
  }

  deleteTimeline(canvas, axisNode) {
    this.runTimelineHistoryTransaction(canvas, () => {
      const data = axisNode.getData();
      const meta = data && data.ceTimeline;
      const removeCards = Boolean(this.getSetting("timelineDeleteRemovesCards"));
      this.isReflowing = true;
      try {
        if (meta && Array.isArray(meta.entries)) {
          const removedCardIds = new Set();
          for (const entry of meta.entries) {
            const slotNode = entry.slotNodeId ? canvas.nodes.get(entry.slotNodeId) : null;
            if (slotNode) {
              if (removeCards) {
                const children = this.getEntryChildCards(canvas, axisNode, entry, slotNode, null, removedCardIds);
                for (const child of children) {
                  removedCardIds.add(child.id);
                  if (typeof canvas.removeNode === "function") canvas.removeNode(child);
                }
              }
              if (typeof canvas.removeNode === "function") canvas.removeNode(slotNode);
            }
          }
        }
        if (typeof canvas.removeNode === "function") canvas.removeNode(axisNode);
        this.axisPositions.delete(axisNode.id);
        if (this.selectedEntry && this.selectedEntry.axisId === axisNode.id) {
          this.selectedEntry = null;
        }
      } finally {
        this.isReflowing = false;
      }
    });
  }

  getSlotChildCards(canvas, slotRect, axisNodeId) {
    const out = [];
    const tol = 8;
    for (const node of canvas.nodes.values()) {
      if (node.id === axisNodeId) continue;
      if (this.isTimelineAxisNode(node) || this.isTimelineSlotNode(node)) continue;
      const cx = node.x + node.width / 2;
      const cy = node.y + node.height / 2;
      if (
        cx >= slotRect.x - tol &&
        cx <= slotRect.x + slotRect.width + tol &&
        cy >= slotRect.y - tol &&
        cy <= slotRect.y + slotRect.height + tol
      ) {
        out.push(node);
      }
    }
    return out;
  }

  getEntryChildCards(canvas, axisNode, entry, slotNode, excludeCardIds, alreadyClaimedIds) {
    const out = [];
    const seen = new Set();
    const isValidCard = (cardNode) => {
      if (!cardNode || cardNode.id === axisNode.id) return false;
      if (this.isTimelineAxisNode(cardNode) || this.isTimelineSlotNode(cardNode)) return false;
      if (seen.has(cardNode.id)) return false;
      if (excludeCardIds && excludeCardIds.has(cardNode.id)) return false;
      if (alreadyClaimedIds && alreadyClaimedIds.has(cardNode.id)) return false;
      return true;
    };

    if (entry && Array.isArray(entry.cardIds)) {
      for (const cid of entry.cardIds) {
        if (!cid) continue;
        const cardNode = canvas.nodes.get(cid);
        if (isValidCard(cardNode)) {
          seen.add(cardNode.id);
          out.push(cardNode);
        }
      }
    }

    if (slotNode) {
      const geo = this.getSlotChildCards(
        canvas,
        { x: slotNode.x, y: slotNode.y, width: slotNode.width, height: slotNode.height },
        axisNode.id
      );
      for (const cardNode of geo) {
        if (isValidCard(cardNode)) {
          seen.add(cardNode.id);
          out.push(cardNode);
        }
      }
    }

    return out;
  }

  reflowAxis(canvas, axisNode, excludeCardIds, options) {
    if (!canvas || !axisNode || this.isReflowing || canvas._ceApplyingHistory) return false;
    let didMutate = false;
    if (!canvas.readonly && this.migrateTimelineMetaIfNeeded(axisNode)) {
      didMutate = true;
    }
    const data = axisNode.getData();
    const meta = data && data.ceTimeline;
    if (!meta || meta.role !== "axis") return false;

    const entries = Array.isArray(meta.entries) ? [...meta.entries] : [];
    const pad = Math.max(8, Number(meta.cardPadding) || Number(this.getSetting("timelineCardPadding")) || 16);
    const defaultW = Math.max(140, Number(meta.defaultSlotWidth) || 360);
    const defaultH = Math.max(70, Number(meta.defaultSlotHeight) || 140);
    const excluded = excludeCardIds instanceof Set ? excludeCardIds : null;

    // 1. Collect valid entries & build explicit card ownership map so geometric checks don't steal tracked cards
    const validEntries = [];
    const explicitOwnerByCardId = new Map();
    for (const entry of entries) {
      const slotNode = entry.slotNodeId ? canvas.nodes.get(entry.slotNodeId) : null;
      if (!slotNode) continue;
      validEntries.push(entry);
      if (Array.isArray(entry.cardIds)) {
        for (const cid of entry.cardIds) {
          if (!cid || (excluded && excluded.has(cid)) || explicitOwnerByCardId.has(cid)) continue;
          const cardNode = canvas.nodes.get(cid);
          if (cardNode && cardNode.id !== axisNode.id && !this.isTimelineAxisNode(cardNode) && !this.isTimelineSlotNode(cardNode)) {
            explicitOwnerByCardId.set(cid, entry.id);
          }
        }
      }
    }

    // 2. Capture child cards per slot (explicit + geometric, deduplicated) & measure adaptive dimensions
    const claimedCardIds = new Set();
    const slotSnapshot = new Map();
    const slotSizesById = {};

    for (const entry of validEntries) {
      const slotNode = canvas.nodes.get(entry.slotNodeId);
      const oldRect = { x: slotNode.x, y: slotNode.y, width: slotNode.width, height: slotNode.height };
      const children = [];

      if (Array.isArray(entry.cardIds)) {
        for (const cid of entry.cardIds) {
          if (!cid || claimedCardIds.has(cid) || (excluded && excluded.has(cid))) continue;
          if (explicitOwnerByCardId.get(cid) !== entry.id) continue;
          const cardNode = canvas.nodes.get(cid);
          if (!cardNode || cardNode.id === axisNode.id || this.isTimelineAxisNode(cardNode) || this.isTimelineSlotNode(cardNode)) {
            continue;
          }
          claimedCardIds.add(cid);
          children.push(cardNode);
        }
      }

      const geoChildren = this.getSlotChildCards(canvas, oldRect, axisNode.id);
      for (const cardNode of geoChildren) {
        if (claimedCardIds.has(cardNode.id) || (excluded && excluded.has(cardNode.id))) continue;
        const explicitOwner = explicitOwnerByCardId.get(cardNode.id);
        if (explicitOwner && explicitOwner !== entry.id) continue;
        claimedCardIds.add(cardNode.id);
        children.push(cardNode);
      }

      let measuredW = defaultW;
      let measuredH = defaultH;
      const childRel = [];

      if (children.length > 0) {
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const c of children) {
          if (c.x < minX) minX = c.x;
          if (c.y < minY) minY = c.y;
          if (c.x + c.width > maxX) maxX = c.x + c.width;
          if (c.y + c.height > maxY) maxY = c.y + c.height;
        }
        measuredW = Math.max(defaultW, Math.ceil((maxX - minX) + pad * 2));
        measuredH = Math.max(defaultH, Math.ceil((maxY - minY) + pad * 2));
        for (const c of children) {
          childRel.push({
            node: c,
            relX: (c.x - minX) + pad,
            relY: (c.y - minY) + pad
          });
        }
      }

      slotSizesById[slotNode.id] = { width: measuredW, height: measuredH };
      slotSnapshot.set(slotNode.id, {
        slotNode,
        childRel,
        cardIds: children.map((c) => c.id),
        cardCount: children.length
      });
    }

    // 3. Compute cascade layout
    const axisRect = { x: axisNode.x, y: axisNode.y, width: axisNode.width, height: axisNode.height };
    const layout = computeTimelineCascadeLayout(axisRect, { ...meta, entries: validEntries }, slotSizesById);

    // 4. Apply all geometry updates cleanly
    this.isReflowing = true;
    try {
      const placementByEntryId = new Map();
      for (const p of layout.placements) placementByEntryId.set(p.entryId, p);

      const updatedEntries = validEntries.map((entry) => {
        const p = placementByEntryId.get(entry.id);
        const snap = entry.slotNodeId ? slotSnapshot.get(entry.slotNodeId) : null;
        if (p && snap) {
          const sData = snap.slotNode.getData();
          const nextX = Math.round(p.slotX);
          const nextY = Math.round(p.slotY);
          const nextW = Math.round(p.slotWidth);
          const nextH = Math.round(p.slotHeight);

          if (
            sData.x !== nextX ||
            sData.y !== nextY ||
            sData.width !== nextW ||
            sData.height !== nextH ||
            sData.label !== entry.label
          ) {
            didMutate = true;
            snap.slotNode.setData({
              ...sData,
              x: nextX,
              y: nextY,
              width: nextW,
              height: nextH,
              label: entry.label
            });
          }

          for (const item of snap.childRel) {
            const cx = Math.round(nextX + item.relX);
            const cy = Math.round(nextY + item.relY);
            if (this.moveNodePosition(item.node, cx, cy)) didMutate = true;
          }
          this.decorateSlotNode(snap.slotNode, canvas, axisNode);
        }

        return {
          ...entry,
          actualOffset: p ? Math.round(p.actualOffset) : entry.offset,
          cardIds: snap ? snap.cardIds : [],
          cardCount: snap ? snap.cardCount : 0
        };
      });

      const nextAxisW = Math.round(layout.nextAxisWidth);
      const nextAxisH = Math.round(layout.nextAxisHeight);
      const entriesChanged = JSON.stringify(updatedEntries) !== JSON.stringify(meta.entries);
      if (data.width !== nextAxisW || data.height !== nextAxisH || entriesChanged) {
        didMutate = true;
        axisNode.setData({
          ...data,
          width: nextAxisW,
          height: nextAxisH,
          ceTimeline: {
            ...meta,
            entries: updatedEntries
          }
        });
      }

      this.rememberAxisPosition(axisNode);
      this.renderAxisOverlay(canvas, axisNode);
      if (this.historyTxDepth === 0 && !canvas._ceApplyingHistory) {
        if (options && options.historyMode === "merge") {
          if (didMutate) this.mergeTimelineHistoryHead(canvas);
        } else if (didMutate && typeof canvas.requestSave === "function") {
          canvas.requestSave();
        }
      }
      return didMutate;
    } finally {
      this.isReflowing = false;
    }
  }

  decorateSlotNode(slotNode, canvas, axisNode) {
    if (!slotNode || !slotNode.nodeEl) return;
    slotNode.nodeEl.classList.add("ce-timeline-slot");
    const data = slotNode.getData();
    const slotMeta = data && data.ceTimeline;
    const isSelected = Boolean(
      this.selectedEntry &&
      slotMeta &&
      this.selectedEntry.entryId === slotMeta.entryId
    );
    slotNode.nodeEl.classList.toggle("ce-timeline-slot-selected", isSelected);

    const activeCanvas = canvas || slotNode.canvas;
    const resolvedAxis = axisNode || (activeCanvas && slotMeta && slotMeta.axisNodeId
      ? activeCanvas.nodes.get(slotMeta.axisNodeId)
      : null);
    const axisMeta = resolvedAxis && this.isTimelineAxisNode(resolvedAxis)
      ? resolvedAxis.getData().ceTimeline
      : null;
    const isVert = !axisMeta || axisMeta.orientation !== "horizontal";
    slotNode.nodeEl.classList.toggle("ce-timeline-vertical", isVert);
    slotNode.nodeEl.classList.toggle("ce-timeline-horizontal", !isVert);
    const accent = (axisMeta && axisMeta.accentColor) || String(this.getSetting("timelineAccentColor") || "#10b981");
    slotNode.nodeEl.style.setProperty("--ce-timeline-accent", accent);
    if (activeCanvas) this.ensureSlotHoverTracking(activeCanvas);

    // Mount persistent subtle hover "+ 添加卡片" quick button once per slot node
    let addBtn = slotNode.nodeEl.querySelector(":scope > .ce-timeline-slot-add-btn");
    if (!addBtn) {
      addBtn = slotNode.nodeEl.ownerDocument.createElement("button");
      addBtn.type = "button";
      addBtn.className = "ce-timeline-slot-add-btn";
      addBtn.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        event.stopPropagation();
      });
      addBtn.addEventListener("dblclick", (event) => {
        event.stopPropagation();
      });
      addBtn.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (typeof addBtn.blur === "function") addBtn.blur();
        const curCanvas = slotNode.canvas;
        const curData = slotNode.getData();
        const curMeta = curData && curData.ceTimeline;
        if (!curCanvas || curCanvas.readonly || !curMeta || !curMeta.axisNodeId || !curMeta.entryId) return;
        const targetAxis = curCanvas.nodes.get(curMeta.axisNodeId);
        if (!targetAxis || !this.isTimelineAxisNode(targetAxis)) return;
        this.addCardInsideSlot(curCanvas, targetAxis, curMeta.entryId);
      });
      slotNode.nodeEl.appendChild(addBtn);
    }
    const btnText = this.tr("+ 添加卡片", "+ Add card");
    if (addBtn.textContent !== btnText) addBtn.textContent = btnText;
    addBtn.title = this.tr("在此日期容器内新建事件卡片", "Create a new event card inside this date container");
  }

  selectDateEntry(canvas, axisNode, entryId, shouldFocus) {
    this.clearSelectedEntry();
    this.selectedEntry = { canvas, axisId: axisNode.id, entryId };
    this.renderAxisOverlay(canvas, axisNode);

    const data = axisNode.getData();
    const meta = data && data.ceTimeline;
    const entry = meta && Array.isArray(meta.entries) ? meta.entries.find((e) => e.id === entryId) : null;
    if (!entry) return;

    const slotNode = entry.slotNodeId ? canvas.nodes.get(entry.slotNodeId) : null;
    if (slotNode) this.decorateSlotNode(slotNode, canvas, axisNode);

    if (shouldFocus && this.getSetting("timelineFocusOnSelect")) {
      this.focusDateEntry(canvas, axisNode, entry);
    }
  }

  clearSelectedEntry() {
    if (!this.selectedEntry) return;
    const { canvas, axisId, entryId } = this.selectedEntry;
    this.selectedEntry = null;
    if (canvas && canvas.nodes) {
      const axisNode = canvas.nodes.get(axisId);
      if (axisNode && this.isTimelineAxisNode(axisNode)) {
        this.renderAxisOverlay(canvas, axisNode);
        const meta = axisNode.getData().ceTimeline;
        const entry = meta && meta.entries ? meta.entries.find((e) => e.id === entryId) : null;
        if (entry && entry.slotNodeId) {
          const slotNode = canvas.nodes.get(entry.slotNodeId);
          if (slotNode) this.decorateSlotNode(slotNode, canvas, axisNode);
        }
      }
    }
  }

  focusDateEntry(canvas, axisNode, entry) {
    if (!canvas || !axisNode || !entry) return;
    const slotNode = entry.slotNodeId ? canvas.nodes.get(entry.slotNodeId) : null;
    if (slotNode && typeof canvas.zoomToBbox === "function") {
      const pad = 80;
      const minX = Math.min(axisNode.x, slotNode.x) - pad;
      const minY = Math.min(axisNode.y + (entry.actualOffset || entry.offset || 0), slotNode.y) - pad;
      const maxX = Math.max(axisNode.x + axisNode.width, slotNode.x + slotNode.width) + pad;
      const maxY = Math.max(slotNode.y + slotNode.height, minY + 240) + pad;
      canvas.zoomToBbox({ minX, minY, maxX, maxY });
    }
  }

  startInlineEditEntry(canvas, axisNode, entryId, labelEl) {
    const data = axisNode.getData();
    const meta = data && data.ceTimeline;
    if (!meta || !Array.isArray(meta.entries)) return;
    const entry = meta.entries.find((e) => e.id === entryId);
    if (!entry) return;

    this.inlineEditing = true;
    const input = document.createElement("input");
    input.type = "text";
    input.className = "ce-timeline-inline-input";
    input.value = entry.label || "";
    labelEl.empty();
    labelEl.appendChild(input);

    let finished = false;
    const finish = (commit) => {
      if (finished) return;
      finished = true;
      this.inlineEditing = false;
      const hadInputFocus = typeof document !== "undefined" && document.activeElement === input;
      if (typeof input.blur === "function") input.blur();
      const nextVal = input.value.trim();
      if (commit && nextVal && nextVal !== entry.label) {
        this.runTimelineHistoryTransaction(canvas, () => {
          const curData = axisNode.getData();
          const curMeta = curData.ceTimeline;
          const nextEntries = curMeta.entries.map((e) => e.id === entryId ? { ...e, label: nextVal } : e);
          axisNode.setData({ ...curData, ceTimeline: { ...curMeta, entries: nextEntries } });
          if (entry.slotNodeId) {
            const slotNode = canvas.nodes.get(entry.slotNodeId);
            if (slotNode) {
              slotNode.setData({ ...slotNode.getData(), label: nextVal });
            }
          }
        });
      }
      this.renderAxisOverlay(canvas, axisNode);
      if (hadInputFocus || (typeof document !== "undefined" && document.activeElement === document.body)) {
        if (canvas && canvas.wrapperEl && typeof canvas.wrapperEl.focus === "function") {
          try {
            canvas.wrapperEl.focus({ preventScroll: true });
          } catch (_) {
            canvas.wrapperEl.focus();
          }
        }
      }
    };

    input.addEventListener("pointerdown", (e) => e.stopPropagation());
    input.addEventListener("click", (e) => e.stopPropagation());
    input.addEventListener("dblclick", (e) => e.stopPropagation());
    input.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") {
        e.preventDefault();
        finish(true);
      } else if (e.key === "Escape") {
        e.preventDefault();
        finish(false);
      }
    });
    input.addEventListener("blur", () => finish(true));

    window.setTimeout(() => {
      input.focus();
      input.select();
    }, 0);
  }

  addCardInsideSlot(canvas, axisNode, entryId) {
    this.runTimelineHistoryTransaction(canvas, () => {
      const data = axisNode.getData();
      const meta = data && data.ceTimeline;
      const entry = meta && meta.entries ? meta.entries.find((e) => e.id === entryId) : null;
      if (!entry || !entry.slotNodeId) return;
      const slotNode = canvas.nodes.get(entry.slotNodeId);
      if (!slotNode) return;

      const pad = Math.max(8, Number(meta.cardPadding) || Number(this.getSetting("timelineCardPadding")) || 16);
      const children = this.getEntryChildCards(canvas, axisNode, entry, slotNode);
      const existingRects = children.map((c) => ({ x: c.x, y: c.y, width: c.width, height: c.height }));
      const cardWidth = Math.max(240, slotNode.width - pad * 2);
      const cardHeight = 110;
      const positions = computeTimelineCardDropPositions(
        { x: slotNode.x, y: slotNode.y, width: slotNode.width, height: slotNode.height },
        existingRects,
        [{ width: cardWidth, height: cardHeight }],
        pad,
        TIMELINE_CARD_STACK_GAP
      );
      const pos = positions[0] || { x: Math.round(slotNode.x + pad), y: Math.round(slotNode.y + pad) };

      const createdNode = canvas.createTextNode({
        pos: { x: pos.x, y: pos.y },
        size: { width: Math.round(cardWidth), height: cardHeight },
        text: "",
        focus: true
      });

      if (createdNode && createdNode.id) {
        const curData = axisNode.getData();
        const curMeta = curData && curData.ceTimeline;
        if (curMeta && Array.isArray(curMeta.entries)) {
          const nextCardIds = Array.from(new Set([...children.map((c) => c.id), createdNode.id]));
          const nextEntries = curMeta.entries.map((e) =>
            e.id === entryId ? { ...e, cardIds: nextCardIds, cardCount: nextCardIds.length } : e
          );
          this.isReflowing = true;
          try {
            axisNode.setData({ ...curData, ceTimeline: { ...curMeta, entries: nextEntries } });
          } finally {
            this.isReflowing = false;
          }
        }
      }

      this.reflowAxis(canvas, axisNode);
    });
  }

  runBatchGeneration(canvas, axisNode, anchorEntryId, mode) {
    const data = axisNode.getData();
    const meta = data && data.ceTimeline;
    if (!meta) return;

    const entries = Array.isArray(meta.entries) ? meta.entries : [];
    const anchorEntry = anchorEntryId
      ? entries.find((e) => e.id === anchorEntryId)
      : (entries.length ? entries[entries.length - 1] : null);

    const startLabel = anchorEntry
      ? anchorEntry.label
      : String(this.getSetting("timelineDefaultStartDate") || "2026-01-01");

    createTimelineBatchModal(
      this.plugin.app,
      {
        mode,
        startLabel,
        stepCount: meta.defaultStepCount || this.getSetting("timelineDefaultStepCount") || 1,
        stepUnit: meta.defaultStepUnit || this.getSetting("timelineDefaultStepUnit") || "day",
        count: 5,
        spacingPx: 0
      },
      (result) => {
        this.runTimelineHistoryTransaction(canvas, () => {
          const curData = axisNode.getData();
          const curMeta = curData.ceTimeline;
          const isVert = curMeta.orientation !== "horizontal";
          const defaultSpan = isVert ? (curMeta.defaultSlotHeight || 140) : (curMeta.defaultSlotWidth || 360);
          const minGap = Math.max(8, Number(curMeta.minGapPx) || 36);
          const stepPx = result.spacingPx > 0 ? result.spacingPx : (defaultSpan + minGap);

          let baseOffset = TIMELINE_START_PADDING;
          if (anchorEntry) {
            const anchorSlot = anchorEntry.slotNodeId ? canvas.nodes.get(anchorEntry.slotNodeId) : null;
            const anchorSpan = anchorSlot
              ? (isVert ? anchorSlot.height : anchorSlot.width)
              : defaultSpan;
            baseOffset = (anchorEntry.actualOffset != null ? anchorEntry.actualOffset : anchorEntry.offset) +
              (result.spacingPx > 0 ? result.spacingPx : anchorSpan + minGap);
          }

          // Save last used step into axis metadata
          axisNode.setData({
            ...curData,
            ceTimeline: {
              ...curMeta,
              defaultStepCount: result.stepCount,
              defaultStepUnit: result.stepUnit
            }
          });

          let labelsToCreate = result.labels;
          if (result.mode === "range" && anchorEntry && labelsToCreate[0] === anchorEntry.label) {
            labelsToCreate = labelsToCreate.slice(1);
          }

          for (let i = 0; i < labelsToCreate.length; i++) {
            this.addDateEntry(canvas, axisNode, {
              label: labelsToCreate[i],
              offset: baseOffset + i * stepPx,
              skipReflow: true
            });
          }
          this.reflowAxis(canvas, axisNode);
        });
      }
    );
  }

  toggleAxisOrientation(canvas, axisNode) {
    this.runTimelineHistoryTransaction(canvas, () => {
      const data = axisNode.getData();
      const meta = data && data.ceTimeline;
      if (!meta) return;
      const nextOrientation = meta.orientation === "horizontal" ? "vertical" : "horizontal";
      axisNode.setData({
        ...data,
        width: nextOrientation === "vertical" ? TIMELINE_AXIS_THICKNESS_V : Math.max(760, axisNode.height),
        height: nextOrientation === "vertical" ? Math.max(680, axisNode.width) : TIMELINE_AXIS_THICKNESS_H,
        ceTimeline: {
          ...meta,
          orientation: nextOrientation
        }
      });
      this.reflowAxis(canvas, axisNode);
    });
  }

  populateAxisMenu(menu, canvas, axisNode, clickOffset) {
    const meta = axisNode.getData().ceTimeline;
    const isVert = meta.orientation !== "horizontal";

    if (Number.isFinite(clickOffset)) {
      menu.addItem((item) => {
        item
          .setTitle(this.tr("在此处插入日期节点", "Insert date entry here"))
          .setIcon("plus-circle")
          .onClick(() => {
            const created = this.addDateEntry(canvas, axisNode, { offset: Math.max(TIMELINE_START_PADDING, clickOffset) });
            if (created) this.selectDateEntry(canvas, axisNode, created.id, false);
          });
      });
    }

    menu.addItem((item) => {
      item
        .setTitle(this.tr("向后快速追加等距日期", "Append equidistant date"))
        .setIcon("plus")
        .onClick(() => {
          const created = this.addDateEntry(canvas, axisNode, {});
          if (created) this.selectDateEntry(canvas, axisNode, created.id, true);
        });
    });

    menu.addItem((item) => {
      item
        .setTitle(this.tr("向后批量等长生成（间隔 + 数量）...", "Batch generate forward..."))
        .setIcon("calendar-plus")
        .onClick(() => this.runBatchGeneration(canvas, axisNode, null, "forward"));
    });

    menu.addItem((item) => {
      item
        .setTitle(this.tr("按起止日期生成（起始 + 结束 + 间隔）...", "Generate by date range..."))
        .setIcon("calendar-range")
        .onClick(() => this.runBatchGeneration(canvas, axisNode, null, "range"));
    });

    menu.addSeparator();

    menu.addItem((item) => {
      item
        .setTitle(isVert ? this.tr("切换为横向显示", "Switch to horizontal") : this.tr("切换为竖向显示", "Switch to vertical"))
        .setIcon("arrow-left-right")
        .onClick(() => this.toggleAxisOrientation(canvas, axisNode));
    });

    menu.addItem((item) => {
      item
        .setTitle(this.tr("设置此时间轴最小间隔与样式...", "Timeline axis settings..."))
        .setIcon("sliders")
        .onClick(() => {
          createTimelineAxisConfigModal(this.plugin.app, meta, (patch) => {
            this.runTimelineHistoryTransaction(canvas, () => {
              const cur = axisNode.getData();
              axisNode.setData({
                ...cur,
                ceTimeline: {
                  ...cur.ceTimeline,
                  ...patch,
                  version: Math.max(2, Number(cur.ceTimeline && cur.ceTimeline.version) || 2)
                }
              });
              this.reflowAxis(canvas, axisNode);
            });
          });
        });
    });

    menu.addItem((item) => {
      item
        .setTitle(this.tr("立即重新排版", "Reflow timeline now"))
        .setIcon("refresh-cw")
        .onClick(() => this.runTimelineHistoryTransaction(canvas, () => this.reflowAxis(canvas, axisNode)));
    });

    menu.addSeparator();

    menu.addItem((item) => {
      item
        .setTitle(this.tr("删除整条时间轴", "Delete entire timeline"))
        .setIcon("trash")
        .onClick(() => this.deleteTimeline(canvas, axisNode));
    });
  }

  populateEntryMenu(menu, canvas, axisNode, entryId) {
    const meta = axisNode.getData().ceTimeline;
    const entry = meta && meta.entries ? meta.entries.find((e) => e.id === entryId) : null;
    if (!entry) return;

    menu.addItem((item) => {
      item
        .setTitle(this.tr("在容器内新建事件卡片", "New event card in container"))
        .setIcon("file-plus")
        .onClick(() => this.addCardInsideSlot(canvas, axisNode, entryId));
    });

    menu.addItem((item) => {
      item
        .setTitle(this.tr("聚焦到此日期节点", "Focus on this date"))
        .setIcon("crosshair")
        .onClick(() => this.selectDateEntry(canvas, axisNode, entryId, true));
    });

    menu.addItem((item) => {
      item
        .setTitle(this.tr("编辑日期标签", "Edit date label"))
        .setIcon("pencil")
        .onClick(() => {
          const labelEl = axisNode.nodeEl && axisNode.nodeEl.querySelector(`.ce-timeline-entry[data-entry-id="${entryId}"] .ce-timeline-label`);
          if (labelEl) this.startInlineEditEntry(canvas, axisNode, entryId, labelEl);
        });
    });

    menu.addSeparator();

    menu.addItem((item) => {
      item
        .setTitle(this.tr("从此日期向后批量生成...", "Generate forward from this date..."))
        .setIcon("calendar-plus")
        .onClick(() => this.runBatchGeneration(canvas, axisNode, entryId, "forward"));
    });

    menu.addItem((item) => {
      item
        .setTitle(this.tr("在此后插入等距日期节点", "Insert equidistant date after"))
        .setIcon("plus")
        .onClick(() => {
          const isVert = meta.orientation !== "horizontal";
          const slot = entry.slotNodeId ? canvas.nodes.get(entry.slotNodeId) : null;
          const span = slot ? (isVert ? slot.height : slot.width) : (isVert ? meta.defaultSlotHeight : meta.defaultSlotWidth);
          const nextOffset = (entry.actualOffset != null ? entry.actualOffset : entry.offset) + span + (meta.minGapPx || 36);
          const nextLabel = addTimelineDateStep(
            entry.label,
            meta.defaultStepCount || this.getSetting("timelineDefaultStepCount") || 1,
            meta.defaultStepUnit || this.getSetting("timelineDefaultStepUnit") || "day",
            1
          );
          const created = this.addDateEntry(canvas, axisNode, { label: nextLabel, offset: nextOffset });
          if (created) this.selectDateEntry(canvas, axisNode, created.id, true);
        });
    });

    menu.addSeparator();

    menu.addItem((item) => {
      item
        .setTitle(this.tr("删除此日期节点 (Delete)", "Delete this date (Delete)"))
        .setIcon("trash")
        .onClick(() => this.deleteDateEntry(canvas, axisNode, entryId));
    });
  }

  attachAxisDragHandle(handleEl, canvas, axisNode, options) {
    const dragThresholdPx = options && Number.isFinite(options.dragThresholdPx)
      ? Math.max(0, options.dragThresholdPx)
      : 0;

    handleEl.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      if (canvas && canvas.readonly) return;

      event.stopPropagation();
      if (dragThresholdPx === 0) {
        event.preventDefault();
      }
      if (typeof canvas.selectOnly === "function") {
        canvas.selectOnly(axisNode);
      }
      this.syncInteractionLayerForAxis(canvas, axisNode);
      this.setHoveredTimelineSlot(canvas, null, true);
      if (this.pendingCardDrop) this.clearPendingCardDrop();
      this.activeCardDrag = null;

      const startClientX = event.clientX;
      const startClientY = event.clientY;
      const rawStartPos = typeof canvas.posFromEvt === "function" ? canvas.posFromEvt(event) : null;
      const startCanvasPos = rawStartPos && Number.isFinite(rawStartPos.x) && Number.isFinite(rawStartPos.y)
        ? { x: rawStartPos.x, y: rawStartPos.y }
        : null;
      const startAxisX = axisNode.x;
      const startAxisY = axisNode.y;
      const { slots, cards } = this.collectAxisSlotsAndCards(canvas, axisNode);
      const doc = handleEl.ownerDocument;

      let dragging = dragThresholdPx === 0;
      let moved = false;
      let dragTx = null;

      if (dragging) {
        dragTx = this.beginTimelineHistoryTransaction(canvas);
        handleEl.classList.add("is-dragging");
        if (axisNode.nodeEl) axisNode.nodeEl.classList.add("is-dragging");
      }

      const onMove = (moveEvt) => {
        const screenDx = moveEvt.clientX - startClientX;
        const screenDy = moveEvt.clientY - startClientY;
        if (!dragging) {
          if (Math.hypot(screenDx, screenDy) < dragThresholdPx) return;
          dragging = true;
          dragTx = this.beginTimelineHistoryTransaction(canvas);
          handleEl.classList.add("is-dragging");
          if (axisNode.nodeEl) axisNode.nodeEl.classList.add("is-dragging");
        }
        moveEvt.preventDefault();
        let dx;
        let dy;
        const curCanvasPos = startCanvasPos && typeof canvas.posFromEvt === "function"
          ? canvas.posFromEvt(moveEvt)
          : null;
        if (startCanvasPos && curCanvasPos && Number.isFinite(curCanvasPos.x) && Number.isFinite(curCanvasPos.y)) {
          dx = Math.round(curCanvasPos.x - startCanvasPos.x);
          dy = Math.round(curCanvasPos.y - startCanvasPos.y);
        } else {
          const scale = resolveTimelineCanvasScale(canvas);
          dx = Math.round(screenDx / scale);
          dy = Math.round(screenDy / scale);
        }
        if (dx !== 0 || dy !== 0) moved = true;

        this.isReflowing = true;
        try {
          this.moveNodePosition(axisNode, startAxisX + dx, startAxisY + dy);
          for (const slot of slots) {
            if (!canvas.nodes.has(slot.node.id)) continue;
            this.moveNodePosition(slot.node, slot.startX + dx, slot.startY + dy);
          }
          for (const card of cards) {
            if (!canvas.nodes.has(card.node.id)) continue;
            this.moveNodePosition(card.node, card.startX + dx, card.startY + dy);
          }
          this.rememberAxisPosition(axisNode);
        } finally {
          this.isReflowing = false;
        }
      };

      const onUp = () => {
        handleEl.classList.remove("is-dragging");
        if (axisNode.nodeEl) axisNode.nodeEl.classList.remove("is-dragging");
        doc.removeEventListener("pointermove", onMove);
        doc.removeEventListener("pointerup", onUp);
        doc.removeEventListener("pointercancel", onUp);
        this.rememberAxisPosition(axisNode);
        if (moved && dragTx) {
          this.commitTimelineHistoryTransaction(canvas, dragTx);
        }
      };

      doc.addEventListener("pointermove", onMove);
      doc.addEventListener("pointerup", onUp);
      doc.addEventListener("pointercancel", onUp);
    });
  }

  attachTailDragHandle(handleEl, canvas, axisNode) {
    handleEl.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      if (canvas && canvas.readonly) return;
      event.preventDefault();
      event.stopPropagation();

      const dragTx = this.beginTimelineHistoryTransaction(canvas);
      const startClientX = event.clientX;
      const startClientY = event.clientY;
      const startW = axisNode.width;
      const startH = axisNode.height;
      const data = axisNode.getData();
      const meta = data.ceTimeline;
      const isVert = meta.orientation !== "horizontal";

      // Compute minimum allowed length so existing entries aren't clipped
      const entries = Array.isArray(meta.entries) ? meta.entries : [];
      let minRequired = TIMELINE_MIN_AXIS_LENGTH;
      if (entries.length > 0) {
        const last = entries[entries.length - 1];
        const slot = last.slotNodeId ? canvas.nodes.get(last.slotNodeId) : null;
        const lastSpan = slot ? (isVert ? slot.height : slot.width) : (isVert ? meta.defaultSlotHeight : meta.defaultSlotWidth);
        minRequired = Math.max(
          TIMELINE_MIN_AXIS_LENGTH,
          (last.actualOffset != null ? last.actualOffset : last.offset) + lastSpan + TIMELINE_TAIL_PADDING
        );
      }

      const scale = resolveTimelineCanvasScale(canvas);
      const doc = handleEl.ownerDocument;
      handleEl.classList.add("is-dragging");
      let changed = false;

      const onMove = (moveEvt) => {
        const deltaScreen = isVert ? (moveEvt.clientY - startClientY) : (moveEvt.clientX - startClientX);
        const deltaCanvas = deltaScreen / scale;
        const nextLen = Math.max(minRequired, Math.round((isVert ? startH : startW) + deltaCanvas));
        this.isReflowing = true;
        try {
          const cur = axisNode.getData();
          const curLen = isVert ? cur.height : cur.width;
          if (curLen !== nextLen) changed = true;
          axisNode.setData({
            ...cur,
            width: isVert ? cur.width : nextLen,
            height: isVert ? nextLen : cur.height
          });
          this.renderAxisOverlay(canvas, axisNode);
        } finally {
          this.isReflowing = false;
        }
      };

      const onUp = () => {
        handleEl.classList.remove("is-dragging");
        doc.removeEventListener("pointermove", onMove);
        doc.removeEventListener("pointerup", onUp);
        doc.removeEventListener("pointercancel", onUp);
        if (changed && dragTx) {
          this.commitTimelineHistoryTransaction(canvas, dragTx);
        }
      };

      doc.addEventListener("pointermove", onMove);
      doc.addEventListener("pointerup", onUp);
      doc.addEventListener("pointercancel", onUp);
    });
  }

  renderAxisOverlay(canvas, axisNode) {
    if (!axisNode || !axisNode.nodeEl) return;
    const data = axisNode.getData();
    const meta = data && data.ceTimeline;
    if (!meta || meta.role !== "axis") return;

    const isVert = meta.orientation !== "horizontal";
    const accent = meta.accentColor || String(this.getSetting("timelineAccentColor") || "#10b981");
    const nodeEl = axisNode.nodeEl;

    nodeEl.classList.add("ce-timeline-axis");
    nodeEl.classList.toggle("ce-timeline-vertical", isVert);
    nodeEl.classList.toggle("ce-timeline-horizontal", !isVert);
    nodeEl.style.setProperty("--ce-timeline-accent", accent);

    let overlay = nodeEl.querySelector(":scope > .ce-timeline-overlay");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.className = "ce-timeline-overlay";
      nodeEl.appendChild(overlay);
    }
    overlay.innerHTML = "";

    // Interactive track layer (drag to move timeline, double-click to quick-append equidistant date, right-click for menu)
    const trackEl = document.createElement("div");
    trackEl.className = "ce-timeline-track";
    trackEl.title = this.tr("拖动移动时间轴；双击快速追加等距日期；右键打开管理菜单", "Drag to move timeline; double-click to quick-add equidistant date; right-click for menu");
    overlay.appendChild(trackEl);
    this.attachAxisDragHandle(trackEl, canvas, axisNode, { dragThresholdPx: 4 });

    trackEl.addEventListener("dblclick", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const created = this.addDateEntry(canvas, axisNode, {});
      if (created) this.selectDateEntry(canvas, axisNode, created.id, false);
    });

    trackEl.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const MenuCtor = typeof import_obsidian53 !== "undefined" ? import_obsidian53.Menu : null;
      if (!MenuCtor) return;
      const rect = overlay.getBoundingClientRect();
      const scale = resolveTimelineCanvasScale(canvas);
      const rawOffset = isVert
        ? (event.clientY - rect.top) / scale
        : (event.clientX - rect.left) / scale;
      const menu = new MenuCtor();
      this.populateAxisMenu(menu, canvas, axisNode, Math.round(rawOffset));
      menu.showAtMouseEvent(event);
    });

    // Arrow straight line
    const lineEl = document.createElement("div");
    lineEl.className = "ce-timeline-line";
    overlay.appendChild(lineEl);

    // Start-of-axis drag grip (custom pointer drag moves axis, all slots, and all child cards smoothly)
    const gripEl = document.createElement("div");
    gripEl.className = "ce-timeline-drag-grip";
    gripEl.title = this.tr("拖动移动整条时间轴（含所有日期容器和卡片）", "Drag to move entire timeline (including all containers & cards)");
    gripEl.innerHTML = `<svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><circle cx="4.5" cy="3.5" r="1.2" fill="currentColor"/><circle cx="9.5" cy="3.5" r="1.2" fill="currentColor"/><circle cx="4.5" cy="7" r="1.2" fill="currentColor"/><circle cx="9.5" cy="7" r="1.2" fill="currentColor"/><circle cx="4.5" cy="10.5" r="1.2" fill="currentColor"/><circle cx="9.5" cy="10.5" r="1.2" fill="currentColor"/></svg>`;
    overlay.appendChild(gripEl);
    this.attachAxisDragHandle(gripEl, canvas, axisNode, { dragThresholdPx: 0 });
    gripEl.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const MenuCtor = typeof import_obsidian53 !== "undefined" ? import_obsidian53.Menu : null;
      if (!MenuCtor) return;
      const menu = new MenuCtor();
      this.populateAxisMenu(menu, canvas, axisNode, null);
      menu.showAtMouseEvent(event);
    });

    // Single-click '+' quick-append button right before the arrow tail handle
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "ce-timeline-add-btn";
    const addTitle = this.tr("快速追加下一个等距日期", "Quick-add next equidistant date");
    addBtn.title = addTitle;
    addBtn.setAttribute("aria-label", addTitle);
    addBtn.innerHTML = `<svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><path d="M7 2.5v9M2.5 7h9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
    overlay.appendChild(addBtn);
    addBtn.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      event.stopPropagation();
    });
    addBtn.addEventListener("dblclick", (event) => {
      event.stopPropagation();
    });
    addBtn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (typeof addBtn.blur === "function") addBtn.blur();
      if (canvas.readonly) return;
      const created = this.addDateEntry(canvas, axisNode, {});
      if (created) this.selectDateEntry(canvas, axisNode, created.id, false);
    });

    // Arrow tail drag handle
    const tailEl = document.createElement("div");
    tailEl.className = "ce-timeline-tail-handle";
    tailEl.title = this.tr("拖动箭头末端调整时间轴长度", "Drag arrow tip to resize timeline length");
    tailEl.innerHTML = isVert
      ? `<svg viewBox="0 0 16 16" width="16" height="16"><path d="M8 2v10M3 8l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`
      : `<svg viewBox="0 0 16 16" width="16" height="16"><path d="M2 8h10M8 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    overlay.appendChild(tailEl);
    this.attachTailDragHandle(tailEl, canvas, axisNode);

    // Render all date entries
    const entries = Array.isArray(meta.entries) ? meta.entries : [];
    for (const entry of entries) {
      const pos = Number(entry.actualOffset != null ? entry.actualOffset : entry.offset) || TIMELINE_START_PADDING;
      const isSelected = Boolean(
        this.selectedEntry &&
        this.selectedEntry.axisId === axisNode.id &&
        this.selectedEntry.entryId === entry.id
      );

      const entryEl = document.createElement("div");
      entryEl.className = "ce-timeline-entry" + (isSelected ? " is-selected" : "");
      entryEl.setAttribute("data-entry-id", entry.id);
      if (isVert) {
        entryEl.style.top = `${pos + TIMELINE_DOT_ANCHOR_OFFSET}px`;
      } else {
        entryEl.style.left = `${pos + TIMELINE_DOT_ANCHOR_OFFSET}px`;
      }

      const metaEl = document.createElement("div");
      metaEl.className = "ce-timeline-entry-meta";

      const labelEl = document.createElement("div");
      labelEl.className = "ce-timeline-label";
      labelEl.textContent = entry.label || "";
      metaEl.appendChild(labelEl);

      const count = Number(entry.cardCount) || 0;
      const subEl = document.createElement("div");
      subEl.className = "ce-timeline-sub";
      subEl.textContent = entry.subtitle
        ? entry.subtitle
        : (count > 0 ? this.tr(`${count} 张卡片`, `${count} cards`) : this.tr("空容器", "Empty"));
      metaEl.appendChild(subEl);

      const dotEl = document.createElement("div");
      dotEl.className = "ce-timeline-dot";

      entryEl.appendChild(metaEl);
      entryEl.appendChild(dotEl);
      overlay.appendChild(entryEl);

      entryEl.addEventListener("pointerdown", (event) => {
        if (event.button === 0) event.stopPropagation();
      });

      entryEl.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        this.selectDateEntry(canvas, axisNode, entry.id, true);
      });

      labelEl.addEventListener("dblclick", (event) => {
        event.preventDefault();
        event.stopPropagation();
        this.selectDateEntry(canvas, axisNode, entry.id, false);
        this.startInlineEditEntry(canvas, axisNode, entry.id, labelEl);
      });

      entryEl.addEventListener("contextmenu", (event) => {
        event.preventDefault();
        event.stopPropagation();
        const MenuCtor = typeof import_obsidian53 !== "undefined" ? import_obsidian53.Menu : null;
        if (!MenuCtor) return;
        this.selectDateEntry(canvas, axisNode, entry.id, false);
        const menu = new MenuCtor();
        this.populateEntryMenu(menu, canvas, axisNode, entry.id);
        menu.showAtMouseEvent(event);
      });
    }
  }
};
