// src/features/timeline-settings.js
// Standalone settings & control panel module for Timeline Canvas Extension

var TIMELINE_DEFAULT_SETTINGS = {
  timelineFeatureEnabled: true,
  timelineDefaultOrientation: "vertical",
  timelineDefaultMinGapPx: 36,
  timelineDefaultSlotWidth: 360,
  timelineDefaultSlotHeight: 140,
  timelineCardPadding: 16,
  timelineSlotGapFromAxis: 6,
  timelineDefaultStartDate: "2026-01-01",
  timelineDefaultStepCount: 1,
  timelineDefaultStepUnit: "day",
  timelineFocusOnSelect: true,
  timelineDeleteRemovesCards: false,
  timelineAutoReflow: true,
  timelineAccentColor: "#10b981"
};

function timelineText(zh, en) {
  try {
    if (typeof getActiveLanguage === "function" && getActiveLanguage() === "en") return en;
  } catch (_) {}
  return zh;
}

function getTimelineSetting(settingsManager, key) {
  if (settingsManager && typeof settingsManager.getSetting === "function") {
    const val = settingsManager.getSetting(key);
    if (val !== void 0) return val;
  }
  return TIMELINE_DEFAULT_SETTINGS[key];
}

function renderTimelineSettingsTab(contentEl, canvasPlugin, settingsManager) {
  const SettingCtor = typeof import_obsidian33 !== "undefined" && import_obsidian33.Setting
    ? import_obsidian33.Setting
    : (typeof import_obsidian53 !== "undefined" ? import_obsidian53.Setting : null);
  if (!SettingCtor) return;

  const isEn = typeof getActiveLanguage === "function" && getActiveLanguage() === "en";
  const tr = (zh, en) => (isEn ? en : zh);
  const getVal = (key) => getTimelineSetting(settingsManager, key);
  const setVal = async (patch) => {
    await settingsManager.setSetting(patch);
    if (canvasPlugin && canvasPlugin.app && canvasPlugin.app.workspace) {
      canvasPlugin.app.workspace.trigger("canvas-enhance:timeline-settings-changed");
    }
  };

  // --- Header & Master Toggle ---
  const headerWrap = contentEl.createDiv({ cls: "ce-timeline-settings-section" });
  new SettingCtor(headerWrap)
    .setName(tr("时间轴对象（小说/事件梳理）", "Timeline Object"))
    .setDesc(tr(
      "在白板中创建横向或竖向箭头时间轴，支持任意点位生成日期、等距批量生成、容器自适应撑开与自动挤开后续节点。",
      "Create horizontal or vertical arrow timelines on Canvas with arbitrary/batch date generation and auto-reflow containers."
    ))
    .setHeading()
    .addToggle((toggle) => {
      toggle
        .setValue(Boolean(getVal("timelineFeatureEnabled")))
        .onChange(async (value) => {
          await setVal({ timelineFeatureEnabled: value });
          childrenWrap.inert = !value;
          childrenWrap.classList.toggle("ce-timeline-settings-disabled", !value);
        });
    });

  const childrenWrap = contentEl.createDiv({ cls: "ce-timeline-settings-body" });
  const enabledNow = Boolean(getVal("timelineFeatureEnabled"));
  childrenWrap.inert = !enabledNow;
  childrenWrap.classList.toggle("ce-timeline-settings-disabled", !enabledNow);

  // --- Section 1: Layout & Geometry ---
  new SettingCtor(childrenWrap)
    .setName(tr("布局与容器自适应", "Layout & Adaptive Container"))
    .setHeading();

  new SettingCtor(childrenWrap)
    .setName(tr("默认显示方向", "Default orientation"))
    .setDesc(tr("新建时间轴时默认使用的排列方向（单个时间轴也可随时右键切换）。", "Default direction for new timelines (can also be toggled per timeline)."))
    .addDropdown((dd) => {
      dd.addOption("vertical", tr("竖向（向下延伸）", "Vertical (top to bottom)"));
      dd.addOption("horizontal", tr("横向（向右延伸）", "Horizontal (left to right)"));
      dd.setValue(String(getVal("timelineDefaultOrientation") || "vertical"));
      dd.onChange((value) => void setVal({ timelineDefaultOrientation: value }));
    });

  new SettingCtor(childrenWrap)
    .setName(tr("节点最小间隔（px）", "Minimum gap between slots (px)"))
    .setDesc(tr("相邻日期容器之间的最小间距。上方/左侧内容增多时，会自动按此间距挤开后续空间并拉长时间轴。", "Minimum distance between adjacent date containers. Growing content pushes later slots and extends the axis automatically."))
    .addText((text) => {
      text.inputEl.type = "number";
      text.inputEl.min = "8";
      text.inputEl.max = "400";
      text.setValue(String(getVal("timelineDefaultMinGapPx")));
      text.onChange((raw) => {
        const n = Number(raw);
        if (Number.isFinite(n) && n >= 8 && n <= 400) {
          void setVal({ timelineDefaultMinGapPx: Math.round(n) });
        }
      });
    });

  new SettingCtor(childrenWrap)
    .setName(tr("默认容器宽度（px）", "Default container width (px)"))
    .setDesc(tr("新建日期元素块容器的初始最小宽度（内部卡片更宽时会自动撑大）。", "Initial minimum width of each date slot container."))
    .addText((text) => {
      text.inputEl.type = "number";
      text.inputEl.min = "160";
      text.inputEl.max = "1600";
      text.setValue(String(getVal("timelineDefaultSlotWidth")));
      text.onChange((raw) => {
        const n = Number(raw);
        if (Number.isFinite(n) && n >= 160 && n <= 1600) {
          void setVal({ timelineDefaultSlotWidth: Math.round(n) });
        }
      });
    });

  new SettingCtor(childrenWrap)
    .setName(tr("默认容器高度（px）", "Default container height (px)"))
    .setDesc(tr("新建日期元素块容器的初始最小高度（内部卡片增多或变高时会自动撑高）。", "Initial minimum height of each date slot container."))
    .addText((text) => {
      text.inputEl.type = "number";
      text.inputEl.min = "80";
      text.inputEl.max = "1200";
      text.setValue(String(getVal("timelineDefaultSlotHeight")));
      text.onChange((raw) => {
        const n = Number(raw);
        if (Number.isFinite(n) && n >= 80 && n <= 1200) {
          void setVal({ timelineDefaultSlotHeight: Math.round(n) });
        }
      });
    });

  new SettingCtor(childrenWrap)
    .setName(tr("容器内边距（px）", "Container inner padding (px)"))
    .setDesc(tr("容器自适应调整宽高时，四周保留的内边距。", "Padding kept around cards when a container auto-resizes."))
    .addSlider((slider) => {
      slider
        .setLimits(8, 48, 2)
        .setValue(Number(getVal("timelineCardPadding")) || 16)
        .setDynamicTooltip()
        .onChange((value) => void setVal({ timelineCardPadding: value }));
    });

  new SettingCtor(childrenWrap)
    .setName(tr("容器与轴线间距（px）", "Gap between axis and container (px)"))
    .setDesc(tr("箭头轴线与日期内容容器之间的距离。", "Offset distance between the arrow line and its slot containers."))
    .addSlider((slider) => {
      const rawGap = getVal("timelineSlotGapFromAxis");
      const gapVal = rawGap !== "" && rawGap != null && Number.isFinite(Number(rawGap))
        ? Math.max(0, Math.min(80, Number(rawGap)))
        : 6;
      slider
        .setLimits(0, 80, 2)
        .setValue(gapVal)
        .setDynamicTooltip()
        .onChange((value) => void setVal({ timelineSlotGapFromAxis: value }));
    });

  new SettingCtor(childrenWrap)
    .setName(tr("容器变化时自动挤开重排", "Auto-reflow on container changes"))
    .setDesc(tr("当容器内卡片尺寸变化、增删或拖动时，自动调整容器大小并挤开下方/右方日期节点。", "Automatically resize containers and push subsequent slots when cards change."))
    .addToggle((toggle) => {
      toggle
        .setValue(Boolean(getVal("timelineAutoReflow")))
        .onChange((value) => void setVal({ timelineAutoReflow: value }));
    });

  // --- Section 2: Date Generation Defaults ---
  new SettingCtor(childrenWrap)
    .setName(tr("日期生成默认规则", "Default Date Generation"))
    .setHeading();

  new SettingCtor(childrenWrap)
    .setName(tr("默认起始日期 / 纪年", "Default start date / label"))
    .setDesc(tr("支持标准日期（如 2026-01-01、01-15、2026年1月1日）或小说自定义编号（如 第1章、第1天、Day 1）。", "Supports calendar dates (YYYY-MM-DD, MM-DD) or custom novel labels (Day 1, 第1章)."))
    .addText((text) => {
      text
        .setPlaceholder("2026-01-01")
        .setValue(String(getVal("timelineDefaultStartDate") || "2026-01-01"))
        .onChange((value) => void setVal({ timelineDefaultStartDate: value.trim() || "2026-01-01" }));
    });

  new SettingCtor(childrenWrap)
    .setName(tr("默认间隔时长数值", "Default interval step"))
    .setDesc(tr("双击快速追加或批量生成时默认递增的步长数值。", "Numeric step used when quick-adding or batch-generating dates."))
    .addText((text) => {
      text.inputEl.type = "number";
      text.inputEl.min = "1";
      text.inputEl.max = "3650";
      text.setValue(String(getVal("timelineDefaultStepCount") || 1));
      text.onChange((raw) => {
        const n = Number(raw);
        if (Number.isFinite(n) && n >= 1) {
          void setVal({ timelineDefaultStepCount: Math.round(n) });
        }
      });
    });

  new SettingCtor(childrenWrap)
    .setName(tr("默认间隔单位", "Default interval unit"))
    .setDesc(tr("公历日期按年/月/周/天递增；自定义编号（如 第1章）自动按数字步长递增。", "Calendar unit for date labels; custom numbered labels increment by step count."))
    .addDropdown((dd) => {
      dd.addOption("day", tr("天（Day）", "Day"));
      dd.addOption("week", tr("周（Week）", "Week"));
      dd.addOption("month", tr("月（Month）", "Month"));
      dd.addOption("year", tr("年（Year）", "Year"));
      dd.addOption("custom", tr("纯数字 / 章节步长", "Numeric / Chapter step"));
      dd.setValue(String(getVal("timelineDefaultStepUnit") || "day"));
      dd.onChange((value) => void setVal({ timelineDefaultStepUnit: value }));
    });

  // --- Section 3: Interaction & Appearance ---
  new SettingCtor(childrenWrap)
    .setName(tr("交互与外观", "Interaction & Appearance"))
    .setHeading();

  new SettingCtor(childrenWrap)
    .setName(tr("选中日期自动聚焦视角", "Focus viewport when selecting a date"))
    .setDesc(tr("单击轴线上的日期圆点/标签时，平滑移动画布视角聚焦到该日期及容器。", "Smoothly center the canvas view on the clicked date entry and its container."))
    .addToggle((toggle) => {
      toggle
        .setValue(Boolean(getVal("timelineFocusOnSelect")))
        .onChange((value) => void setVal({ timelineFocusOnSelect: value }));
    });

  new SettingCtor(childrenWrap)
    .setName(tr("删除日期时连带删除容器内卡片", "Remove inner cards when deleting a date"))
    .setDesc(tr("关闭时（推荐）：删除日期节点只移除日期标签与外框容器，保留容器内写好的事件卡片；开启时：一并删除。", "When off (recommended), deleting a date removes only the slot frame and preserves inner cards."))
    .addToggle((toggle) => {
      toggle
        .setValue(Boolean(getVal("timelineDeleteRemovesCards")))
        .onChange((value) => void setVal({ timelineDeleteRemovesCards: value }));
    });

  new SettingCtor(childrenWrap)
    .setName(tr("轴线与节点强调色", "Timeline accent color"))
    .setDesc(tr("时间轴圆点、选中高亮与箭头手柄的强调颜色。", "Accent color for timeline dots, selection highlights, and arrow handles."))
    .addColorPicker((picker) => {
      picker
        .setValue(String(getVal("timelineAccentColor") || "#10b981"))
        .onChange((value) => void setVal({ timelineAccentColor: value }));
    });

  // --- Section 4: Quick Actions & Guide ---
  const guideBox = childrenWrap.createDiv({ cls: "ce-timeline-settings-guide" });
  guideBox.createEl("h4", { text: tr("快捷操作指南", "Quick Controls Guide") });
  const ul = guideBox.createEl("ul");
  const tips = [
    tr("新建时间轴：命令面板搜索「时间轴：新建竖向/横向时间轴」，或拖动底部工具栏按钮。", "Create: Run 'Timeline: Create vertical/horizontal timeline' from Command Palette."),
    tr("双击轴线空白处：按上一个元素的距离与日期步长，快速向后等距追加日期节点。", "Double-click axis track: Quickly append an equidistant date entry."),
    tr("拖动箭头末端手柄：自由拉长或缩短时间轴（节点增多或内容撑大时也会自动拉长）。", "Drag arrow tail handle: Resize timeline length freely (auto-extends when needed)."),
    tr("单击日期节点：选中并聚焦视角；双击日期文字：原地编辑；按 Delete / Backspace：删除选中日期。", "Click date: select & focus; Double-click label: inline edit; Delete/Backspace: remove."),
    tr("右键轴线或日期节点：打开完整管理菜单（任意点插入、向后批量生成、起止日期生成、切换横竖排、新建事件卡等）。", "Right-click axis or date: full context menu (insert at point, batch generate, switch orientation, add card).")
  ];
  for (const tip of tips) ul.createEl("li", { text: tip });

  new SettingCtor(childrenWrap)
    .setName(tr("在当前活动白板快速新建", "Quick Create in Active Canvas"))
    .setDesc(tr("直接向当前打开的白板插入一条时间轴。", "Insert a new timeline directly into the currently active Canvas."))
    .addButton((btn) => {
      btn.setButtonText(tr("新建竖向时间轴", "New Vertical Timeline")).setCta().onClick(() => {
        const ext = canvasPlugin && canvasPlugin.timelineExtension;
        const canvas = canvasPlugin && typeof canvasPlugin.getCurrentCanvas === "function" ? canvasPlugin.getCurrentCanvas() : null;
        if (!ext || !canvas) {
          const NoticeCtor = typeof import_obsidian53 !== "undefined" ? import_obsidian53.Notice : null;
          if (NoticeCtor) new NoticeCtor(tr("请先打开一个 Canvas 白板", "Please open a Canvas first"));
          return;
        }
        ext.createTimeline(canvas, "vertical");
      });
    })
    .addButton((btn) => {
      btn.setButtonText(tr("新建横向时间轴", "New Horizontal Timeline")).onClick(() => {
        const ext = canvasPlugin && canvasPlugin.timelineExtension;
        const canvas = canvasPlugin && typeof canvasPlugin.getCurrentCanvas === "function" ? canvasPlugin.getCurrentCanvas() : null;
        if (!ext || !canvas) {
          const NoticeCtor = typeof import_obsidian53 !== "undefined" ? import_obsidian53.Notice : null;
          if (NoticeCtor) new NoticeCtor(tr("请先打开一个 Canvas 白板", "Please open a Canvas first"));
          return;
        }
        ext.createTimeline(canvas, "horizontal");
      });
    });
}
