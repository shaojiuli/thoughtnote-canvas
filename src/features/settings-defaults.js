// src/settings/values.ts
var NODE_TYPE_OPTIONS = {
  get native() {
    return t("settings.general.nodeTypeOnDoubleClick.option.native");
  },
  get text() {
    return t("settings.general.nodeTypeOnDoubleClick.option.text");
  },
  get file() {
    return t("settings.general.nodeTypeOnDoubleClick.option.file");
  }
};
var TEXT_CARD_HEADING_LEVEL_OPTIONS = {
  get "1"() {
    return t("settings.general.textCardHeadingLevel.option.1");
  },
  get "2"() {
    return t("settings.general.textCardHeadingLevel.option.2");
  },
  get "3"() {
    return t("settings.general.textCardHeadingLevel.option.3");
  }
};
var ZOOM_BADGE_POSITION_OPTIONS = {
  get "top-right"() {
    return t("settings.general.zoomBadgePosition.option.top-right");
  },
  get "top-left"() {
    return t("settings.general.zoomBadgePosition.option.top-left");
  },
  get "bottom-left"() {
    return t("settings.general.zoomBadgePosition.option.bottom-left");
  },
  get "bottom-right"() {
    return t("settings.general.zoomBadgePosition.option.bottom-right");
  }
};
var EDGE_LINE_DIRECTION_OPTIONS = {
  get nondirectional() {
    return t("settings.edgesStylingFeatureEnabled.defaultEdgeLineDirection.option.nondirectional");
  },
  get unidirectional() {
    return t("settings.edgesStylingFeatureEnabled.defaultEdgeLineDirection.option.unidirectional");
  },
  get bidirectional() {
    return t("settings.edgesStylingFeatureEnabled.defaultEdgeLineDirection.option.bidirectional");
  }
};
var OVERVIEW_FILE_NODE_TITLE_OPTIONS = {
  get filename() {
    return t("settings.overviewModeFeatureEnabled.overviewModeFileNodeTitle.option.filename");
  },
  get "first-line"() {
    return t("settings.overviewModeFeatureEnabled.overviewModeFileNodeTitle.option.first-line");
  }
};
var CARD_TYPOGRAPHY_PRESET_OPTIONS = {
  get default() {
    return t("settings.general.cardTypographyPreset.option.default");
  },
  get compact() {
    return t("settings.general.cardTypographyPreset.option.compact");
  },
  get tight() {
    return t("settings.general.cardTypographyPreset.option.tight");
  }
};
var TABLE_BORDER_ZOOM_RANGE = { min: 100, max: 200, step: 1 };
var DEFAULT_SETTINGS_VALUES = {
  language: "auto",
  cardTypographyPreset: "default",
  defaultCardFirstLineIndent: true,
  defaultCardChineseFont: DEFAULT_CARD_CHINESE_FONT,
  defaultCardLatinFont: DEFAULT_CARD_LATIN_FONT,
  canvasLoom: {
    language: "zh-CN",
    canvasCardDelimiter: "---",
    insertDelimiterOnMerge: false,
    splitCardsPerRow: 5,
    sortPriority: "yx",
    enableBadges: true,
    showEdgesAboveCards: false,
    canvasLabelZoomCompensation: 100,
    defaultSortMode: "position",
    mergeCleanupMode: "keep-source",
    enablePerformanceMode: false,
    enablePerformanceDiagnostics: false,
    largeCanvasNodeThreshold: 80,
    badgeUpdateDebounceMs: 150,
    enableZoomControl: false
  },
  minDirectorToolbar: {
    style: true,
    highlight: true,
    color: true,
    size: true,
    underline: false,
    bold: false,
    italic: false,
    strikethrough: true,
    code: true,
    alignLeft: false,
    alignCenter: false,
    alignRight: false,
    bullet: false,
    ordered: true,
    task: true,
    quote: false,
    link: false,
    star: true,
    clear: false
  },
  minDirectorPalettes: null,
  minDirectorHighlightColor: "#FBF3DB",
  minDirectorTextColor: "#6940A5",
  minDirectorHideMarkdown: true,
  hideBottomCardMenu: true,
  showSingleCardSelectionToolbar: false,
  singleCardToolbarItems: ["color", "edit", "zoom", "style", "edges", "convert", "remove", "more"],
  showMultiCardSelectionToolbar: true,
  multiCardToolbarItems: ["align", "group", "edges", "more"],
  singleCardContextMenuItems: ["annotationLink", "zoom", "edit", "convert", "aspectRatio", "zOrder", "editBadge", "splitCard", "copyMarkdown", "exportImage", "selectSameColor", "styleAttributes", "remove"],
  multiCardContextMenuItems: ["zoom", "rearrange", "group", "clipboard", "zOrder", "selectSameColor", "sequence", "quickCopy", "quickMerge", "previewGroup", "exportImage", "encapsulate", "styleAttributes", "remove"],
  editorContextMenuItems: ["createCard", "textFormat", "paragraph", "insert", "annotation"],
  hideEdgeSelectionToolbar: true,
  edgeContextMenuEnhanced: true,
  edgeContextMenuItems: ["freeToggle", "zoom", "color", "arrows", "styles", "cleanOrder"],
  nodeTypeOnDoubleClick: "text",
  anchorDoubleClickTextCard: true,
  anchorPastedCardTopLeft: true,
  highlightUpwardEdgesGreen: true,
  canvasHtmlPreviewOnly: false,
  openFileNodeInSplit: true,
  alignNewNodesToGrid: true,
  squareCanvasGrid: true,
  textCardDefaultWidth: 600,
  textCardMinWidth: 100,
  textCardMinHeight: 60,
  textCardBottomPadding: 16,
  textCardHeadingEnabled: false,
  textCardHeadingLevel: "2",
  disableFontSizeRelativeToZoom: true,
  bypassNativeZoomBreakpoint: true,
  showZoomBadge: true,
  showWordCountBadge: true,
  showCardSizeBadge: true,
  zoomBadgePosition: "top-right",
  canvasMetadataCompatibilityEnabled: true,
  enableSingleNodeLinks: true,
  enableSingleNodePopupReferenceCopy: false,
  combineCustomStylesInDropdown: false,
  nodeStylingFeatureEnabled: true,
  customNodeStyleAttributes: [],
  defaultTextNodeColor: "#000000",
  defaultTextNodeStyleAttributes: {},
  fileNodeTemplateEnabled: false,
  fileNodeTemplatePath: "",
  fileNodeTemplateFolder: "",
  edgesStylingFeatureEnabled: true,
  customEdgeStyleAttributes: [],
  inheritEdgeColorFromNode: false,
  defaultEdgeColor: "#8B8579",
  defaultEdgeLineDirection: "unidirectional",
  defaultEdgeStyleAttributes: {},
  edgeStyleUpdateWhileDragging: false,
  edgeStyleSquarePathRounded: true,
  edgeStylePathfinderAllowDiagonal: false,
  edgeStylePathfinderPathRounded: true,
  zOrderingControlFeatureEnabled: true,
  zOrderingControlShowOneLayerShiftOptions: false,
  aspectRatioControlFeatureEnabled: true,
  commandsFeatureEnabled: true,
  zoomToClonedNode: true,
  cloneNodeMargin: 20,
  expandNodeStepSize: 20,
  nativeFileSearchEnabled: true,
  floatingEdgeFeatureEnabled: true,
  allowFloatingEdgeCreation: true,
  newEdgeFromSideFloating: false,
  flipEdgeFeatureEnabled: true,
  betterExportFeatureEnabled: true,
  stableCardSpacingEnabled: true,
  cardCodeMirrorPreviewEnabled: true,
  cardCodeMirrorPreviewScope: "viewport",
  cardCodeMirrorPendingMode: "html",
  previewTableBorderZoomPercent: TABLE_BORDER_ZOOM_RANGE.max,
  cardHoverEditingEnabled: true,
  altDragDuplicateCardEnabled: true,
  growCardWhileEditingEnabled: true,
  fitCardHeightOnGripClick: true,
  zoomWhileEditingEnabled: true,
  oneNoteCardTypographyEnabled: false,
  cardTableWidthsEnabled: true,
  smoothCardEditingEnabled: true,
  autoResizeNodeSnapToGrid: true,
  shrinkCardOnTrailingBlankDeletion: true,
  fitCardHeightOnEditExit: true,
  fitCardWidthOnRightEdge: true,
  preventCardHeightClipping: true,
  protectScrollableCardHeight: false,
  collapsibleGroupsFeatureEnabled: true,
  collapsedGroupPreviewOnDrag: true,
  groupAutoExpandEnabled: true,
  groupAutoShrinkEnabled: true,
  groupAutoExpandPadding: 24,
  focusModeFeatureEnabled: false,
  smoothZoomDeferReflowEnabled: true,
  canvasEncapsulationEnabled: false,
  portalsFeatureEnabled: true,
  autoFileNodeEdgesFeatureEnabled: false,
  autoFileNodeEdgesFrontmatterKey: "canvas-edges",
  dragMergeCardEnabled: true,
  edgeHighlightEnabled: false,
  highlightIncomingEdges: false,
  edgeSelectionEnabled: false,
  selectEdgeByDirection: false,
  overviewModeFeatureEnabled: true,
  overviewModeZoomThreshold: 0.4,
  cardCodeMirrorZoomThreshold: 0.7,
  overviewModeDirectLeftDrag: true,
  overviewModeFileNodeTitle: "first-line",
  overviewModeGroupLabelScale: true,
  overviewModeMaxFontSize: 64,
  overviewModeScreenFontSize: 12,
  overviewModePrioritizeHighlighted: true,
  pastedTextFeatureEnabled: true,
  pastedTextConvertRichText: true,
  textCardMaxTableWidth: 1600,
  pastedTextLimitHeight: false,
  pastedTextMaxHeight: 600,
  mindmapFeatureEnabled: true,
  mindmapBranchButtons: true,
  mindmapChildNodeSpacing: 60,
  mindmapBottomChildNodeSpacing: 60,
  mindmapRightChildTopInViewport: true,
  mindmapDefaultEdgeAnchorStyle: "mindmap",
  mindmapParagraphAnnotationEnabled: true,
  mindmapEdgeOrderTooltipEnabled: true,
  mindmapArrowFollowLineDirection: true,
  mindmapSiblingNodeSpacing: 20,
  mindmapUseNavigationHotkeys: true,
  mindmapIThoughtsMovementEnabled: true,
  mindmapPropagateColorToEdges: true,
  mindmapUseFloatingNodeHotkeys: true,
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