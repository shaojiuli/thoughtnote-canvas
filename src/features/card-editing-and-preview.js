// src/canvas-extensions/reading-mode-fix-canvas-extension.ts
var ReadingModeFixCanvasExtension = class extends CanvasExtension {
  constructor() {
    super(...arguments);
    // node-rendered fires on every render; hooking the same renderer repeatedly accumulates callbacks
    this.hookedRenderers = /* @__PURE__ */ new WeakSet();
  }
  isEnabled() {
    return "readingModeFixEnabled";
  }
  init() {
    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas-enhance:node-rendered",
      (_canvas, node) => this.updateNodeRenderer(node)
    ));
    this.plugin.registerEvent(this.plugin.app.workspace.on(
      "canvas-enhance:node-editing-state-changed",
      (_canvas, node, isEditing) => {
        if (isEditing) return;
        this.updateNodeRenderer(node);
      }
    ));
  }
  updateNodeRenderer(node) {
    var _a, _b;
    const renderer = (_b = (_a = node.child) == null ? void 0 : _a.previewMode) == null ? void 0 : _b.renderer;
    if (!renderer) return;
    if (this.hookedRenderers.has(renderer)) return;
    this.hookedRenderers.add(renderer);
    renderer.onRendered(() => {
      var _a2;
      let text = (_a2 = renderer.text) != null ? _a2 : "";
      text = text.split('<span class="vertical-space">&nbsp;</span>\n').join("\n");
      text = text.split("\n").join('<span class="vertical-space">&nbsp;</span>\n');
      renderer.set(text);
    });
  }
};

function stripInlineHtmlTags(text) {
  return String(text || "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/?(?:span|mark|strong|b|em|i|u|s|del|sub|sup|font)(?:\s[^>]*)?>/gi, "");
}
function cardMarkdownToPlainText(source) {
  const lines = String(source || "").split(/\r?\n/);
  const out = [];
  let textBuffer = [];
  let inFence = false;
  const flushText = () => {
    if (!textBuffer.length) return;
    const raw = stripInlineHtmlTags(textBuffer.join("\n"));
    out.push(copyVisibleCardText(raw, [{ from: 0, to: raw.length }]));
    textBuffer = [];
  };
  const isTableRowAt = (idx) => {
    if (!lines[idx].includes("|")) return false;
    if (isTableDelimiterLine(lines[idx])) return true;
    for (let j = idx - 1; j >= 0 && lines[j].includes("|"); j--) {
      if (isTableDelimiterLine(lines[j])) return true;
    }
    for (let j = idx + 1; j < lines.length && lines[j].includes("|"); j++) {
      if (isTableDelimiterLine(lines[j])) return true;
    }
    return false;
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*(?:`{3,}|~{3,})/.test(line)) {
      inFence = !inFence;
      textBuffer.push(line);
      continue;
    }
    if (!inFence && isTableRowAt(i)) {
      flushText();
      if (isTableDelimiterLine(line)) continue;
      const cells = splitTableRowCells(line).map(({ from, to }) => {
        const cleanCell = stripInlineHtmlTags(line.slice(from, to));
        return copyVisibleCardText(cleanCell, [{ from: 0, to: cleanCell.length }]).trim();
      });
      out.push(cells.join("\t"));
    } else {
      textBuffer.push(line);
    }
  }
  flushText();
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

// src/canvas-extensions/card-editing-canvas-extension.ts
var import_state4 = require("@codemirror/state");
var import_view5 = require("@codemirror/view");

// src/utils/card-preview-indent.ts
var leadingSpace = /^[ \t\u00a0\u3000]+(?=[^ \t\u00a0\u3000\r\n])/;
var layoutWhitespace = /(?:^[ \t\u00a0\u3000]+(?=\S)|[ \u00a0]{2,}(?=\S)|\t|&#(?:0*32|x0*20);)/im;
function preserveCardPreviewIndent(source, result) {
  if (!layoutWhitespace.test(source)) return result;
  const lines = source.split(/\r\n?|\n/);
  let changed = false;
  const sections = result.sections.map((section) => {
    if (!section.html.startsWith("<p>") || !section.html.endsWith("</p>")) return section;
    const { start, end } = section.pos;
    const sourceLines = lines.slice(start.line, end.line + 1);
    if (!sourceLines.some((line) => layoutWhitespace.test(line))) return section;
    const prefixes2 = sourceLines.map((line) => {
      var _a, _b;
      return (_b = (_a = line.match(leadingSpace)) == null ? void 0 : _a[0]) != null ? _b : "";
    });
    const rendered = section.html.slice(3, -4).split(/(?:<br\s*\/?>)?\n/);
    if (rendered.length !== prefixes2.length) return section;
    const paragraph = rendered.map((line, index) => prefixes2[index] ? prefixes2[index] + line.trimStart() : line);
    changed = true;
    return { ...section, html: '<p class="ce-card-preview-indent">' + paragraph.join("<br>") + "</p>" };
  });
  return changed ? { ...result, sections } : result;
}
function getCardPreviewRenderer(node) {
  var _a, _b;
  const renderer = (_b = (_a = node.child) == null ? void 0 : _a.previewMode) == null ? void 0 : _b.renderer;
  if (typeof (renderer == null ? void 0 : renderer.parseFinish) === "function" && typeof renderer.rerender === "function") return renderer;
}
function injectGapStyle(tagHtml, gapLines) {
  return tagHtml.replace(/^<([a-z0-9-]+)([^>]*)>/i, (_m, tag, attrs) => {
    const withAttr = /data-ce-has-gap=/i.test(attrs) ? attrs : attrs + ' data-ce-has-gap="true"';
    if (/style="([^"]*)"/i.test(withAttr)) {
      return "<" + tag + withAttr.replace(/style="([^"]*)"/i, (_s, existing) => `style="${existing};--ce-gap-lines:${gapLines};"`) + ">";
    }
    return "<" + tag + withAttr + ` style="--ce-gap-lines:${gapLines};">`;
  });
}
function splitParagraphBrLines(html) {
  const m = html.match(/^<p(\b[^>]*)>([\s\S]*)<\/p>$/i);
  if (!m) return html;
  const attrs = m[1];
  const inner = m[2];
  if (!/<br\s*\/?>/i.test(inner)) return html;
  const parts = inner.split(/<br\s*\/?>\r?\n?/i);
  if (parts.length <= 1) return html;
  return parts.map((part) => `<p${attrs}>${part || "<br>"}</p>`).join("");
}
function splitListLazyContinuations(html, doc) {
  if (!doc || !/<br\s*\/?>/i.test(html)) return html;
  const tpl = doc.createElement("template");
  tpl.innerHTML = html;
  const listEl = tpl.content.firstElementChild;
  if (!listEl || (listEl.tagName !== "UL" && listEl.tagName !== "OL")) return html;
  let hasSplit = false;
  const outNodes = [];
  let curList = null;
  const ensureList = () => {
    if (!curList) {
      curList = doc.createElement(listEl.tagName);
      curList.className = listEl.className;
      outNodes.push(curList);
    }
    return curList;
  };
  for (const child of Array.from(listEl.children)) {
    if (child.tagName !== "LI") {
      ensureList().appendChild(child);
      continue;
    }
    const innerP = child.querySelector(":scope > p");
    const container = innerP || child;
    const rawInner = container.innerHTML;
    if (!/<br\s*\/?>/i.test(rawInner)) {
      ensureList().appendChild(child);
      continue;
    }
    const parts = rawInner.split(/<br\s*\/?>\r?\n?/i);
    if (parts.length <= 1) {
      ensureList().appendChild(child);
      continue;
    }
    hasSplit = true;
    container.innerHTML = parts[0];
    ensureList().appendChild(child);
    curList = null;
    const baseAttr = child.getAttribute("data-line");
    const baseRel = baseAttr !== null ? parseInt(baseAttr, 10) : NaN;
    for (let k = 1; k < parts.length; k++) {
      const p = doc.createElement("p");
      p.className = "ce-card-continuation";
      p.setAttribute("dir", "auto");
      if (Number.isInteger(baseRel)) p.setAttribute("data-ce-rel-line", String(baseRel + k));
      p.innerHTML = parts[k] || "<br>";
      outNodes.push(p);
    }
  }
  if (!hasSplit) return html;
  const wrap = doc.createElement("div");
  for (const n of outNodes) wrap.appendChild(n);
  return wrap.innerHTML;
}
function computeCmListIndentPx(rawLine) {
  if (typeof rawLine !== "string") return null;
  const m = rawLine.match(/^([ \t]*)([-+*]|\d+[.)])[ \t]+/);
  if (!m) return null;
  const ws = m[1];
  const marker = m[2];
  let spaces = 0;
  let tabs = 0;
  for (let i = 0; i < ws.length; i++) {
    if (ws[i] === "\t") tabs += 1;
    else spaces += 1;
  }
  tabs += Math.floor(spaces / 4);
  const remSpaces = spaces % 4;
  const baseMarker = /^[-+*]$/.test(marker) ? 13 : 13 + Math.max(0, marker.length - 1) * 5;
  return baseMarker + tabs * 26 + remSpaces * 2.5;
}
function syncListPreviewLayout(html, doc, sourceLines, baseLine) {
  if (!doc) return html;
  const tpl = doc.createElement("template");
  tpl.innerHTML = html;
  let modified = false;
  const walkList = (listEl, parentIndent) => {
    for (const child of Array.from(listEl.children)) {
      if (child.tagName !== "LI") continue;
      let nextParentIndent = parentIndent;
      if (sourceLines && !child.classList.contains("task-list-item")) {
        const lineAttr = child.getAttribute("data-line");
        if (lineAttr !== null) {
          const relLine = parseInt(lineAttr, 10);
          if (Number.isInteger(relLine)) {
            const target = computeCmListIndentPx(sourceLines[baseLine + relLine]);
            if (target !== null) {
              const delta = Math.max(0, target - parentIndent);
              child.style.setProperty("--ce-li-indent", `${delta}px`);
              child.setAttribute("data-ce-li-indent", "true");
              nextParentIndent = parentIndent + delta;
              modified = true;
            }
          }
        }
      }
      for (const node of Array.from(child.childNodes)) {
        if (node.nodeType !== 1) continue;
        const tag = node.tagName;
        if (tag === "UL" || tag === "OL") {
          walkList(node, nextParentIndent);
        } else if (tag === "BR") {
          const hasAfter = Array.from(child.childNodes).slice(Array.from(child.childNodes).indexOf(node) + 1).some((n) => n.nodeType === 1 || (n.nodeType === 3 && n.data.trim().length > 0));
          if (hasAfter) {
            const spacer = doc.createElement("span");
            spacer.className = "ce-card-list-br";
            node.replaceWith(spacer);
            modified = true;
          }
        } else if (tag === "P") {
          const brs = Array.from(node.querySelectorAll("br"));
          for (const br of brs) {
            if (br.closest("pre, code")) continue;
            const nextSib = br.nextSibling;
            const hasAfter = nextSib && (nextSib.nodeType === 1 || (nextSib.nodeType === 3 && nextSib.data.trim().length > 0));
            if (hasAfter) {
              const spacer = doc.createElement("span");
              spacer.className = "ce-card-list-br";
              br.replaceWith(spacer);
              modified = true;
            }
          }
        }
      }
    }
  };
  for (const el of Array.from(tpl.content.children)) {
    if (el.tagName === "UL" || el.tagName === "OL") {
      walkList(el, 0);
    }
  }
  return modified ? tpl.innerHTML : html;
}
function matchPreviewTableGaps(result, source, doc) {
  let changed = false;
  const sourceLines = typeof source === "string" ? source.split(/\r\n?|\n/) : null;
  const sections = result.sections.map((section, index) => {
    let nextHtml = splitParagraphBrLines(section.html);
    if (doc && /^<(?:ul|ol)(?:\s|>)/i.test(nextHtml)) {
      nextHtml = splitListLazyContinuations(nextHtml, doc);
      nextHtml = syncListPreviewLayout(nextHtml, doc, sourceLines, section.pos.start.line);
    }
    const previous = result.sections[index - 1];
    if (previous) {
      const blankLines = section.pos.start.line - previous.pos.end.line - 1;
      if (Number.isInteger(blankLines) && blankLines >= 1) {
        if (/^<table(?:\s|>)/.test(nextHtml) && /^<(?:p|table|h[1-6])(?:\s|>)/.test(previous.html)) {
          const effectiveBlankLines = /^<p(?:\s|>)/.test(previous.html) || blankLines >= 2 ? blankLines - 1 : blankLines;
          if (effectiveBlankLines >= 1) {
            nextHtml = nextHtml.replace("<table", `<table data-ce-table-gap-lines="${effectiveBlankLines}" style="--ce-table-gap-lines:${effectiveBlankLines};"`);
          }
        } else if (/^<(?:p|h[1-6]|ul|ol|blockquote|pre|hr)(?:\s|>)/i.test(nextHtml)) {
          nextHtml = injectGapStyle(nextHtml, blankLines);
        }
      }
    }
    if (sourceLines && /^<(?:ul|ol)(?:\s|>)/i.test(nextHtml) && nextHtml.includes("data-line=")) {
      const baseLine = section.pos.start.line;
      let firstLi = true;
      nextHtml = nextHtml.replace(/<li\b[^>]*\bdata-line="(\d+)"[^>]*>/gi, (tag, lineStr) => {
        const relLine = parseInt(lineStr, 10);
        if (firstLi) {
          firstLi = false;
          return tag;
        }
        const absLine = baseLine + relLine;
        let blanks = 0;
        for (let k = absLine - 1; k >= baseLine && sourceLines[k] !== void 0; k--) {
          if (sourceLines[k].trim() === "") blanks++;
          else break;
        }
        return blanks >= 1 ? injectGapStyle(tag, blanks) : tag;
      });
    }
    if (nextHtml !== section.html) {
      changed = true;
      return { ...section, html: nextHtml };
    }
    return section;
  });
  return changed ? { ...result, sections } : result;
}
function decorateStarsInRoot(root, doc) {
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const stars = [];
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    var _a;
    if (text.data.includes("\u2605") && !((_a = text.parentElement) == null ? void 0 : _a.closest("script, style, textarea, svg, math")))
      stars.push(text);
  }
  if (!stars.length) return false;
  for (const text of stars) {
    const parts = text.data.split("\u2605");
    const replacement = doc.createDocumentFragment();
    replacement.append(parts[0]);
    for (const part of parts.slice(1)) {
      const icon = doc.createElement("span");
      icon.className = "ce-card-star";
      icon.textContent = "\u2605";
      replacement.append(icon, part);
    }
    text.replaceWith(replacement);
  }
  return true;
}
var previewLinkExcludedSelector = "pre, code, script, style, svg, math, mjx-container, textarea, a, .math, .katex";
var previewLinkSchemeRe = /^(?:[a-zA-Z]:[\\/]|(?:https?|file|obsidian|zotero|mailto|vscode|onenote):(?:\S)|(?:\.{1,2}[\\/]|\/)\S)/;
function isLikelyMarkdownLinkTarget(url) {
  if (!url || /[\r\n<>]/.test(url)) return false;
  if (previewLinkSchemeRe.test(url)) return true;
  if (/[\\/]/.test(url) && !/^[,.;:!?。，、；：！？]/.test(url)) {
    return /\.[a-zA-Z0-9]{1,8}(?:$|[?#])/.test(url) || url.includes("://");
  }
  return false;
}
function stripMarkdownLinkTitle(raw) {
  const trimmed = raw.trim();
  if (trimmed.startsWith("<") && trimmed.endsWith(">") && trimmed.length >= 2) {
    return trimmed.slice(1, -1).trim();
  }
  const quoted = trimmed.match(/^(.*?)\s+(?:"[^"\r\n]*"|'[^'\r\n]*')$/);
  if (quoted && isLikelyMarkdownLinkTarget(quoted[1].trim())) return quoted[1].trim();
  return trimmed;
}
function encodePreviewHref(rawUrl) {
  const normalized = /^[a-zA-Z]:\\/.test(rawUrl) ? rawUrl.replace(/\\/g, "/") : rawUrl;
  try {
    return encodeURI(decodeURI(normalized));
  } catch {
    return encodeURI(normalized);
  }
}
function createPreviewLinkElement(doc, label, rawUrl) {
  const encoded = encodePreviewHref(rawUrl);
  const link = doc.createElement("a");
  link.setAttribute("href", encoded);
  link.className = "external-link";
  link.setAttribute("rel", "noopener nofollow");
  link.setAttribute("aria-label", encoded);
  link.setAttribute("data-tooltip-position", "top");
  link.setAttribute("target", "_blank");
  link.textContent = label;
  return link;
}
function countPrecedingBackslashes(str, idx) {
  let count = 0;
  for (let i = idx - 1; i >= 0 && str[i] === "\\"; i--) count++;
  return count;
}
function findClosingMarkdownParen(str, openParenIdx) {
  let depth = 1;
  for (let i = openParenIdx + 1; i < str.length; i++) {
    const ch = str[i];
    if (ch === "\r" || ch === "\n") return -1;
    if (ch === "\\" && i + 1 < str.length) {
      i++;
      continue;
    }
    if (ch === "(") depth++;
    else if (ch === ")") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}
function findMarkdownLinksInText(str) {
  const matches = [];
  let cursor = 0;
  while (cursor < str.length) {
    const open = str.indexOf("[", cursor);
    if (open === -1) break;
    if (countPrecedingBackslashes(str, open) % 2 === 1) {
      cursor = open + 1;
      continue;
    }
    if (open > 0 && str[open - 1] === "!" && countPrecedingBackslashes(str, open - 1) % 2 === 0) {
      cursor = open + 1;
      continue;
    }
    let close = -1;
    let restarted = false;
    for (let i = open + 1; i < str.length; i++) {
      const ch = str[i];
      if (ch === "\r" || ch === "\n") break;
      if (ch === "\\" && i + 1 < str.length) {
        i++;
        continue;
      }
      if (ch === "[") {
        cursor = i;
        restarted = true;
        break;
      }
      if (ch === "]") {
        close = i;
        break;
      }
    }
    if (restarted) continue;
    if (close === -1 || close === open + 1 || str[close + 1] !== "(") {
      cursor = open + 1;
      continue;
    }
    const closeParen = findClosingMarkdownParen(str, close + 1);
    if (closeParen === -1) {
      cursor = close + 2;
      continue;
    }
    const label = str.slice(open + 1, close);
    const url = stripMarkdownLinkTitle(str.slice(close + 2, closeParen));
    if (label && isLikelyMarkdownLinkTarget(url)) {
      matches.push({ start: open, end: closeParen + 1, label, url });
      cursor = closeParen + 1;
    } else {
      cursor = close + 2;
    }
  }
  return matches;
}
function mergeAutolinkSplitLinks(root, doc) {
  let changed = false;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const candidates = [];
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    var _a;
    if (!text.data || !text.data.includes("](")) continue;
    if ((_a = text.parentElement) == null ? void 0 : _a.closest(previewLinkExcludedSelector)) continue;
    candidates.push(text);
  }
  for (const text of candidates) {
    if (!text.isConnected) continue;
    const anchor = text.nextSibling;
    const after = anchor == null ? void 0 : anchor.nextSibling;
    if (!anchor || anchor.nodeType !== 1 || anchor.tagName !== "A") continue;
    if (!after || after.nodeType !== 3 || !after.data) continue;
    const leadMatch = text.data.match(/^(.*)\[([^\[\]\r\n]+)\]\($/s);
    if (!leadMatch) continue;
    const prefix = leadMatch[1];
    const openIdx = prefix.length;
    if (countPrecedingBackslashes(text.data, openIdx) % 2 === 1) continue;
    if (openIdx > 0 && text.data[openIdx - 1] === "!" && countPrecedingBackslashes(text.data, openIdx - 1) % 2 === 0) continue;
    const tailClose = findClosingMarkdownParen("(" + after.data, 0);
    if (tailClose === -1) continue;
    const afterUrlPart = after.data.slice(0, tailClose - 1);
    const suffix = after.data.slice(tailClose);
    const rawAnchorUrl = anchor.getAttribute("href") || anchor.textContent || "";
    const fullUrl = stripMarkdownLinkTitle(rawAnchorUrl + afterUrlPart);
    if (!isLikelyMarkdownLinkTarget(fullUrl)) continue;
    const frag = doc.createDocumentFragment();
    if (prefix) frag.append(doc.createTextNode(prefix));
    frag.append(createPreviewLinkElement(doc, leadMatch[2], fullUrl));
    if (suffix) frag.append(doc.createTextNode(suffix));
    text.before(frag);
    text.remove();
    anchor.remove();
    after.remove();
    changed = true;
  }
  return changed;
}
function normalizePreviewMarkdownLinksInRoot(root, doc) {
  let sectionChanged = mergeAutolinkSplitLinks(root, doc);
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const textTargets = [];
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    var _a;
    if (!text.data || !text.data.includes("](")) continue;
    if ((_a = text.parentElement) == null ? void 0 : _a.closest(previewLinkExcludedSelector)) continue;
    const matches = findMarkdownLinksInText(text.data);
    if (matches.length) textTargets.push({ text, matches });
  }
  for (const { text, matches } of textTargets) {
    const str = text.data;
    const frag = doc.createDocumentFragment();
    let pos = 0;
    for (const m of matches) {
      if (m.start > pos) frag.append(doc.createTextNode(str.slice(pos, m.start)));
      frag.append(createPreviewLinkElement(doc, m.label, m.url));
      pos = m.end;
    }
    if (pos < str.length) frag.append(doc.createTextNode(str.slice(pos)));
    text.replaceWith(frag);
    sectionChanged = true;
  }
  return sectionChanged;
}
var inlinePunctuationBreakFastRe = /<\/(?:strong|b|em|i|del|s|mark|code|a|sup|sub)>[\u3002\uFF0C\u3001\uFF1B\uFF1A\uFF01\uFF1F\uFF09\u3011\u300B\u300D\u300F\u201D\u2019]/i;
var inlinePunctuationBreakLeadRe = /^[\u3002\uFF0C\u3001\uFF1B\uFF1A\uFF01\uFF1F\uFF09\u3011\u300B\u300D\u300F\u201D\u2019]/;
var inlineBreakPrevTags = /* @__PURE__ */ new Set(["STRONG", "B", "EM", "I", "DEL", "S", "MARK", "CODE", "A", "SUP", "SUB"]);
function allowInlinePunctuationBreaksInRoot(root, doc) {
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const targets = [];
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    var _a;
    const prev = text.previousSibling;
    if (prev && prev.nodeType === 1 && inlineBreakPrevTags.has(prev.tagName) && inlinePunctuationBreakLeadRe.test(text.data || "") && !((_a = text.parentElement) == null ? void 0 : _a.closest("pre, code, script, style, svg, math, textarea"))) {
      targets.push(text);
    }
  }
  if (!targets.length) return false;
  for (const text of targets) text.before(doc.createElement("wbr"));
  return true;
}
function transformPreviewHtmlResult(result, doc, options) {
  if (!doc || !Array.isArray(result == null ? void 0 : result.sections)) return result;
  const { normalizeLinks, punctuationBreaks, stars } = options;
  if (!normalizeLinks && !punctuationBreaks && !stars) return result;
  let changed = false;
  const sections = result.sections.map((section) => {
    if (!section || typeof section.html !== "string") return section;
    const wantLinks = Boolean(normalizeLinks && section.html.includes("]("));
    const wantPunctuation = Boolean(punctuationBreaks && inlinePunctuationBreakFastRe.test(section.html));
    const wantStars = Boolean(stars && section.html.includes("\u2605"));
    if (!wantLinks && !wantPunctuation && !wantStars) return section;
    const template = doc.createElement("template");
    template.innerHTML = section.html;
    const linkChanged = wantLinks && normalizePreviewMarkdownLinksInRoot(template.content, doc);
    const punctChanged = (wantPunctuation || punctuationBreaks && linkChanged) && allowInlinePunctuationBreaksInRoot(template.content, doc);
    const starChanged = wantStars && decorateStarsInRoot(template.content, doc);
    if (!linkChanged && !punctChanged && !starChanged) return section;
    changed = true;
    return { ...section, html: template.innerHTML };
  });
  return changed ? { ...result, sections } : result;
}
function applyPreviewNoIndentLines(result, noIndentSet) {
  if (!noIndentSet || !noIndentSet.size || !Array.isArray(result == null ? void 0 : result.sections)) return result;
  let changed = false;
  const sections = result.sections.map((section) => {
    var _a;
    if (!section || typeof section.html !== "string") return section;
    const startLine = Number.isInteger((_a = section.pos) == null ? void 0 : _a.start && section.pos.start.line) ? section.pos.start.line : -1;
    if (startLine < 0) return section;
    let nextHtml = section.html;
    let sectionChanged = false;
    if (/^<p(\b|>)/i.test(nextHtml)) {
      let idx = 0;
      nextHtml = nextHtml.replace(/<p(\b[^>]*)>/gi, (match, attrs) => {
        const lineNo = startLine + 1 + idx;
        idx++;
        if (!noIndentSet.has(lineNo) || /data-ce-no-indent=/i.test(attrs)) return match;
        sectionChanged = true;
        return "<p" + attrs + ' data-ce-no-indent="true">';
      });
    } else if (nextHtml.includes("ce-card-continuation")) {
      nextHtml = nextHtml.replace(/<p(\b[^>]*\bce-card-continuation\b[^>]*)>/gi, (match, attrs) => {
        const relMatch = attrs.match(/\bdata-ce-rel-line="(\d+)"/i);
        if (!relMatch || /data-ce-no-indent=/i.test(attrs)) return match;
        const lineNo = startLine + 1 + parseInt(relMatch[1], 10);
        if (!noIndentSet.has(lineNo)) return match;
        sectionChanged = true;
        return "<p" + attrs + ' data-ce-no-indent="true">';
      });
    }
    if (!sectionChanged) return section;
    changed = true;
    return { ...section, html: nextHtml };
  });
  return changed ? { ...result, sections } : result;
}
function patchCardPreview(renderer, doc, stableSpacing, noIndentSet) {
  var _a;
  let changed = false;
  const unpatch = around(renderer, {
    parseFinish: (next) => function(source, result) {
      const base = stableSpacing ? matchPreviewTableGaps(preserveCardPreviewIndent(source, result), source, doc) : result;
      const layout = applyPreviewNoIndentLines(base, noIndentSet);
      const preview = transformPreviewHtmlResult(layout, doc, {
        normalizeLinks: stableSpacing,
        punctuationBreaks: stableSpacing,
        stars: source.includes("\u2605")
      });
      changed = preview !== result;
      next.call(this, source, preview);
    }
  });
  if ((noIndentSet == null ? void 0 : noIndentSet.size) || ((_a = renderer.text) == null ? void 0 : _a.includes("\u2605")) || stableSpacing && renderer.text && (renderer.text.includes("\n") || layoutWhitespace.test(renderer.text) || renderer.text.includes("|") || /[*_\x60~\]]/.test(renderer.text)))
    renderer.rerender(false);
  return (rerender) => {
    unpatch();
    if (rerender && changed) renderer.rerender(false);
  };
}

// src/utils/card-preview-table-borders.ts
var svgNS = "http://www.w3.org/2000/svg";
var tableSelector = ".markdown-preview-view .markdown-preview-section > .el-table > table";
var gridClass = "ce-card-preview-table-grid";
function border(style, side) {
  return {
    width: style[`border${side}Style`] === "solid" ? parseFloat(style[`border${side}Width`]) : 0,
    color: style[`border${side}Color`]
  };
}
function wider(first, second) {
  return second && second.width > first.width ? second : first;
}
function observePreviewTableBorders(node) {
  const host = node.contentEl;
  const doc = host.ownerDocument;
  const win = doc.defaultView;
  const tables = /* @__PURE__ */ new Map();
  const observed = /* @__PURE__ */ new Set();
  let pending = 0;
  function removeGrid(table, grid) {
    table.classList.remove(gridClass);
    grid.remove();
    tables.delete(table);
  }
  function render(table, grid, scale) {
    var _a, _b;
    table.classList.remove(gridClass);
    const rows = Array.from(table.rows, (row) => Array.from(row.cells));
    const columns = (_a = rows[0]) == null ? void 0 : _a.length;
    const rect = table.getBoundingClientRect();
    if (!rect.width || !rect.height || !columns || win.getComputedStyle(table).borderCollapse !== "collapse" || rows.some((row) => row.length !== columns || row.some((cell) => cell.rowSpan !== 1 || cell.colSpan !== 1))) {
      grid.replaceChildren();
      return;
    }
    const styles = rows.map((row) => row.map((cell) => win.getComputedStyle(cell)));
    const boxes = rows.map((row) => row.map((cell) => cell.getBoundingClientRect()));
    const strokes = [];
    function stroke(x, y, width, height, color) {
      if (!(width > 0 && height > 0)) return;
      const line = doc.createElementNS(svgNS, "rect");
      line.setAttribute("x", x.toFixed(4));
      line.setAttribute("y", y.toFixed(4));
      line.setAttribute("width", width.toFixed(4));
      line.setAttribute("height", height.toFixed(4));
      line.setAttribute("fill", color);
      strokes.push(line);
    }
    const rtl = win.getComputedStyle(table).direction === "rtl";
    for (const [i, row] of boxes.entries()) {
      for (const [j, cell] of row.entries()) {
        const style = styles[i][j];
        const x = (cell.left - rect.left) / scale;
        const y = (cell.top - rect.top) / scale;
        const width = cell.width / scale;
        const height = cell.height / scale;
        const top = border(style, "Top");
        const above = (_b = styles[i - 1]) == null ? void 0 : _b[j];
        const horizontal = above ? wider(border(above, "Bottom"), top) : top;
        stroke(x - horizontal.width / 2, y - horizontal.width / 2, width + horizontal.width, horizontal.width, horizontal.color);
        if (i === rows.length - 1) {
          const bottom = border(style, "Bottom");
          stroke(x - bottom.width / 2, y + height - bottom.width / 2, width + bottom.width, bottom.width, bottom.color);
        }
        const before = styles[i][j - 1];
        const start = border(style, rtl ? "Right" : "Left");
        const vertical = before ? wider(border(before, rtl ? "Left" : "Right"), start) : start;
        stroke(x + (rtl ? width : 0) - vertical.width / 2, y - vertical.width / 2, vertical.width, height + vertical.width, vertical.color);
        if (j === columns - 1) {
          const end = border(style, rtl ? "Left" : "Right");
          stroke(x + (rtl ? 0 : width) - end.width / 2, y - end.width / 2, end.width, height + end.width, end.color);
        }
      }
    }
    const parent = grid.parentElement.getBoundingClientRect();
    grid.style.left = (rect.left - parent.left) / scale + "px";
    grid.style.top = (rect.top - parent.top) / scale + "px";
    grid.style.width = rect.width / scale + "px";
    grid.style.height = rect.height / scale + "px";
    const lines = doc.createDocumentFragment();
    for (const line of strokes) lines.appendChild(line);
    grid.replaceChildren(lines);
    table.classList.toggle(gridClass, strokes.length > 0);
  }
  function sync() {
    var _a, _b;
    pending = 0;
    if (!host.isConnected) return;
    const transform = win.getComputedStyle(node.canvas.canvasEl).transform;
    const scale = new win.DOMMatrixReadOnly(transform === "none" ? void 0 : transform).a;
    if (!(scale > 0)) return;
    const mounted = new Set(Array.from(host.querySelectorAll(tableSelector)));
    for (const [table, grid] of tables) {
      if (mounted.has(table) && table.parentElement === grid.parentElement) continue;
      removeGrid(table, grid);
    }
    const targets = /* @__PURE__ */ new Set();
    for (const table of mounted) {
      let grid = tables.get(table);
      if (!grid) {
        grid = doc.createElementNS(svgNS, "svg");
        grid.classList.add(gridClass);
        grid.setAttribute("aria-hidden", "true");
        grid.setAttribute("shape-rendering", "crispEdges");
        table.after(grid);
        tables.set(table, grid);
      }
      render(table, grid, scale);
      targets.add(table);
      for (const row of Array.from(table.rows)) targets.add(row);
      for (const cell of Array.from((_b = (_a = table.rows[0]) == null ? void 0 : _a.cells) != null ? _b : [])) targets.add(cell);
    }
    for (const target of observed) {
      if (targets.has(target)) continue;
      resize.unobserve(target);
      observed.delete(target);
    }
    for (const target of targets) {
      if (observed.has(target)) continue;
      resize.observe(target);
      observed.add(target);
    }
  }
  const schedule = () => {
    if (!pending) pending = win.requestAnimationFrame(sync);
  };
  const resize = new win.ResizeObserver(schedule);
  const mutations = new win.MutationObserver((records) => {
    if (records.some((record) => !(record.target instanceof win.SVGElement))) schedule();
  });
  mutations.observe(host, { childList: true, subtree: true });
  schedule();
  return {
    schedule,
    dispose() {
      if (pending) win.cancelAnimationFrame(pending);
      resize.disconnect();
      mutations.disconnect();
      for (const [table, grid] of tables) removeGrid(table, grid);
    }
  };
}

// src/utils/card-copy-text.ts
var highlightDelimiter = { resolve: "Highlight", mark: "HighlightMark" };
var highlight = {
  defineNodes: ["Highlight", "HighlightMark"],
  parseInline: [{
    name: "Highlight",
    parse(context, next, pos) {
      if (next !== 61 || context.char(pos + 1) !== 61 || context.char(pos - 1) === 61 || context.char(pos + 2) === 61) return -1;
      return context.addDelimiter(
        highlightDelimiter,
        pos,
        pos + 2,
        /\S/.test(context.slice(pos + 2, pos + 3)),
        /\S/.test(context.slice(pos - 1, pos))
      );
    }
  }]
};
var visibleMarkdown = parser.configure([Strikethrough, TaskList, highlight]);
var inlineMarks = /* @__PURE__ */ new Set(["EmphasisMark", "StrikethroughMark", "HighlightMark", "CodeMark", "LinkMark"]);
var inlineHtml = /^<\/?(?:span|mark|strong|b|em|i|u|s|del|sub|sup|font)(?:\s|>)/i;
function copyVisibleCardText(source, selections) {
  var _a, _b, _c, _d;
  const edits = [];
  const from = (_b = (_a = selections[0]) == null ? void 0 : _a.from) != null ? _b : 0;
  const to = (_d = (_c = selections.at(-1)) == null ? void 0 : _c.to) != null ? _d : from;
  const replace = (from2, to2, text = "") => {
    edits.push({ from: from2, to: to2, text });
  };
  const tree = visibleMarkdown.parse(source);
  let listNumbers;
  tree.iterate({
    from,
    to,
    enter(node) {
      var _a2, _b2;
      const { name, from: from2, to: to2 } = node;
      if (name === "FencedCode" || name === "CodeBlock") return false;
      const raw = source.slice(from2, to2);
      if (inlineMarks.has(name) || name === "HTMLTag" && inlineHtml.test(raw)) replace(from2, to2);
      else if (name === "HTMLTag" && /^<br\s*\/?>$/i.test(raw)) replace(from2, to2, "\n");
      else if (name === "Escape") replace(from2, from2 + 1);
      else if (name === "HeaderMark" || name === "QuoteMark") {
        const spaces = (_b2 = (_a2 = /^[ \t]+/.exec(source.slice(to2))) == null ? void 0 : _a2[0].length) != null ? _b2 : 0;
        replace(from2, to2 + spaces);
      } else if (name === "ListMark") {
        const task = node.node.nextSibling;
        if ((task == null ? void 0 : task.name) === "Task") replace(from2, task.from);
        else if (/^[-*+]$/.test(raw)) replace(from2, to2, "\u2022");
        else if (/^\d/.test(raw)) {
          listNumbers != null ? listNumbers : listNumbers = cardListNumbers(source, tree);
          const label = listNumbers.get(from2);
          if (label && raw !== label) replace(from2, to2, label);
        }
      } else if (name === "TaskMarker") replace(from2, to2, raw === "[ ]" ? "\u2610" : "\u2611");
      else if (name === "Link") {
        const labelEnd = node.node.getChildren("LinkMark")[1];
        const endMark = node.node.lastChild;
        const labelStart = node.node.firstChild;
        if ((labelStart == null ? void 0 : labelStart.name) === "LinkMark" && source[labelStart.from] === "[" && labelEnd && (endMark == null ? void 0 : endMark.name) === "LinkMark" && source[endMark.from] === ")") {
          replace(labelStart.from, labelStart.to);
          replace(labelEnd.from, to2);
        }
      }
    }
  });
  edits.sort((a, b) => a.from - b.from);
  return selections.map(({ from: from2, to: to2 }) => {
    let cursor = from2;
    const chunks = [];
    for (const edit of edits) {
      if (edit.from >= to2) break;
      if (edit.to <= cursor) continue;
      chunks.push(source.slice(cursor, Math.max(cursor, edit.from)));
      if (edit.from >= from2 && edit.to <= to2) chunks.push(edit.text);
      cursor = Math.min(to2, edit.to);
    }
    chunks.push(source.slice(cursor, to2));
    return chunks.join("");
  }).join("\n");
}

// src/canvas-extensions/card-editing-canvas-extension.ts
function firstContentOffset(doc) {
  for (let number = 1; number <= doc.lines; number++) {
    const line = doc.line(number);
    if (line.text.trim()) return line.from;
  }
  return 0;
}
function cardStartDecorations(doc) {
  return import_view5.Decoration.set([import_view5.Decoration.line({ class: "ce-card-first-content-line" }).range(firstContentOffset(doc))]);
}
var cardSelectionCopy = import_view5.EditorView.domEventHandlers({
  copy(event, view) {
    const selections = view.state.selection.ranges.filter((range) => !range.empty);
    if (event.defaultPrevented || !event.clipboardData || !selections.length) return false;
    event.clipboardData.setData("text/plain", copyVisibleCardText(view.state.doc.toString(), selections));
    event.preventDefault();
    return true;
  }
});
var preserveCardStartSpacing = import_state4.StateField.define({
  create: (state) => cardStartDecorations(state.doc),
  update: (decorations, transaction) => transaction.docChanged ? cardStartDecorations(transaction.newDoc) : decorations,
  provide: (field) => import_view5.EditorView.decorations.from(field)
});
var defaultCardEditor = [cardSelectionCopy];
var stableCardEditor = [cardSelectionCopy, preserveCardStartSpacing];
var inactiveCardEditor = [];
var editorSpacing = new import_state4.Compartment();
var editorFirstLineIndent = new import_state4.Compartment();
var indentNodeByView = /* @__PURE__ */ new WeakMap();
var setFirstLineIndentConfig = import_state4.StateEffect.define();
function normalizeNoIndentLines(value, maxLines) {
  if (!Array.isArray(value) || !value.length) return [];
  const set = /* @__PURE__ */ new Set();
  for (const item of value) {
    if (Number.isInteger(item) && item >= 1 && (maxLines === void 0 || item <= maxLines)) set.add(item);
  }
  return [...set].sort((a, b) => a - b);
}
function sameNumberList(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
function sameLineSet(set, list) {
  if (set.size !== list.length) return false;
  for (const n of list) if (!set.has(n)) return false;
  return true;
}
function persistNodeNoIndentLines(node, lines) {
  if (!node || !node.canvas || node.canvas.readonly) return;
  const data = node.getData();
  if (!data || data.type !== "text") return;
  const normalized = normalizeNoIndentLines(lines);
  const current = normalizeNoIndentLines(data.noIndentLines);
  if (sameNumberList(normalized, current)) return;
  const nextData = { ...data };
  if (normalized.length) nextData.noIndentLines = normalized;
  else delete nextData.noIndentLines;
  node.setData(nextData);
  node.canvas.requestSave();
}
function remapNoIndentLines(oldSet, tr) {
  if (!oldSet.size) return oldSet;
  const ranges = [];
  tr.changes.iterChangedRanges((fromA, toA) => {
    ranges.push([fromA, toA]);
  });
  if (!ranges.length) return oldSet;
  const next = /* @__PURE__ */ new Set();
  const oldDoc = tr.startState.doc;
  const newDoc = tr.newDoc;
  for (const ln of oldSet) {
    if (ln < 1 || ln > oldDoc.lines) continue;
    const line = oldDoc.line(ln);
    let dropped = false;
    for (const [fromA, toA] of ranges) {
      if ((fromA < line.from && toA >= line.from) || toA > line.to && fromA <= line.to) {
        dropped = true;
        break;
      }
    }
    if (dropped) continue;
    const assoc = line.from === line.to ? -1 : 1;
    const mapped = tr.changes.mapPos(line.from, assoc);
    const newLineNo = newDoc.lineAt(Math.min(mapped, newDoc.length)).number;
    if (newLineNo >= 1 && newLineNo <= newDoc.lines) next.add(newLineNo);
  }
  return next;
}
function noIndentDecorations(doc, state) {
  if (!state.enabled || !state.noIndentLines.size) return import_view5.Decoration.none;
  const valid = [...state.noIndentLines].filter((n) => n >= 1 && n <= doc.lines).sort((a, b) => a - b);
  if (!valid.length) return import_view5.Decoration.none;
  return import_view5.Decoration.set(valid.map((n) => import_view5.Decoration.line({ class: "ce-line-no-indent" }).range(doc.line(n).from)));
}
var firstLineIndentField = import_state4.StateField.define({
  create: () => ({ enabled: false, noIndentLines: /* @__PURE__ */ new Set() }),
  update(value, tr) {
    let next = value;
    for (const effect of tr.effects) {
      if (effect.is(setFirstLineIndentConfig)) {
        next = { enabled: Boolean(effect.value.enabled), noIndentLines: new Set(effect.value.noIndentLines) };
      }
    }
    if (tr.docChanged && next.noIndentLines.size > 0) {
      const remapped = remapNoIndentLines(next.noIndentLines, tr);
      if (remapped !== next.noIndentLines) next = { enabled: next.enabled, noIndentLines: remapped };
    }
    return next;
  }
});
var firstLineIndentDecorations = import_view5.EditorView.decorations.compute([firstLineIndentField, "doc"], (state) => {
  return noIndentDecorations(state.doc, state.field(firstLineIndentField));
});
function isLineExcludedFromIndent(view, line) {
  var _a;
  const dom = view.domAtPos(line.from);
  const el = dom.node.nodeType === 1 ? dom.node : dom.node.parentElement;
  const lineEl = (_a = el == null ? void 0 : el.closest) == null ? void 0 : _a.call(el, ".cm-line");
  if (!lineEl) return false;
  if (lineEl.closest(".cm-table-widget")) return true;
  return lineEl.matches(".HyperMD-header, .HyperMD-list-line, .HyperMD-quote, .HyperMD-codeblock, .HyperMD-hr, .HyperMD-table-row");
}
function handleFirstLineIndentBackspace(view) {
  if (view.state.readOnly) return false;
  const field = view.state.field(firstLineIndentField, false);
  if (!field || !field.enabled) return false;
  const sel = view.state.selection;
  if (sel.ranges.length !== 1 || !sel.main.empty) return false;
  const pos = sel.main.head;
  const line = view.state.doc.lineAt(pos);
  if (pos !== line.from) return false;
  if (field.noIndentLines.has(line.number)) return false;
  if (isLineExcludedFromIndent(view, line)) return false;
  const next = new Set(field.noIndentLines);
  next.add(line.number);
  view.dispatch({ effects: setFirstLineIndentConfig.of({ enabled: true, noIndentLines: next }) });
  const node = indentNodeByView.get(view);
  if (node) persistNodeNoIndentLines(node, [...next]);
  return true;
}
var firstLineIndentExtension = [
  firstLineIndentField,
  firstLineIndentDecorations,
  import_state4.Prec.highest(import_view5.keymap.of([{ key: "Backspace", run: handleFirstLineIndentBackspace }]))
];
var inactiveFirstLineIndent = [];
var editorSelector = "iframe.embed-iframe.is-controlled";
var bodyTypographyProperties = ["--ce-card-font", "--ce-card-font-size", "--ce-card-line-height"];
var maximumCanvasZoom = Math.log2(TABLE_BORDER_ZOOM_RANGE.max / 100);
function canScrollVertically(target, boundary, delta) {
  var _a;
  const node = target;
  for (let element = (node == null ? void 0 : node.nodeType) === 1 ? node : node == null ? void 0 : node.parentElement; element && element !== boundary; element = element.parentElement) {
    const remaining = delta > 0 ? element.scrollHeight - element.clientHeight - element.scrollTop : element.scrollTop;
    if (remaining <= 1) continue;
    const overflow = (_a = element.ownerDocument.defaultView) == null ? void 0 : _a.getComputedStyle(element).overflowY;
    if (overflow === "auto" || overflow === "scroll") return true;
  }
  return false;
}
function previewBodyTypography(node, win) {
  var _a;
  const preview = node.contentEl.querySelector(".markdown-embed-content > .markdown-preview-view");
  const paragraph = (_a = preview == null ? void 0 : preview.querySelector) == null ? void 0 : _a.call(preview, ".markdown-preview-section > .el-p > p");
  const inherited = win.getComputedStyle(node.contentEl);
  const sample = preview ? win.getComputedStyle(paragraph != null ? paragraph : preview) : void 0;
  return [
    (sample == null ? void 0 : sample.fontFamily) || inherited.getPropertyValue("--font-text").trim() || "sans-serif",
    (sample == null ? void 0 : sample.fontSize) || inherited.getPropertyValue("--font-text-size").trim() || inherited.fontSize || "16px",
    (sample == null ? void 0 : sample.lineHeight) || inherited.getPropertyValue("--line-height-normal").trim() || "1.5"
  ];
}
var frameTypography = `
  .markdown-source-view.mod-inside-iframe > .cm-editor > .cm-scroller {
    font-family: var(--ce-card-font);
    line-height: var(--ce-card-line-height);
  }
  .markdown-source-view.mod-inside-iframe .cm-content:not(.cm-table-widget .cm-content) > .cm-line:not(.HyperMD-header, .HyperMD-list-line, .HyperMD-quote, .HyperMD-codeblock) {
    font-family: var(--ce-card-font) !important;
    font-size: var(--ce-card-font-size) !important;
    line-height: var(--ce-card-line-height) !important;
  }
  .markdown-source-view.mod-inside-iframe .cm-content.cm-lineWrapping {
    white-space: pre-wrap;
  }
  .markdown-source-view.mod-inside-iframe.mod-cm6 {
    .cm-content > .cm-line:not(.HyperMD-list-line, .HyperMD-quote, .HyperMD-codeblock) .cm-indent {
      display: inline;
      min-width: 0;
    }

    .cm-content > .cm-line:not(.HyperMD-list-line, .HyperMD-quote, .HyperMD-codeblock) .cm-indent::before {
      display: none;
    }

    .cm-content > .cm-table-widget:not(.is-loading) {
      --ce-table-top-padding: var(--size-4-2);
      padding-block-start: var(--ce-table-top-padding);
      padding-block-end: 1lh;
    }

    .cm-content > .cm-table-widget:not(.is-loading):has(+ .cm-line > br) {
      padding-block-end: 0;
    }

    /* Keep both controls in the side gutter so the row button adds no vertical space. */
    .cm-content > .cm-table-widget .table-row-btn {
      inset-block: auto 0;
      inset-inline-start: 100%;
      width: var(--table-drag-handle-size);
    }

    .cm-content > .cm-table-widget .table-wrapper {
      --ce-table-add-row-gutter: var(--table-drag-handle-size, 16px);
    }

    .cm-content > .cm-line.HyperMD-table-row:has(+ .cm-table-widget:not(.is-loading)),
    .cm-content > .cm-line.ce-card-first-content-line:is(:empty, :has(> br:only-child)):has(+ .cm-table-widget:not(.is-loading)),
    .cm-content > .cm-line.cm-active:is(:empty, :has(> br:only-child)):has(+ .cm-table-widget.has-focus:not(.is-loading)),
    .cm-content > .cm-line:not(.HyperMD-header, .HyperMD-hr, .HyperMD-codeblock, .HyperMD-list-line) + .cm-line:not(.cm-active, .HyperMD-table-row):has(> br:only-child):has(+ .cm-table-widget:not(.is-loading)) {
      height: 0 !important;
      min-height: 0 !important;
      padding-block: 0 !important;
      margin-block: 0 !important;
      line-height: 0 !important;
      overflow: hidden !important;
    }

    .cm-content > .cm-table-widget:nth-child(1 of :is(.cm-line, .cm-embed-block)):not(.is-loading),
    .cm-content > .cm-line.HyperMD-table-row.ce-card-first-content-line + .cm-table-widget:not(.is-loading),
    .cm-content > .cm-line.ce-card-first-content-line:is(:empty, :has(> br:only-child)) + .cm-table-widget:not(.is-loading) {
      padding-block-start: 0;

      .table-col-drag-handle {
        inset-block: 0 auto;
      }
    }

    .cm-content > .cm-table-widget .table-col-drag-handle {
      height: min(var(--ce-table-top-padding, var(--table-drag-handle-size)), calc(var(--table-drag-handle-size) - var(--table-selection-border-width)));
    }
  }
  .markdown-source-view.mod-inside-iframe .cm-line.HyperMD-header.ce-card-first-content-line {
    padding-block-start: 0 !important;
  }
`;
var tableAddColumnControl = `
  /* The hover gutter reveals the action. The native button owns the click. */
  .markdown-source-view.mod-inside-iframe .cm-table-widget .table-wrapper:has(> .table-col-btn)::after {
    content: '';
    position: absolute;
    inset-block: 0 var(--ce-table-add-row-gutter, 0px);
    inset-inline-start: 100%;
    width: 22px;
    z-index: 1;
  }

  .markdown-source-view.mod-inside-iframe .cm-table-widget .table-wrapper > .table-col-btn {
    inset-block: calc((100% - var(--ce-table-add-row-gutter, 0px)) / 2) auto;
    width: 22px;
    height: min(22px, calc(100% - var(--ce-table-add-row-gutter, 0px)));
    min-height: 0;
    transform: translateY(-50%);
    border-radius: 50%;
    background: #fff;
    color: #000;
    box-shadow: 0 0 0 1px var(--background-modifier-border);
    opacity: 0;
    pointer-events: none;
    z-index: 2;

    svg {
      width: 15px;
      height: 15px;
    }
  }

  .markdown-source-view.mod-inside-iframe .cm-table-widget .table-wrapper:hover:not(:has(> table:hover)) > .table-col-btn,
  .markdown-source-view.mod-inside-iframe .cm-table-widget .table-wrapper > .table-col-btn:focus-visible {
    display: flex;
    background: #fff;
    color: #000;
    opacity: 1;
    pointer-events: auto;
  }
`;
var tableCellTypography = `
  .markdown-source-view.mod-inside-iframe.mod-cm6 {

    .cm-table-widget .table-cell-wrapper :is(.cm-s-obsidian.mod-cm6, .cm-editor, .cm-scroller, .cm-content, .cm-line) {
      font-family: inherit !important;
      font-size: inherit !important;
      font-weight: inherit;
      line-height: inherit !important;
      letter-spacing: inherit;
      white-space: inherit !important;
    }
  }
`;
var compactFrameTypography = `
  html > body > .markdown-source-view.mod-inside-iframe {
    --line-height-normal: 1.35;
    --ce-card-gap: 0.35lh;
    --ce-card-blank-mult: 1.35;
    line-height: var(--line-height-normal);
  }
  html > body > .markdown-source-view.mod-inside-iframe .cm-content {
    line-height: var(--line-height-normal);
  }
  html > body > .markdown-source-view.mod-inside-iframe .cm-content:not(.cm-table-widget .cm-content) > .cm-line:not(.HyperMD-codeblock, .HyperMD-list-line):not(:last-child) {
    padding-bottom: 0.35lh;
  }
`;
var tightFrameTypography = `
  html > body > .markdown-source-view.mod-inside-iframe {
    --line-height-normal: 1.28;
    --ce-card-gap: 0.25lh;
    --ce-card-blank-mult: 1.25;
    line-height: var(--line-height-normal);
  }
  html > body > .markdown-source-view.mod-inside-iframe .cm-content {
    line-height: var(--line-height-normal);
  }
  html > body > .markdown-source-view.mod-inside-iframe .cm-content:not(.cm-table-widget .cm-content) > .cm-line:not(.HyperMD-codeblock, .HyperMD-list-line):not(:last-child) {
    padding-bottom: 0.25lh;
  }
`;
var firstLineIndentFrameTypography = `
  html > body > .markdown-source-view.mod-inside-iframe .cm-content:not(.cm-table-widget .cm-content) > .cm-line:not(.HyperMD-header, .HyperMD-list-line, .HyperMD-quote, .HyperMD-codeblock, .HyperMD-hr, .HyperMD-table-row) {
    text-indent: 2em;
  }
  html > body > .markdown-source-view.mod-inside-iframe .cm-content:not(.cm-table-widget .cm-content) > .cm-line.ce-line-no-indent,
  html > body > .markdown-source-view.mod-inside-iframe .cm-content:not(.cm-table-widget .cm-content) > .cm-line.ce-card-first-content-line:is(:empty, :has(> br:only-child)):has(+ .cm-table-widget:not(.is-loading)),
  html > body > .markdown-source-view.mod-inside-iframe .cm-content:not(.cm-table-widget .cm-content) > .cm-line.cm-active:is(:empty, :has(> br:only-child)):has(+ .cm-table-widget.has-focus:not(.is-loading)) {
    text-indent: 0 !important;
  }
`;
var oneNoteFrameTypography = `
  .markdown-source-view.mod-inside-iframe {

    --font-text-size: 11pt;
    color: var(--text-normal);
    font-family: var(--font-text);

    .cm-content {
      color: var(--text-normal);
      font-family: var(--font-text);
      font-size: var(--font-text-size);
    }
  }
  .theme-light .markdown-source-view.mod-inside-iframe {
    --text-normal: #000000;
    --table-header-color: #000000;
  }
`;
var CardEditingCanvasExtension = class extends CanvasExtension {
  isEnabled() {
    return true;
  }
  init() {
    const sessions = /* @__PURE__ */ new Map();
    const sizingSessions = /* @__PURE__ */ new WeakMap();
    const pendingGrowth = /* @__PURE__ */ new Map();
    const rememberSizing = (node) => {
      if (node.getData().type === "text" && !sizingSessions.has(node))
        sizingSessions.set(node, { scrolling: cardHasVerticalOverflow(node) });
    };
    const isLiveTextEditor = (node, editor) => {
      var _a, _b, _c;
      return node.isEditing && !node.canvas.readonly && !editor.state.readOnly && node.nodeEl.isConnected && ((_c = (_b = (_a = node.child) == null ? void 0 : _a.editMode) == null ? void 0 : _b.cm) == null ? void 0 : _c.dom) === editor.dom && !pastedTextCardsBeingFitted.has(node);
    };
    const trailingBlanks = (document2) => {
      let line = document2.lines;
      while (line > 1 && !document2.line(line).text.trim()) line--;
      return document2.lines - line;
    };
    let activeCardMenu;
    const closeCardMenu = () => {
      const previous = activeCardMenu;
      activeCardMenu = void 0;
      previous == null ? void 0 : previous.menu.hide();
    };
    const rememberCardMenu = (menu3, canvas, node, editing = false) => {
      if ((activeCardMenu == null ? void 0 : activeCardMenu.menu) === menu3) return;
      closeCardMenu();
      activeCardMenu = { menu: menu3, canvas, node, editing };
      menu3.register(() => {
        if ((activeCardMenu == null ? void 0 : activeCardMenu.menu) === menu3) activeCardMenu = void 0;
      });
    };
    const tableBorders = /* @__PURE__ */ new Map();
    const fixedZoomCanvases = /* @__PURE__ */ new Set();
    const zoomFrames = /* @__PURE__ */ new Map();
    const previews = /* @__PURE__ */ new Map();
    const releasePreview = (node, rerender) => {
      const preview = previews.get(node);
      previews.delete(node);
      preview == null ? void 0 : preview.dispose(rerender);
    };
    const releaseTableBorders = (node) => {
      var _a;
      (_a = tableBorders.get(node)) == null ? void 0 : _a.dispose();
      tableBorders.delete(node);
    };
    const syncTableBorders = (node) => {
      var _a;
      if (!fixedZoomCanvases.has(node.canvas) || !((_a = node.contentEl) == null ? void 0 : _a.isConnected)) {
        releaseTableBorders(node);
        return;
      }
      const data = node.getData();
      const stable = data.type === "text" && this.plugin.settings.getSetting("stableCardSpacingEnabled");
      if (stable && node.contentEl && "text" in data && typeof data.text === "string" && data.text.includes("|")) {
        let borders = tableBorders.get(node);
        if (!borders) {
          borders = observePreviewTableBorders(node);
          tableBorders.set(node, borders);
        }
        borders.schedule();
      } else {
        releaseTableBorders(node);
      }
    };
    const clearTableZoom = (canvas) => {
      var _a;
      const frame = zoomFrames.get(canvas);
      if (frame !== void 0) (_a = canvas.canvasEl.ownerDocument.defaultView) == null ? void 0 : _a.cancelAnimationFrame(frame);
      zoomFrames.delete(canvas);
      if (!fixedZoomCanvases.delete(canvas)) return;
      for (const node of tableBorders.keys()) {
        if (node.canvas === canvas) releaseTableBorders(node);
      }
    };
    const syncTableZoom = (canvas, afterFrame = false) => {
      var _a;
      if (isCanvasZoomFrozen(this.plugin, canvas)) return;
      const win = (_a = canvas.canvasEl) == null ? void 0 : _a.ownerDocument.defaultView;
      const targetZoom = Math.min(canvas.tZoom, maximumCanvasZoom);
      const percent = this.plugin.settings.getSetting("previewTableBorderZoomPercent");
      const reachesSetting = percent === TABLE_BORDER_ZOOM_RANGE.max ? targetZoom === maximumCanvasZoom : Math.round(100 * Math.pow(2, targetZoom)) === percent;
      if (!win || canvas.screenshotting || !reachesSetting || !this.plugin.settings.getSetting("stableCardSpacingEnabled")) {
        clearTableZoom(canvas);
        return;
      }
      const settled = canvas.zoom === targetZoom;
      if (fixedZoomCanvases.has(canvas)) {
        if (settled) return;
        clearTableZoom(canvas);
      }
      if (afterFrame && settled) {
        fixedZoomCanvases.add(canvas);
        for (const node of canvas.nodes.values()) syncTableBorders(node);
        return;
      }
      if (zoomFrames.has(canvas)) return;
      zoomFrames.set(canvas, win.requestAnimationFrame(() => {
        zoomFrames.delete(canvas);
        if (canvas.canvasEl.isConnected) syncTableZoom(canvas, true);
      }));
    };
    const sync = (node) => {
      var _a, _b;
      this.syncNode(node, sessions);
      syncTableBorders(node);
      const data = node.getData();
      const isDiagram = data.type === "text" && data.diagramLayout === true;
      if (isDiagram && !node.canvas.readonly && typeof data.text === "string" && /^[ \t]+<span\b[^>]*data-min-director="1"[^>]*>/m.test(data.text)) {
        const fixedText = data.text.replace(/^([ \t]+)(<span\b[^>]*data-min-director="1"[^>]*>)/gm, "$2$1");
        if (fixedText !== data.text) node.setData({ ...data, text: fixedText });
      }
      if (node.nodeEl) {
        node.nodeEl.classList.toggle("ce-card-diagram-layout", isDiagram);
        node.nodeEl.classList.toggle("ce-card-first-line-indent", data.type === "text" && !isDiagram && data.firstLineIndent === true);
      }
      const renderer = data.type === "text" ? getCardPreviewRenderer(node) : void 0;
      if (renderer && "text" in data && typeof data.text === "string") {
        const leading = (_a = /^(?:[^\S\r\n]*\r?\n)+/.exec(data.text)) == null ? void 0 : _a[0];
        const count = (_b = leading == null ? void 0 : leading.split("\n").length) != null ? _b : 1;
        node.contentEl.style.setProperty("--ce-card-leading-blank-lines", String(count - 1));
        node.contentEl.classList.toggle("ce-card-has-leading-blanks", count > 1);
      }
      const stable = this.plugin.settings.getSetting("stableCardSpacingEnabled");
      const noIndentList = data.type === "text" && !isDiagram && data.firstLineIndent === true ? normalizeNoIndentLines(data.noIndentLines) : [];
      const noIndentKey = noIndentList.join(",");
      const previous = previews.get(node);
      if ((previous == null ? void 0 : previous.renderer) === renderer && (previous == null ? void 0 : previous.stable) === stable && (previous == null ? void 0 : previous.noIndentKey) === noIndentKey) return;
      releasePreview(node, !renderer || (previous == null ? void 0 : previous.renderer) === renderer);
      if (renderer) {
        const dispose = patchCardPreview(renderer, node.contentEl.ownerDocument, stable, new Set(noIndentList));
        previews.set(node, { renderer, stable, noIndentKey, dispose });
      }
    };
    const refresh = () => {
      var _a, _b;
      for (const node of tableBorders.keys()) {
        if (!((_a = node.nodeEl) == null ? void 0 : _a.isConnected)) releaseTableBorders(node);
      }
      for (const node of previews.keys()) {
        if (!((_b = node.nodeEl) == null ? void 0 : _b.isConnected)) releasePreview(node, false);
      }
      for (const node of sessions.keys()) {
        if (!node.nodeEl.isConnected) this.stopEditing(node, sessions);
      }
      for (const canvas of this.plugin.getCanvases()) {
        syncTableZoom(canvas);
        for (const node of canvas.nodes.values()) sync(node);
      }
    };
    const workspace = this.plugin.app.workspace;
    const toggleDiagramLayout = (nodes) => {
      const textNodes = nodes.filter((n) => n && n.getData().type === "text");
      if (!textNodes.length) return;
      const canvas = textNodes[0].canvas;
      if (!canvas || canvas.readonly) return;
      const enable = !textNodes.every((n) => n.getData().diagramLayout === true);
      for (const n of textNodes) {
        const d = n.getData();
        const nextData = { ...d };
        if (enable) {
          nextData.diagramLayout = true;
          if (typeof nextData.text === "string") {
            let cleaned = nextData.text.replace(/^([ \t]+)(<span\b[^>]*data-min-director="1"[^>]*>)/gm, "$2$1");
            cleaned = cleaned.replace(/<span\b([^>]*data-min-director="1"[^>]*)style="([^"]*)"([^>]*)>/gi, (full, pre, styleStr, post) => {
              const kept = styleStr.split(";").map((s) => s.trim()).filter((s) => s && !/^font-family\s*:/i.test(s));
              if (!kept.length) return "<span" + pre + 'data-ce-strip-empty="1"' + post + ">";
              return "<span" + pre + 'style="' + kept.join(";") + '"' + post + ">";
            }).replace(/<span\b[^>]*data-ce-strip-empty="1"[^>]*>([\s\S]*?)<\/span>/gi, "$1");
            nextData.text = cleaned;
          }
        } else delete nextData.diagramLayout;
        n.setData(nextData);
        if (n.nodeEl) n.nodeEl.classList.toggle("ce-card-diagram-layout", enable);
        sync(n);
        const editor = cardEditor(n);
        if (editor) {
          calibratedEditorDocs.delete(editor);
          fitCardEditorHeight(n, editor, Infinity, false);
        } else {
          void fitTextCardHeight(n, { save: false, preserveScrolling: false });
        }
      }
      canvas.requestSave();
    };
    const toggleFirstLineIndent = (nodes) => {
      const textNodes = nodes.filter((n) => {
        if (!n) return false;
        const d = n.getData();
        return d.type === "text" && d.diagramLayout !== true;
      });
      if (!textNodes.length) return;
      const canvas = textNodes[0].canvas;
      if (!canvas || canvas.readonly) return;
      const enable = !textNodes.every((n) => n.getData().firstLineIndent === true);
      for (const n of textNodes) {
        const d = n.getData();
        const nextData = { ...d, firstLineIndent: enable };
        delete nextData.noIndentLines;
        n.setData(nextData);
        if (n.nodeEl) n.nodeEl.classList.toggle("ce-card-first-line-indent", enable);
        sync(n);
        const editor = cardEditor(n);
        if (editor) {
          calibratedEditorDocs.delete(editor);
          fitCardEditorHeight(n, editor, Infinity, false);
        } else {
          void fitTextCardHeight(n, { save: false, preserveScrolling: false });
        }
      }
      canvas.requestSave();
    };
    this.plugin.registerEvent(workspace.on("canvas:node-menu", (menu3, node) => {
      if (!node || node.canvas.readonly || node.getData().type !== "text") return;
      const enabled = node.getData().diagramLayout === true;
      menu3.addItem((item) => item.setTitle(enabled ? "\u53D6\u6D88\u7ED3\u6784\u56FE\u6392\u7248" : "\u5207\u6362\u4E3A\u7ED3\u6784\u56FE\u6392\u7248").setIcon("square-code").onClick(() => toggleDiagramLayout([node])));
      if (!enabled) {
        const indentEnabled = node.getData().firstLineIndent === true;
        menu3.addItem((item) => item.setTitle(indentEnabled ? "\u53D6\u6D88\u9996\u884C\u7F29\u8FDB\uFF082\u5B57\u7B26\uFF09" : "\u542F\u7528\u9996\u884C\u7F29\u8FDB\uFF082\u5B57\u7B26\uFF09").setIcon("indent").onClick(() => toggleFirstLineIndent([node])));
      }
    }));
    this.plugin.registerEvent(workspace.on("canvas:selection-menu", (menu3, canvas) => {
      if (!canvas || canvas.readonly) return;
      const textNodes = [...canvas.selection].filter((n) => canvas.nodes.get(n.id) === n && n.getData().type === "text");
      if (textNodes.length < 2) return;
      const allEnabled = textNodes.every((n) => n.getData().diagramLayout === true);
      menu3.addItem((item) => item.setTitle(allEnabled ? "\u53D6\u6D88\u7ED3\u6784\u56FE\u6392\u7248" : "\u5207\u6362\u4E3A\u7ED3\u6784\u56FE\u6392\u7248").setIcon("square-code").onClick(() => toggleDiagramLayout(textNodes)));
      const normalNodes = textNodes.filter((n) => n.getData().diagramLayout !== true);
      if (normalNodes.length > 0) {
        const allIndented = normalNodes.every((n) => n.getData().firstLineIndent === true);
        menu3.addItem((item) => item.setTitle(allIndented ? "\u53D6\u6D88\u9996\u884C\u7F29\u8FDB\uFF082\u5B57\u7B26\uFF09" : "\u542F\u7528\u9996\u884C\u7F29\u8FDB\uFF082\u5B57\u7B26\uFF09").setIcon("indent").onClick(() => toggleFirstLineIndent(normalNodes)));
      }
    }));
    this.plugin.registerEvent(workspace.on("editor-menu", (menu3, _editor, info) => {
      var _a;
      const node = info == null ? void 0 : info.node;
      if (node && ((_a = node.canvas) == null ? void 0 : _a.nodes.get(node.id)) === node) rememberCardMenu(menu3, node.canvas, node, true);
      else closeCardMenu();
    }));
    this.plugin.registerEvent(workspace.on("canvas:node-menu", (menu3, node) => rememberCardMenu(menu3, node.canvas, node)));
    this.plugin.registerEvent(workspace.on("canvas:selection-menu", (menu3, canvas) => rememberCardMenu(menu3, canvas)));
    this.plugin.registerEvent(workspace.on(
      "canvas-enhance:node-start-editing:before",
      (_canvas, node) => rememberSizing(node)
    ));
    this.plugin.registerEvent(workspace.on(
      "canvas-enhance:node-text-content-changed",
      (_canvas, node, update) => {
        var _a;
        const editor = update.view;
        if (node.getData().type !== "text" || !isLiveTextEditor(node, editor)) return;
        const indentState = update.state.field(firstLineIndentField, false);
        if (indentState && indentState.enabled) {
          persistNodeNoIndentLines(node, [...indentState.noIndentLines]);
        }
        let session = sizingSessions.get(node);
        if (!session) {
          session = { scrolling: cardHasVerticalOverflow(node), original: update.startState.doc };
          sizingSessions.set(node, session);
        }
        (_a = session.original) != null ? _a : session.original = update.startState.doc;
        session.current = update.state.doc;
        let direction2;
        if (this.plugin.settings.getSetting("shrinkCardOnTrailingBlankDeletion") && trailingBlanks(update.state.doc) < trailingBlanks(update.startState.doc)) {
          let deleted = false;
          update.changes.iterChanges((from, to, _start, _end, inserted) => {
            deleted || (deleted = to - from > inserted.length && to >= update.startState.doc.length - update.startState.doc.line(update.startState.doc.lines).length - 1);
          });
          if (deleted) direction2 = "shrink";
        }
        if (!direction2 && this.plugin.settings.getSetting("growCardWhileEditingEnabled")) {
          update.changes.iterChanges((_from, _to, _start, _end, text) => {
            if (text.length) direction2 = "grow";
          });
        }
        if (!direction2) return;
        const pending = pendingGrowth.get(node);
        if (pending) {
          pending.direction = direction2;
          return;
        }
        const win = node.nodeEl.ownerDocument.defaultView;
        if (!win) return;
        const { scrolling } = session;
        const next = { direction: direction2, cancel: () => win.cancelAnimationFrame(frame) };
        const frame = win.requestAnimationFrame(() => {
          pendingGrowth.delete(node);
          if (!isLiveTextEditor(node, editor)) return;
          if (scrolling && this.plugin.settings.getSetting("protectScrollableCardHeight")) {
            enforceCardMinimumHeight(node);
            return;
          }
          fitCardEditorHeight(node, editor, Infinity, true, next.direction);
        });
        pendingGrowth.set(node, next);
      }
    ));
    this.plugin.registerEvent(workspace.on("canvas-enhance:node-rendered", (_canvas, node) => sync(node)));
    this.plugin.registerEvent(workspace.on("canvas-enhance:node-changed", (_canvas, node) => {
      var _a;
      syncTableBorders(node);
      if (node && node.nodeEl) {
        const d = node.getData();
        const isDiagram = ((_a = d == null ? void 0 : d.type) === "text") && d.diagramLayout === true;
        node.nodeEl.classList.toggle("ce-card-diagram-layout", isDiagram);
        node.nodeEl.classList.toggle("ce-card-first-line-indent", ((_a = d == null ? void 0 : d.type) === "text") && !isDiagram && d.firstLineIndent === true);
      }
    }));
    this.plugin.registerEvent(workspace.on("canvas-enhance:node-editing-state-changed", (_canvas, node, editing) => {
      var _a;
      if (editing) {
        rememberSizing(node);
        const scheduleCalibrate = () => {
          var _a2, _b2;
          if (!calibrateCardEditorHeightMap(node)) {
            const win = (_b2 = (_a2 = node.nodeEl) == null ? void 0 : _a2.ownerDocument) == null ? void 0 : _b2.defaultView;
            win == null ? void 0 : win.requestAnimationFrame(() => calibrateCardEditorHeightMap(node));
          }
        };
        scheduleCalibrate();
      }
      else {
        if ((activeCardMenu == null ? void 0 : activeCardMenu.editing) && activeCardMenu.node === node) closeCardMenu();
        const session = sizingSessions.get(node);
        sizingSessions.delete(node);
        (_a = pendingGrowth.get(node)) == null ? void 0 : _a.cancel();
        pendingGrowth.delete(node);
        if ((session == null ? void 0 : session.scrolling) && this.plugin.settings.getSetting("protectScrollableCardHeight") && !node.canvas.readonly)
          enforceCardMinimumHeight(node);
        else if ((session == null ? void 0 : session.original) && session.current && !session.original.eq(session.current) && this.plugin.settings.getSetting("fitCardHeightOnEditExit") && !pastedTextCardsBeingFitted.has(node)) {
          const win = node.nodeEl.ownerDocument.defaultView;
          win == null ? void 0 : win.requestAnimationFrame(() => {
            if (node.isEditing || pastedTextCardsBeingFitted.has(node)) return;
            void fitTextCardHeight(node, { preserveScrolling: false }).catch((error) => console.warn("Could not fit card height after editing", error));
          });
        }
      }
      sync(node);
    }));
    this.plugin.registerEvent(workspace.on("canvas-enhance:card-editor-mounted", (_canvas, node) => {
      var _a, _b;
      sync(node);
      if (!calibrateCardEditorHeightMap(node)) {
        const win = (_b = (_a = node.nodeEl) == null ? void 0 : _a.ownerDocument) == null ? void 0 : _b.defaultView;
        win == null ? void 0 : win.requestAnimationFrame(() => calibrateCardEditorHeightMap(node));
      }
    }));
    this.plugin.registerEvent(workspace.on("canvas-enhance:node-removed", (_canvas, node) => {
      var _a;
      if ((activeCardMenu == null ? void 0 : activeCardMenu.node) === node) closeCardMenu();
      (_a = pendingGrowth.get(node)) == null ? void 0 : _a.cancel();
      pendingGrowth.delete(node);
      sizingSessions.delete(node);
      this.stopEditing(node, sessions);
      releaseTableBorders(node);
      releasePreview(node, false);
    }));
    this.plugin.registerEvent(workspace.on("canvas-enhance:canvas-changed", refresh));
    this.plugin.registerEvent(workspace.on("canvas-enhance:viewport-changed:after", syncTableZoom));
    this.plugin.registerEvent(workspace.on("canvas-enhance:zoom-settled", (canvas) => syncTableZoom(canvas)));
    this.plugin.registerEvent(workspace.on("canvas-enhance:canvas-view-unloaded:before", (view) => {
      if ((activeCardMenu == null ? void 0 : activeCardMenu.canvas) === view.canvas) closeCardMenu();
      clearTableZoom(view.canvas);
      for (const node of sessions.keys()) {
        if (node.canvas === view.canvas) this.stopEditing(node, sessions);
      }
    }));
    this.plugin.registerEvent(workspace.on("canvas-enhance:settings-changed", refresh));
    this.plugin.registerEvent(workspace.on("css-change", () => tableBorders.forEach((borders) => borders.schedule())));
    this.plugin.register(() => {
      var _a;
      closeCardMenu();
      for (const pending of pendingGrowth.values()) pending.cancel();
      pendingGrowth.clear();
      for (const canvas of zoomFrames.keys()) clearTableZoom(canvas);
      for (const canvas of fixedZoomCanvases) clearTableZoom(canvas);
      for (const node of tableBorders.keys()) releaseTableBorders(node);
      for (const node of previews.keys()) releasePreview(node, true);
      for (const node of sessions.keys()) this.stopEditing(node, sessions);
      for (const canvas of this.plugin.getCanvases()) {
        var _b;
        (_b = canvas.wrapperEl) == null ? void 0 : _b.classList.remove("ce-compact-active", "ce-tight-active", "ce-onenote-active");
        for (const node of canvas.nodes.values()) (_a = node.nodeEl) == null ? void 0 : _a.classList.remove("ce-card-stable-spacing", "ce-card-text", "ce-card-onenote", "ce-card-compact", "ce-card-tight", "ce-card-first-line-indent");
      }
    });
    this.plugin.app.workspace.onLayoutReady(refresh);
  }
  syncNode(node, sessions) {
    if (!node.nodeEl) return;
    const data = node.getData();
    const textCard = data.type === "text";
    const markdownCard = data.type === "file" && "file" in data && typeof data.file === "string" && data.file.toLowerCase().endsWith(".md");
    if (!textCard && !markdownCard) return;
    if (textCard) {
      const oneNoteOn = this.plugin.settings.getSetting("oneNoteCardTypographyEnabled");
      const preset = this.plugin.settings.getSetting("cardTypographyPreset");
      const compactOn = preset === "compact";
      const tightOn = preset === "tight";
      node.nodeEl.classList.add("ce-card-text");
      node.nodeEl.classList.toggle("ce-card-stable-spacing", this.plugin.settings.getSetting("stableCardSpacingEnabled"));
      node.nodeEl.classList.toggle("ce-card-onenote", oneNoteOn);
      node.nodeEl.classList.toggle("ce-card-compact", compactOn);
      node.nodeEl.classList.toggle("ce-card-tight", tightOn);
      if (node.canvas && node.canvas.wrapperEl) {
        node.canvas.wrapperEl.classList.toggle("ce-onenote-active", oneNoteOn);
        node.canvas.wrapperEl.classList.toggle("ce-compact-active", compactOn);
        node.canvas.wrapperEl.classList.toggle("ce-tight-active", tightOn);
      }
    }
    if (!node.isEditing && !persistentCardEditors.has(node)) {
      this.stopEditing(node, sessions);
      return;
    }
    let session = sessions.get(node);
    if (!session) {
      const win = node.nodeEl.ownerDocument.defaultView;
      if (!win || !node.contentEl) return;
      session = this.watchEditor(node, win, textCard);
      sessions.set(node, session);
    }
    session.sync();
  }
  stopEditing(node, sessions) {
    const session = sessions.get(node);
    if (!session) return;
    sessions.delete(node);
    session.dispose();
    if (node.getData().type === "text") {
      this.syncEditorSpacing(node);
      this.syncEditorFirstLineIndent(node);
    }
  }
  syncEditorFirstLineIndent(node, enabled, noIndentLines) {
    var _a, _b, _c;
    const view = (_c = persistentCardEditors.get(node)) != null ? _c : (_b = (_a = node.child) == null ? void 0 : _a.editMode) == null ? void 0 : _b.cm;
    if (!(view == null ? void 0 : view.state)) return;
    const current = editorFirstLineIndent.get(view.state);
    if (enabled === void 0) {
      indentNodeByView.delete(view);
      if (current === void 0 || current === inactiveFirstLineIndent) return;
      view.dispatch({ effects: editorFirstLineIndent.reconfigure(inactiveFirstLineIndent) });
      return;
    }
    indentNodeByView.set(view, node);
    const list = enabled ? normalizeNoIndentLines(noIndentLines, view.state.doc.lines) : [];
    const ext = enabled ? firstLineIndentExtension : inactiveFirstLineIndent;
    if (current === void 0) view.dispatch({ effects: import_state4.StateEffect.appendConfig.of(editorFirstLineIndent.of(ext)) });
    else if (current !== ext) view.dispatch({ effects: editorFirstLineIndent.reconfigure(ext) });
    const field = view.state.field(firstLineIndentField, false);
    if (enabled && (!field || field.enabled !== enabled || !sameLineSet(field.noIndentLines, list))) {
      view.dispatch({ effects: setFirstLineIndentConfig.of({ enabled, noIndentLines: new Set(list) }) });
    }
  }
  syncEditorSpacing(node, stable) {
    var _a, _b, _c;
    const view = (_c = persistentCardEditors.get(node)) != null ? _c : (_b = (_a = node.child) == null ? void 0 : _a.editMode) == null ? void 0 : _b.cm;
    if (!(view == null ? void 0 : view.state)) return;
    const current = editorSpacing.get(view.state);
    if (stable === void 0 && current === void 0) return;
    const extension = stable === void 0 ? inactiveCardEditor : stable ? stableCardEditor : defaultCardEditor;
    if (extension === current) return;
    const effects = current === void 0 ? import_state4.StateEffect.appendConfig.of(editorSpacing.of(extension)) : editorSpacing.reconfigure(extension);
    view.dispatch({ effects });
  }
  watchEditor(node, win, textCard) {
    let frame = null;
    let frameDoc = null;
    let stylesheet;
    let appliedTypography;
    let body = [];
    let scheduled = 0;
    let deadline = 0;
    let handoffComplete = false;
    const handleEditorWheel = (event) => {
      if (!node.isEditing || !event.deltaY || event.defaultPrevented) return;
      const canvas = node.canvas;
      if (canvas.isDragging) return;
      const mode = event.deltaMode;
      const delta = event.deltaY * (mode === 1 ? 40 : mode === 2 ? 800 : 1);
      const editorDocument = event.currentTarget === frameDoc ? frameDoc : null;
      const fromFrame = editorDocument ? frame : null;
      if (event.ctrlKey || event.metaKey) {
        if (!this.plugin.settings.getSetting("zoomWhileEditingEnabled") || typeof canvas.zoomBy !== "function" || typeof canvas.domPosFromClient !== "function") return;
        let x = event.clientX;
        let y = event.clientY;
        if (fromFrame) {
          if (!fromFrame.offsetWidth || !fromFrame.offsetHeight) return;
          const rect = fromFrame.getBoundingClientRect();
          x = rect.left + (fromFrame.clientLeft + x) * rect.width / fromFrame.offsetWidth;
          y = rect.top + (fromFrame.clientTop + y) * rect.height / fromFrame.offsetHeight;
        }
        event.preventDefault();
        event.stopPropagation();
        canvas.zoomBy(-delta / 300, canvas.domPosFromClient({ x, y }));
        return;
      }
      if (event.shiftKey || event.altKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      const boundary = editorDocument != null ? editorDocument : node.contentEl;
      if (canScrollVertically(event.target, boundary, delta)) {
        event.stopPropagation();
        return;
      }
      const scale = 2 ** canvas.zoom;
      if (typeof canvas.panBy !== "function" || !(scale > 0) || !Number.isFinite(scale)) return;
      event.preventDefault();
      event.stopPropagation();
      canvas.panBy(0, delta / scale);
    };
    const clearFrame = () => {
      frame == null ? void 0 : frame.removeEventListener("load", sync);
      frame == null ? void 0 : frame.classList.remove("ce-card-editor-ready");
      frameDoc == null ? void 0 : frameDoc.removeEventListener("wheel", handleEditorWheel, true);
      frameDoc = null;
      stylesheet == null ? void 0 : stylesheet.remove();
      stylesheet = void 0;
      if (scheduled) win.cancelAnimationFrame(scheduled);
      scheduled = 0;
      deadline = 0;
      handoffComplete = false;
    };
    const sync = () => {
      const stable = this.plugin.settings.getSetting("stableCardSpacingEnabled");
      const smooth = this.plugin.settings.getSetting("smoothCardEditingEnabled");
      const oneNote = this.plugin.settings.getSetting("oneNoteCardTypographyEnabled");
      const preset = this.plugin.settings.getSetting("cardTypographyPreset");
      const nodeData = node.getData();
      const firstLineIndent = textCard && nodeData.diagramLayout !== true && nodeData.firstLineIndent === true;
      const font = cardFontStack(this.plugin.settings.getSetting("defaultCardLatinFont"), this.plugin.settings.getSetting("defaultCardChineseFont"));
      const typography = String(stable) + ":" + String(oneNote) + ":" + String(preset) + ":" + String(firstLineIndent) + ":" + font;
      const typographyChanged = textCard && typography !== appliedTypography;
      if (typographyChanged) {
        body = stable ? previewBodyTypography(node, win) : [];
        if (stable) {
          body[0] = font;
          if (preset === "tight") body[2] = "1.28";
          else if (preset === "compact") body[2] = "1.35";
        }
        bodyTypographyProperties.forEach((property, i) => {
          var _a, _b;
          if (body[i]) (_a = node.contentEl.style) == null ? void 0 : _a.setProperty(property, body[i]);
          else (_b = node.contentEl.style) == null ? void 0 : _b.removeProperty(property);
        });
        appliedTypography = typography;
      }
      if (textCard) {
        this.syncEditorSpacing(node, stable);
        this.syncEditorFirstLineIndent(node, firstLineIndent, nodeData.noIndentLines);
        node.nodeEl.classList.toggle("ce-card-smooth-editing", smooth);
      }
      const current = node.contentEl.querySelector(editorSelector);
      if (current !== frame) {
        clearFrame();
        frame = current;
        frame == null ? void 0 : frame.addEventListener("load", sync);
      }
      if (!frame) return;
      const doc = frame.contentDocument;
      if (doc !== frameDoc) {
        frameDoc == null ? void 0 : frameDoc.removeEventListener("wheel", handleEditorWheel, true);
        frameDoc = doc;
        frameDoc == null ? void 0 : frameDoc.addEventListener("wheel", handleEditorWheel, { capture: true, passive: false });
        stylesheet == null ? void 0 : stylesheet.remove();
        stylesheet = void 0;
      }
      if (!textCard) return;
      if ((doc == null ? void 0 : doc.head) && (!stylesheet || typographyChanged)) {
        if (!stylesheet) {
          stylesheet = doc.createElement("style");
          doc.head.appendChild(stylesheet);
        }
        const values = bodyTypographyProperties.map((property, i) => property + ": " + body[i] + ";").join("\n");
        const spacing = stable ? ":root {" + values + "}" + frameTypography : "";
        const defaultFont = `.markdown-source-view.mod-inside-iframe { --font-text: ${font}; --font-editor: var(--font-text); }
          .markdown-source-view.mod-inside-iframe .cm-content { font-family: var(--font-text); }`;
        const framePresetCss = preset === "tight" ? tightFrameTypography : preset === "compact" ? compactFrameTypography : "";
        stylesheet.textContent = defaultFont + spacing + framePresetCss + (firstLineIndent ? firstLineIndentFrameTypography : "") + (oneNote ? oneNoteFrameTypography : "") + tableCellTypography + tableAddColumnControl;
      }
      if (!smooth || handoffComplete) return;
      if (!deadline) deadline = win.performance.now() + 750;
      if ((doc == null ? void 0 : doc.querySelector(".markdown-source-view .cm-content")) || win.performance.now() >= deadline) {
        handoffComplete = true;
        frame.classList.add("ce-card-editor-ready");
      } else if (!scheduled) {
        scheduled = win.requestAnimationFrame(() => {
          scheduled = 0;
          sync();
        });
      }
    };
    const observer = new win.MutationObserver(sync);
    observer.observe(node.contentEl, { childList: true, subtree: true });
    node.contentEl.addEventListener("wheel", handleEditorWheel, { capture: true, passive: false });
    return {
      sync,
      dispose() {
        observer.disconnect();
        node.contentEl.removeEventListener("wheel", handleEditorWheel, true);
        clearFrame();
        if (textCard) {
          bodyTypographyProperties.forEach((property) => {
            var _a;
            return (_a = node.contentEl.style) == null ? void 0 : _a.removeProperty(property);
          });
          node.nodeEl.classList.remove("ce-card-smooth-editing");
        }
      }
    };
  }
};