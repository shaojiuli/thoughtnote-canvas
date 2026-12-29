// src/utils/overview-excerpt.ts
var SUMMARY_SCREEN_FONT_SIZE = 12;
var SUMMARY_LINE_HEIGHT = 1.25;
var MIN_FONT_SIZE = 6;
var OVERVIEW_PRIORITY_STYLE_RE = /\*\*[^*\n]+\*\*|__[^_\n]+__|<(?:b|strong|mark)\b|<span\b[^>]*style=["'][^"']*(?:(?<![-\w])color\s*:|background-color\s*:|font-weight\s*:\s*(?:bold|[6-9]00))|==[^=\n]+==|^[ \t]*[-+*][ \t]+\[[ xX]\]/i;
function cleanOverviewLine(trimmed) {
  return trimmed.replace(/^#{1,6}\s+(.+?)(?:\s+#+)?$/, "$1").replace(/^(?:>\s*)+/, "").replace(/^([-+*])\s+/, "\u2022 ").replace(/<\/?span\b[^>]*>/gi, "").replace(/==([^=\n]+)==/g, "$1").replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, "$2").replace(/\[\[([^\]]+)\]\]/g, "$1").replace(/!?\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/(\*\*|__)(.+?)\1/g, "$2").replace(/[\x60]([^\x60]+)[\x60]/g, "$1").replace(/^\|\s*(.*?)\s*\|$/, (_row, content) => content.replace(/\s*\|\s*/g, " \xB7 "));
}
function overviewExcerpt(source, prioritizeStyled = false) {
  var _a;
  const lines = source.replace(/^\uFEFF/, "").split(/\r\n?|\n/);
  if (((_a = lines[0]) == null ? void 0 : _a.trim()) === "---") {
    const close = lines.findIndex((line, index) => index > 0 && /^(?:---|\.\.\.)$/.test(line.trim()));
    if (close > 0) lines.splice(0, close + 1);
  }
  const prioritized = [];
  const normal = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^(?:\x60{3,}|~{3,})/.test(trimmed) || /^[-_*]{3,}$/.test(trimmed) || /^#{1,6}$/.test(trimmed) || /^\|[|\s]*\|$/.test(trimmed) || /^(?:\|\s*)?(?::?-+:?\s*\|\s*)+:?-+:?\s*\|?$/.test(trimmed)) continue;
    const cleaned = cleanOverviewLine(trimmed);
    if (prioritizeStyled && trimmed && OVERVIEW_PRIORITY_STYLE_RE.test(trimmed)) {
      prioritized.push(cleaned);
    } else {
      normal.push(cleaned);
    }
  }
  const combined = prioritizeStyled && prioritized.length > 0 ? [...prioritized, ...normal.filter((l) => l.length > 0)] : normal;
  return combined.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
function overviewExcerptStructured(source, prioritizeStyled = false) {
  var _a;
  const lines = source.replace(/^\uFEFF/, "").split(/\r\n?|\n/);
  let baseLineOffset = 0;
  if (((_a = lines[0]) == null ? void 0 : _a.trim()) === "---") {
    const close = lines.findIndex((line, index) => index > 0 && /^(?:---|\.\.\.)$/.test(line.trim()));
    if (close > 0) {
      baseLineOffset = close + 1;
      lines.splice(0, close + 1);
    }
  }
  const prioritized = [];
  const normal = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNo = baseLineOffset + i + 1;
    const trimmed = line.trim();
    if (/^(?:\x60{3,}|~{3,})/.test(trimmed) || /^[-_*]{3,}$/.test(trimmed) || /^#{1,6}$/.test(trimmed) || /^\|[|\s]*\|$/.test(trimmed) || /^(?:\|\s*)?(?::?-+:?\s*\|\s*)+:?-+:?\s*\|?$/.test(trimmed)) continue;
    const headingMatch = /^(#{1,3})\s+(.+?)(?:\s+#+)?$/.exec(trimmed);
    const level = headingMatch ? headingMatch[1].length : 0;
    const noIndent = Boolean(level >= 1 || /^#{4,6}\s+/.test(trimmed) || /^(?:[-+*]|\d+[.)])\s+/.test(trimmed) || /^>\s*/.test(trimmed) || /^\|/.test(trimmed));
    const cleaned = cleanOverviewLine(trimmed);
    const item = { level, text: cleaned, lineNo, noIndent };
    if (prioritizeStyled && (level >= 1 || trimmed && OVERVIEW_PRIORITY_STYLE_RE.test(trimmed))) {
      prioritized.push(item);
    } else {
      normal.push(item);
    }
  }
  const rawItems = prioritizeStyled && prioritized.length > 0 ? [...prioritized, ...normal.filter((item) => item.text.length > 0)] : normal;
  const items = [];
  for (const item of rawItems) {
    if (!item.text.length) {
      if (items.length === 0 || items[items.length - 1].text.length === 0) continue;
    }
    items.push(item);
  }
  while (items.length > 0 && items[items.length - 1].text.length === 0) items.pop();
  if (!items.length) return null;
  const plain = items.map((item) => item.text).join("\n").trim();
  if (!plain) return null;
  const hasHeadings = items.some((item) => item.level >= 1 && item.level <= 3);
  const sig = items.map((item) => item.level + ":" + (item.noIndent ? "n" : "i") + ":" + item.text).join("\u0000");
  return { text: plain, items, hasHeadings, sig, summary: true };
}
function getOverviewSummarySize(width, height, zoom, maxFontSize, screenFontSize = SUMMARY_SCREEN_FONT_SIZE) {
  const fontSize = Math.min(
    maxFontSize,
    Math.max(MIN_FONT_SIZE, Math.round(screenFontSize / zoom)),
    Math.max(1, Math.floor(height / SUMMARY_LINE_HEIGHT)),
    Math.max(1, Math.floor(width))
  );
  const lines = Math.max(1, Math.floor(height / (fontSize * SUMMARY_LINE_HEIGHT)));
  return { fontSize, lines };
}