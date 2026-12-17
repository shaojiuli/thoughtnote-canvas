// vendor/canvas-loom/src/presentation/commands/ExportSingleCardAsImageCommand.ts
var import_obsidian19 = require("obsidian");
var ExportSingleCardAsImageCommand = class {
  constructor(imageExportService, node, canvasFile, selectImageExportFolder) {
    this.imageExportService = imageExportService;
    this.node = node;
    this.canvasFile = canvasFile;
    this.selectImageExportFolder = selectImageExportFolder;
  }
  async copyToClipboard() {
    var _a;
    const cardContainer = (_a = this.node.nodeEl) == null ? void 0 : _a.querySelector(".canvas-node-container");
    if (!cardContainer) {
      new import_obsidian19.Notice(t2("notice.cardImageCopyFailed"));
      return;
    }
    try {
      await this.imageExportService.copyPreviewToClipboard(cardContainer);
      new import_obsidian19.Notice(t2("notice.cardImageCopied"));
    } catch (error) {
      console.error("Failed to copy single card as an image:", error);
      new import_obsidian19.Notice(t2("notice.cardImageCopyFailed"));
    }
  }
  async execute() {
    if (!this.canvasFile || this.canvasFile.extension !== "canvas") {
      new import_obsidian19.Notice(t2("notice.useWithOpenCanvasFile"));
      return;
    }
    const nodeElement = this.node.nodeEl;
    if (!nodeElement) {
      new import_obsidian19.Notice(t2("notice.cardImageExportFailed"));
      return;
    }
    const cardContainer = nodeElement.querySelector(".canvas-node-container");
    if (!cardContainer) {
      new import_obsidian19.Notice(t2("notice.cardImageExportFailed"));
      return;
    }
    try {
      const outputFolderPath = await this.selectImageExportFolder(this.canvasFile);
      if (outputFolderPath === null) {
        return;
      }
      const file = await this.imageExportService.exportPreview(
        cardContainer,
        this.canvasFile,
        1,
        outputFolderPath
      );
      new import_obsidian19.Notice(t2("notice.cardImageExported", { filePath: file.path }));
    } catch (error) {
      console.error("Failed to export single card as an image:", error);
      new import_obsidian19.Notice(t2("notice.cardImageExportFailed"));
    }
  }
};
var ExportSelectionAsImageCommand = class {
  constructor(imageExportService, canvas, nodes, canvasFile, selectImageExportFolder) {
    this.imageExportService = imageExportService;
    this.canvas = canvas;
    this.nodes = nodes;
    this.canvasFile = canvasFile;
    this.selectImageExportFolder = selectImageExportFolder;
  }
  async writeDebugLog(debugInfo, error) {
    var _a, _b, _c;
    try {
      const app = (_b = (_a = this.canvas) == null ? void 0 : _a.view) == null ? void 0 : _b.app;
      if (!((_c = app == null ? void 0 : app.vault) == null ? void 0 : _c.adapter)) return;
      const dumpDir = app.vault.configDir + "/plugins/thoughtnote-canvas/debug-dumps";
      if (!await app.vault.adapter.exists(dumpDir)) await app.vault.adapter.mkdir(dumpDir);
      const payload = {
        capturedAt: new Date().toISOString(),
        ...debugInfo,
        error: error ? {
          name: error.name || "Error",
          message: error.message || String(error),
          stack: error.stack || ""
        } : null
      };
      await app.vault.adapter.write(dumpDir + "/export-image-error.json", JSON.stringify(payload, null, 2));
    } catch (_e) {}
  }
  async renderSelectionPngBlob(debugInfo = {}) {
    var _a, _b;
    const canvas = this.canvas;
    debugInfo.stage = "validate-canvas";
    if (!canvas || !canvas.canvasEl) throw new Error("Canvas unavailable");
    const selected = this.nodes.filter((node) => node && typeof node.x === "number" && canvas.nodes.has(node.id));
    debugInfo.selectedIds = selected.map((n) => n.id);
    if (selected.length === 0) throw new Error("No cards selected");
    const nodeSet = new Set(selected);
    for (const node of selected) {
      var _a2;
      if (((_a2 = node.getData()) == null ? void 0 : _a2.type) !== "group") continue;
      for (const candidate of canvas.nodes.values()) {
        if (candidate !== node && candidate.x >= node.x && candidate.y >= node.y && candidate.x + candidate.width <= node.x + node.width && candidate.y + candidate.height <= node.y + node.height) {
          nodeSet.add(candidate);
        }
      }
    }
    const nodesToExport = [...nodeSet];
    const edgesToExport = [...canvas.edges.values()].filter((edge) => {
      var _a2, _b2;
      return nodeSet.has((_a2 = edge.from) == null ? void 0 : _a2.node) && nodeSet.has((_b2 = edge.to) == null ? void 0 : _b2.node);
    });
    debugInfo.nodesToExportCount = nodesToExport.length;
    debugInfo.edgesToExportCount = edgesToExport.length;
    const doc = canvas.canvasEl.ownerDocument;
    const win = doc.defaultView;
    if (!win) throw new Error("Window unavailable");
    const backgroundColor = win.getComputedStyle(canvas.canvasEl).getPropertyValue("--canvas-background") || win.getComputedStyle(canvas.wrapperEl || doc.body).backgroundColor || void 0;
    debugInfo.backgroundColor = backgroundColor;
    canvas.screenshotting = true;
    canvas.canvasEl.classList.add("is-exporting");
    canvas.canvasEl.classList.add("is-exporting-detailed");
    const cachedSelection = new Set(canvas.selection);
    canvas.deselectAll();
    const cachedViewport = { x: canvas.x, y: canvas.y, zoom: canvas.zoom };
    const cachedImageSrcs = /* @__PURE__ */ new Map();
    try {
      debugInfo.stage = "convert-images";
      const convertImages = (root) => {
        root.querySelectorAll("img").forEach((img) => {
          if (img.complete && img.naturalWidth > 0) {
            try {
              const c = doc.createElement("canvas");
              c.width = img.naturalWidth;
              c.height = img.naturalHeight;
              c.getContext("2d").drawImage(img, 0, 0);
              cachedImageSrcs.set(img, img.src);
              img.src = c.toDataURL("image/png");
            } catch (e) {}
          }
        });
      };
      convertImages(canvas.canvasEl);
      debugInfo.stage = "compute-bbox";
      let enlargedBBox = BBoxHelper.enlargeBBox(CanvasHelper.getBBox([...nodesToExport, ...edgesToExport]), 16);
      debugInfo.enlargedBBox = enlargedBBox;
      debugInfo.hasCanvasRect = Boolean(canvas.canvasRect);
      const canvasRect = canvas.canvasRect || canvas.wrapperEl.getBoundingClientRect();
      debugInfo.canvasRect = { width: canvasRect.width, height: canvasRect.height };
      const actualAspectRatio = canvasRect.width / Math.max(1, canvasRect.height);
      const targetW = enlargedBBox.maxX - enlargedBBox.minX;
      const targetH = enlargedBBox.maxY - enlargedBBox.minY;
      const targetAspectRatio = targetW / Math.max(1, targetH);
      let adjustedBBox = { ...enlargedBBox };
      if (actualAspectRatio > targetAspectRatio) {
        adjustedBBox.maxX = enlargedBBox.minX + targetH * actualAspectRatio;
      } else {
        adjustedBBox.maxY = enlargedBBox.minY + targetW / actualAspectRatio;
      }
      debugInfo.stage = "zoom-1";
      canvas.zoomToRealBbox(adjustedBBox);
      canvas.setViewport(canvas.tx, canvas.ty, canvas.tZoom);
      await sleep(10);
      let canvasScale = parseFloat(((_a = canvas.canvasEl.style.transform.match(/scale\((\d+(?:\.\d+)?)\)/)) == null ? void 0 : _a[1]) || "1");
      if (edgesToExport.length > 0) {
        debugInfo.stage = "zoom-edges";
        const edgePathsBBox = BBoxHelper.combineBBoxes(edgesToExport.map((edge) => {
          const edgeCenter = edge.getCenter();
          const labelWidth = edge.labelElement ? edge.labelElement.wrapperEl.getBoundingClientRect().width / canvasScale : 0;
          return { minX: edgeCenter.x - labelWidth / 2, minY: edgeCenter.y, maxX: edgeCenter.x + labelWidth / 2, maxY: edgeCenter.y };
        }));
        const enlargedEdgeBBox = BBoxHelper.enlargeBBox(edgePathsBBox, 16);
        enlargedBBox = BBoxHelper.combineBBoxes([enlargedBBox, enlargedEdgeBBox]);
        adjustedBBox = BBoxHelper.combineBBoxes([adjustedBBox, enlargedEdgeBBox]);
        canvas.zoomToRealBbox(adjustedBBox);
        canvas.setViewport(canvas.tx, canvas.ty, canvas.tZoom);
        await sleep(10);
      }
      canvasScale = parseFloat(((_b = canvas.canvasEl.style.transform.match(/scale\((\d+(?:\.\d+)?)\)/)) == null ? void 0 : _b[1]) || "1");
      const width = (enlargedBBox.maxX - enlargedBBox.minX) * canvasScale;
      const height = (enlargedBBox.maxY - enlargedBBox.minY) * canvasScale;
      const pixelRatio = Math.max(1, Math.min(2 / canvasScale, 14e3 / Math.max(1, width, height)));
      debugInfo.metrics = { canvasScale, width, height, pixelRatio, transform: canvas.canvasEl.style.transform };
      debugInfo.stage = "wait-mount";
      let unloadedNodes = nodesToExport.filter((node) => node.initialized === false || node.isContentMounted === false);
      const startTimestamp = performance.now();
      while (unloadedNodes.length > 0 && performance.now() - startTimestamp < MAX_ALLOWED_LOADING_TIME) {
        await sleep(10);
        unloadedNodes = nodesToExport.filter((node) => node.initialized === false || node.isContentMounted === false);
      }
      if (unloadedNodes.length > 0) {
        debugInfo.unloadedNodes = unloadedNodes.map((n) => ({ id: n.id, initialized: n.initialized, isContentMounted: n.isContentMounted }));
        throw new Error("Timed out waiting for selected cards to render");
      }
      const nodeElements = nodesToExport.map((node) => node.nodeEl);
      const edgePathAndArrowElements = edgesToExport.map((edge) => [edge.lineGroupEl, edge.lineEndGroupEl]).flat();
      const edgeLabelElements = edgesToExport.map((edge) => {
        var _a2;
        return (_a2 = edge.labelElement) == null ? void 0 : _a2.wrapperEl;
      }).filter((labelElement) => labelElement !== void 0);
      const filter = (element) => {
        var _a2, _b2, _c, _d;
        if (((_a2 = element.classList) == null ? void 0 : _a2.contains("ce-zoom-badge")) || ((_b2 = element.classList) == null ? void 0 : _b2.contains("ce-card-move-handle"))) return false;
        if (((_c = element.classList) == null ? void 0 : _c.contains("canvas-node")) && !nodeElements.includes(element)) return false;
        if (((_d = element.parentElement) == null ? void 0 : _d.classList) == null ? false : element.parentElement.classList.contains("canvas-edges") && !edgePathAndArrowElements.includes(element)) return false;
        if (element.classList && element.classList.contains("canvas-path-label-wrapper") && !edgeLabelElements.includes(element)) return false;
        return true;
      };
      debugInfo.stage = "toBlob";
      const pngBlob = await toBlob(canvas.canvasEl, {
        pixelRatio,
        backgroundColor,
        width,
        height,
        filter,
        skipFonts: true,
        fontEmbedCSS: ""
      });
      if (!pngBlob) throw new Error("Failed to encode PNG");
      debugInfo.blobSize = pngBlob.size;
      return { pngBlob, win };
    } finally {
      cachedImageSrcs.forEach((src, img) => {
        img.src = src;
      });
      canvas.screenshotting = false;
      canvas.canvasEl.classList.remove("is-exporting");
      canvas.canvasEl.classList.remove("is-exporting-detailed");
      canvas.updateSelection(() => canvas.selection = cachedSelection);
      canvas.setViewport(cachedViewport.x, cachedViewport.y, cachedViewport.zoom);
    }
  }
  async copyToClipboard() {
    var _a, _b;
    const debugInfo = { action: "copy", stage: "start" };
    try {
      const win = (_b = (_a = this.canvas) == null ? void 0 : _a.canvasEl) == null ? void 0 : _b.ownerDocument.defaultView;
      if (!(win == null ? void 0 : win.ClipboardItem) || !((_a = win.navigator.clipboard) == null ? void 0 : _a.write)) {
        throw new Error("Clipboard image write unsupported");
      }
      const pngPromise = this.renderSelectionPngBlob(debugInfo).then((r) => {
        debugInfo.stage = "clipboard-write";
        return r.pngBlob;
      });
      debugInfo.stage = "clipboard-write";
      await win.navigator.clipboard.write([new win.ClipboardItem({ "image/png": pngPromise })]);
      new import_obsidian19.Notice(t2("notice.cardImageCopied"));
    } catch (error) {
      console.error("Failed to copy selected cards as an image:", error, debugInfo);
      await this.writeDebugLog(debugInfo, error);
      new import_obsidian19.Notice(t2("notice.cardImageCopyFailed") + ": " + ((error == null ? void 0 : error.message) || String(error)));
    }
  }
  async execute() {
    if (!this.canvasFile || this.canvasFile.extension !== "canvas") {
      new import_obsidian19.Notice(t2("notice.useWithOpenCanvasFile"));
      return;
    }
    const debugInfo = { action: "export", stage: "select-folder" };
    try {
      const outputFolderPath = await this.selectImageExportFolder(this.canvasFile);
      if (outputFolderPath === null) return;
      const { pngBlob } = await this.renderSelectionPngBlob(debugInfo);
      debugInfo.stage = "write-file";
      const arrayBuffer = await pngBlob.arrayBuffer();
      const file = await this.imageExportService.writer.createWorkbenchPreviewImage(
        arrayBuffer,
        this.canvasFile,
        this.nodes.length,
        outputFolderPath
      );
      new import_obsidian19.Notice(t2("notice.cardImageExported", { filePath: file.path }));
    } catch (error) {
      console.error("Failed to export selected cards as an image:", error, debugInfo);
      await this.writeDebugLog(debugInfo, error);
      new import_obsidian19.Notice(t2("notice.cardImageExportFailed") + ": " + ((error == null ? void 0 : error.message) || String(error)));
    }
  }
};