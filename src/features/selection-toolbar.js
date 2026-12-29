// src/utils/card-list-numbers.ts
function cardListNumbers(source, tree) {
  const markers = /* @__PURE__ */ new Map();
  tree.iterate({
    enter({ name, node }) {
      if (name !== "OrderedList") return;
      let number;
      for (let item = node.firstChild; item; item = item.nextSibling) {
        if (item.name !== "ListItem") continue;
        const mark = item.getChild("ListMark");
        if (!mark) continue;
        number != null ? number : number = parseInt(source.slice(mark.from, mark.to), 10);
        markers.set(mark.from, `${number++}.`);
      }
    }
  });
  return markers;
}

// vendor/min-director-canvas/src/format.ts
var properties = ["color", "background-color", "font-family", "font-size", "text-decoration", "font-weight", "font-style"];
var spans = /<span\b[^>]*>|<\/span\s*>/gi;
var owned = /^<span data-min-director="1" style="([^"]*)">$/;
var alignment = /^<span data-min-director-align="(left|center|right)" style="display:block;text-align:\1">/;
function formatFontFamily(input) {
  const name = input.trim().replace(/^(['"])(.*)\1$/, "$2");
  return /^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._+-]{0,79}$/u.test(name) ? "'" + name + "'" : void 0;
}
function formatPointSize(input) {
  const value = input.trim();
  if (!/^\d{1,3}(?:\.\d{1,2})?(?:\s*pt)?$/i.test(value)) return;
  const points = parseFloat(value);
  if (points >= 1 && points <= 200) return points + "pt";
}
function parseStyles(raw) {
  const result = {};
  for (const rule of raw.split(";")) {
    const [key, val] = rule.split(":");
    if ((key === "color" || key === "background-color") && /^#[\da-f]{6}$/i.test(val)) result[key] = val;
    if (key === "font-family") {
      const family = formatFontFamily(val != null ? val : "");
      if (family) result[key] = family;
    }
    if (key === "font-size") {
      const size = /^(?:1[0-9]|[2-6]\d|[7-9]\d|1[0-3]\d|14[0-4])px$/.test(val) ? val : /pt$/i.test(val) ? formatPointSize(val) : void 0;
      if (size) result[key] = size;
    }
    if (key === "font-weight" && val === "bold") result[key] = val;
    if (key === "font-style" && val === "italic") result[key] = val;
    if (key === "text-decoration" && /^(?:underline(?: line-through)?|line-through)$/.test(val)) result[key] = val;
  }
  return result;
}
function cssForStyles(styles) {
  return properties.flatMap((key) => styles[key] ? [key + ":" + styles[key]] : []).join(";");
}
function splitStyledLine(text) {
  const tags2 = [];
  const pieces = [];
  const aligned = text.match(alignment);
  const layout = aligned && text.endsWith("</span>") ? aligned[1] : void 0;
  const start = layout ? aligned[0].length : 0;
  const end = layout ? text.length - 7 : text.length;
  if (layout) tags2.push({ from: 0, to: start }, { from: end, to: text.length });
  const stack = [];
  let previous = start;
  let active = {};
  const add = (from, to, markup) => {
    if (to > from) pieces.push({ from, to, text: text.slice(from, to), styles: markup ? {} : active, markup });
  };
  for (const match of text.slice(start, end).matchAll(spans)) {
    const from = start + match.index, to = from + match[0].length;
    add(previous, from);
    const closing = match[0].startsWith("</");
    const style = match[0].match(owned);
    const matched = closing ? stack.pop() : style && parseStyles(style[1]);
    if (!closing) stack.push(matched || void 0);
    if (matched) tags2.push({ from, to });
    else add(from, to, true);
    active = Object.assign({}, ...stack);
    previous = to;
  }
  add(previous, end);
  return { pieces, tags: tags2, layout };
}
function alignedMarkup(text, align) {
  return align ? '<span data-min-director-align="' + align + '" style="display:block;text-align:' + align + '">' + text + "</span>" : text;
}
function writePieces(pieces, layout) {
  let output = "";
  let active = "";
  const positions = [];
  for (const piece of pieces) {
    const css = cssForStyles(piece.styles);
    if (active !== css) {
      if (active) output += "</span>";
      if (css) output += '<span data-min-director="1" style="' + css + '">';
      active = css;
    }
    const from = output.length;
    output += piece.text;
    positions.push({ from, to: output.length });
  }
  if (active) output += "</span>";
  const insert = alignedMarkup(output, layout);
  const inset = layout ? insert.length - output.length - 7 : 0;
  return { insert, positions: positions.map((p) => ({ from: p.from + inset, to: p.to + inset })) };
}
function selectedLines(doc, from, to) {
  const lines = [];
  for (let n = doc.lineAt(from).number; n <= doc.lineAt(Math.max(from, to - 1)).number; n++) lines.push(doc.line(n));
  return lines;
}
function applyEdits(view, edits) {
  if (!edits.length || view.state.readOnly) return;
  const { from, to, anchor, head } = view.state.selection.main;
  const changes = view.state.changes(edits);
  const first = edits[0], last = edits[edits.length - 1];
  const start = first.start === void 0 ? changes.mapPos(from, -1) : changes.mapPos(first.from, -1) + first.start;
  const end = last.end === void 0 ? changes.mapPos(to, 1) : changes.mapPos(last.from, -1) + last.end;
  view.dispatch({ changes, selection: anchor > head ? { anchor: end, head: start } : { anchor: start, head: end }, userEvent: "input.format" });
}
var removeInlineMarkdown = (text) => text.replace(/\[([^\]]+)\]\((?:\\.|[^)])+\)/g, "$1").replace(/(\*\*|__|~~|==|[*_]|[\x60]+)(\S(?:.*?\S)?)\1/g, "$2");
function includeMarkdownWrappers(text, from, to) {
  const delimiters = ["**", "__", "~~", "==", "*", "_", String.fromCharCode(96)];
  for (; ; ) {
    const mark = delimiters.find((value) => text.slice(from - value.length, from) === value && text.slice(to, to + value.length) === value);
    if (mark) {
      from -= mark.length;
      to += mark.length;
      continue;
    }
    const linkEnd = text[to] === "]" && text[from - 1] === "[" && text.slice(to).match(/^\]\((?:\\.|[^)])+\)/);
    if (linkEnd) {
      from--;
      to += linkEnd[0].length;
      continue;
    }
    return { from, to };
  }
}
var MDC_TABLE_DELIM_RE = /^\s*\|?\s*:?-{1,}:?\s*(?:\|\s*:?-{1,}:?\s*)+\|?\s*$|^\s*\|\s*:?-{1,}:?\s*\|\s*$/;
var MDC_BLOCK_PREFIX_RE = /^[ \t]*(?:(?:>[ \t]*)+(?:#{1,6}[ \t]+|[-+*][ \t]+\[[ xX]\][ \t]+|[-+*][ \t]+|\d+[.)][ \t]+)?|(?:#{1,6}[ \t]+|[-+*][ \t]+\[[ xX]\][ \t]+|[-+*][ \t]+|\d+[.)][ \t]+))/;
var MDC_FENCE_OR_HR_RE = /^\s*(?:`{3,}|~{3,}|(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})\s*$/;
function isTableDelimiterLine(lineText) {
  return MDC_TABLE_DELIM_RE.test(lineText);
}
function isMarkdownTableLine(doc, lineNumber) {
  const line = doc.line(lineNumber);
  if (!line.text.includes("|")) return false;
  if (isTableDelimiterLine(line.text)) return true;
  for (let n = lineNumber - 1; n >= 1; n--) {
    const t = doc.line(n).text;
    if (!t.includes("|")) break;
    if (isTableDelimiterLine(t)) return true;
  }
  for (let n = lineNumber + 1; n <= doc.lines; n++) {
    const t = doc.line(n).text;
    if (!t.includes("|")) break;
    if (isTableDelimiterLine(t)) return true;
  }
  return false;
}
function splitTableRowCells(lineText) {
  const pipes = [];
  let inCode = false;
  for (let i = 0; i < lineText.length; i++) {
    const ch = lineText[i];
    if (ch === "\\") {
      i++;
      continue;
    }
    if (ch === "`") {
      inCode = !inCode;
      continue;
    }
    if (!inCode && ch === "|") pipes.push(i);
  }
  const cells = [];
  if (!pipes.length) return cells;
  const hasLead = lineText.slice(0, pipes[0]).trim() === "";
  const hasTrail = lineText.slice(pipes[pipes.length - 1] + 1).trim() === "";
  const boundaries = [];
  if (!hasLead) boundaries.push(-1);
  for (const pipe of pipes) boundaries.push(pipe);
  if (!hasTrail) boundaries.push(lineText.length);
  for (let i = 0; i + 1 < boundaries.length; i++) {
    let cFrom = boundaries[i] + 1;
    let cTo = boundaries[i + 1];
    while (cFrom < cTo && (lineText[cFrom] === " " || lineText[cFrom] === "\t")) cFrom++;
    while (cTo > cFrom && (lineText[cTo - 1] === " " || lineText[cTo - 1] === "\t")) cTo--;
    cells.push({ from: cFrom, to: cTo });
  }
  return cells;
}
function collectInlineExcludedRanges(lineText, spanTags) {
  const sortedTags = [...spanTags].sort((a, b) => a.from - b.from);
  const cleanChars = [];
  const cleanToLine = [];
  let scanPos = 0;
  for (const tag of sortedTags) {
    for (let i = scanPos; i < tag.from; i++) {
      cleanChars.push(lineText[i]);
      cleanToLine.push(i);
    }
    scanPos = Math.max(scanPos, tag.to);
  }
  for (let i = scanPos; i < lineText.length; i++) {
    cleanChars.push(lineText[i]);
    cleanToLine.push(i);
  }
  const cleanText = cleanChars.join("");
  if (!cleanText || !/[*_~\[\]=]/.test(cleanText)) return [];
  const mapRange = (cFrom, cTo) => {
    if (cFrom < 0 || cTo <= cFrom || cTo - 1 >= cleanToLine.length) return null;
    return { from: cleanToLine[cFrom], to: cleanToLine[cTo - 1] + 1 };
  };
  const excluded = [];
  const codeSpans = [];
  const innerTree = parser.configure(Strikethrough).parse(cleanText);
  innerTree.iterate({
    enter(node) {
      const name = node.name;
      if (name === "InlineCode") {
        codeSpans.push([node.from, node.to]);
        return false;
      }
      if (name === "EmphasisMark" || name === "StrikethroughMark" || name === "LinkMark" || name === "URL") {
        const mapped = mapRange(node.from, node.to);
        if (mapped) excluded.push(mapped);
      }
    }
  });
  const hlRx = /==([^=\n]+?)==/g;
  let m;
  while ((m = hlRx.exec(cleanText)) !== null) {
    const hFrom = m.index;
    const hTo = hFrom + m[0].length;
    if (codeSpans.some(([cF, cT]) => hFrom < cT && hTo > cF)) continue;
    const o = mapRange(hFrom, hFrom + 2);
    const c = mapRange(hTo - 2, hTo);
    if (o) excluded.push(o);
    if (c) excluded.push(c);
  }
  excluded.sort((a, b) => a.from - b.from);
  return excluded;
}
var activeTableSelections = /* @__PURE__ */ new WeakMap();
function getActiveTableCellSelection(view, allowCached = false) {
  if (!view || !view.dom) return null;
  let outerView = view;
  const nestedWidget = view.dom.closest(".cm-table-widget");
  if (nestedWidget) {
    const outerDom = nestedWidget.parentElement ? nestedWidget.parentElement.closest(".cm-editor") : null;
    const found = outerDom && typeof import_view3.EditorView.findFromDOM === "function" ? import_view3.EditorView.findFromDOM(outerDom) : null;
    if (!found) return allowCached ? activeTableSelections.get(view) || null : null;
    outerView = found;
  }
  const widget = nestedWidget || outerView.contentDOM.querySelector(".cm-table-widget.has-focus") || outerView.contentDOM.querySelector(".cm-table-widget:has(.table-selection)");
  if (!widget) return allowCached ? activeTableSelections.get(view) || activeTableSelections.get(outerView) || null : null;
  const overlay = widget.querySelector(".table-selection");
  if (!overlay) return allowCached ? activeTableSelections.get(view) || activeTableSelections.get(outerView) || null : null;
  const oRect = overlay.getBoundingClientRect();
  if (oRect.width < 4 || oRect.height < 4) return allowCached ? activeTableSelections.get(view) || activeTableSelections.get(outerView) || null : null;
  const table = widget.querySelector("table");
  if (!table) return null;
  const cells = [];
  const rows = Array.from(table.rows);
  for (let r = 0; r < rows.length; r++) {
    const rowCells = Array.from(rows[r].cells);
    for (let c = 0; c < rowCells.length; c++) {
      const rect = rowCells[c].getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      if (cx >= oRect.left - 1 && cx <= oRect.right + 1 && cy >= oRect.top - 1 && cy <= oRect.bottom + 1) {
        cells.push({ row: r, col: c });
      }
    }
  }
  if (cells.length < 2) return null;
  let tableStartLine;
  try {
    tableStartLine = outerView.state.doc.lineAt(outerView.posAtDOM(widget, 0)).number;
  } catch (_e) {
    return null;
  }
  if (!isMarkdownTableLine(outerView.state.doc, tableStartLine)) {
    if (tableStartLine < outerView.state.doc.lines && isMarkdownTableLine(outerView.state.doc, tableStartLine + 1)) {
      tableStartLine += 1;
    } else if (tableStartLine > 1 && isMarkdownTableLine(outerView.state.doc, tableStartLine - 1)) {
      tableStartLine -= 1;
    }
  }
  if (!isMarkdownTableLine(outerView.state.doc, tableStartLine)) return null;
  while (tableStartLine > 1 && isMarkdownTableLine(outerView.state.doc, tableStartLine - 1)) {
    tableStartLine -= 1;
  }
  const result = { targetView: outerView, widget, overlay, rect: oRect, tableStartLine, cells };
  activeTableSelections.set(view, result);
  activeTableSelections.set(outerView, result);
  return result;
}
function styleLineRanges(lineText, segRanges, property, value, stripAlign = false) {
  const { pieces, tags: spanTags, layout } = splitStyledLine(lineText);
  const excluded = property ? collectInlineExcludedRanges(lineText, spanTags) : [];
  const cuts = new Set();
  for (const seg of segRanges) {
    cuts.add(seg.from);
    cuts.add(seg.to);
  }
  for (const ex of excluded) {
    cuts.add(ex.from);
    cuts.add(ex.to);
  }
  const split = [];
  const selected = [];
  const inAny = (list, a, b) => list.some((r) => a >= r.from && b <= r.to);
  for (const piece of pieces) {
    if (piece.markup) {
      split.push(piece);
      continue;
    }
    const pts = [piece.from, piece.to];
    for (const c of cuts) {
      if (c > piece.from && c < piece.to) pts.push(c);
    }
    pts.sort((a, b) => a - b);
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1];
      if (a >= b) continue;
      const chunkText = lineText.slice(a, b);
      const isSelected = inAny(segRanges, a, b);
      if (!isSelected) {
        split.push({ ...piece, from: a, to: b, text: chunkText });
        continue;
      }
      if (property && inAny(excluded, a, b)) {
        split.push({ ...piece, from: a, to: b, text: chunkText, styles: {} });
        continue;
      }
      const styles = property ? { ...piece.styles } : {};
      if (property) {
        const next = typeof value === "function" ? value(styles[property]) : value;
        if (next) styles[property] = next;
        else delete styles[property];
      }
      selected.push(split.length);
      split.push({ ...piece, from: a, to: b, text: property ? chunkText : removeInlineMarkdown(chunkText), styles });
    }
  }
  if (!selected.length) return null;
  const { insert, positions } = writePieces(split, stripAlign ? void 0 : layout);
  return { insert, start: positions[selected[0]].from, end: positions[selected.at(-1)].to };
}
function styleSelection(view, property, value) {
  const range = view.state.selection.main;
  const tableSel = getActiveTableCellSelection(view, true);
  if (tableSel && (range.empty || view.dom.closest(".cm-table-widget"))) {
    const targetView = tableSel.targetView || view;
    if (targetView.state.readOnly) return;
    const byLine = new Map();
    for (const cell of tableSel.cells) {
      const lineNum = cell.row === 0 ? tableSel.tableStartLine : tableSel.tableStartLine + 1 + cell.row;
      if (lineNum < 1 || lineNum > targetView.state.doc.lines) continue;
      let cols = byLine.get(lineNum);
      if (!cols) {
        cols = new Set();
        byLine.set(lineNum, cols);
      }
      cols.add(cell.col);
    }
    const changes = [];
    for (const [lineNum, cols] of byLine) {
      const line = targetView.state.doc.line(lineNum);
      if (isTableDelimiterLine(line.text)) continue;
      const rowCells = splitTableRowCells(line.text);
      const segRanges = [];
      for (const col of cols) {
        const c = rowCells[col];
        if (c && c.to > c.from) segRanges.push(c);
      }
      if (!segRanges.length) continue;
      const res = styleLineRanges(line.text, segRanges, property, value, false);
      if (res && res.insert !== line.text) {
        changes.push({ from: line.from, to: line.to, insert: res.insert });
      }
    }
    if (changes.length) {
      targetView.dispatch({ changes, userEvent: "input.format" });
    }
    return;
  }
  if (range.empty) return;
  const doc = view.state.doc;
  const edits = [];
  for (const line of selectedLines(doc, range.from, range.to)) {
    let from = Math.max(0, range.from - line.from), to = Math.min(line.length, range.to - line.from);
    if (!property) ({ from, to } = includeMarkdownWrappers(line.text, from, to));
    let segRanges = [];
    if (property) {
      if (isMarkdownTableLine(doc, line.number)) {
        if (isTableDelimiterLine(line.text)) continue;
        for (const c of splitTableRowCells(line.text)) {
          const left = Math.max(from, c.from), right = Math.min(to, c.to);
          if (right > left) segRanges.push({ from: left, to: right });
        }
      } else {
        if (MDC_FENCE_OR_HR_RE.test(line.text)) continue;
        const { layout } = splitStyledLine(line.text);
        const bodyStart = layout ? line.text.indexOf(">") + 1 : 0;
        const lead = MDC_BLOCK_PREFIX_RE.exec(line.text.slice(bodyStart));
        const prefixEnd = bodyStart + (lead ? lead[0].length : 0);
        const adjFrom = Math.max(from, prefixEnd);
        if (to > adjFrom) segRanges.push({ from: adjFrom, to });
      }
    } else if (to > from) {
      segRanges.push({ from, to });
    }
    if (!segRanges.length) continue;
    const res = styleLineRanges(line.text, segRanges, property, value, !property && from === 0 && to === line.length);
    if (!res) continue;
    edits.push({ from: line.from, to: line.to, insert: res.insert, start: res.start, end: res.end });
  }
  applyEdits(view, edits);
}
function selectedStyles(view) {
  var _a;
  const { from, to } = view.state.selection.main;
  const pieces = selectedLines(view.state.doc, from, to).flatMap((line) => splitStyledLine(line.text).pieces.filter((p) => !p.markup && p.to > from - line.from && p.from < to - line.from));
  const common = { ...(_a = pieces[0]) == null ? void 0 : _a.styles };
  for (const key of properties) {
    if (pieces.some((p) => p.styles[key] !== common[key])) delete common[key];
  }
  return common;
}
function toggleUnderline(view) {
  if (view.state.readOnly || view.state.selection.main.empty) return false;
  toggleTextDecoration(view, "underline");
  return true;
}
function toggleTextDecoration(view, name) {
  const current = selectedStyles(view)["text-decoration"];
  const remove = current == null ? void 0 : current.split(" ").includes(name);
  styleSelection(view, "text-decoration", (previous) => {
    const values = (previous != null ? previous : "").split(" ");
    const underline = name === "underline" ? !remove : values.includes("underline");
    const strike = name === "line-through" ? !remove : values.includes("line-through");
    return [underline && "underline", strike && "line-through"].filter(Boolean).join(" ");
  });
}
function toggleEmphasis(view, kind) {
  const markers = { bold: "**", italic: "*", strikethrough: "~~" };
  const { doc, selection: { main: { from, to } } } = view.state;
  const delimiter = markers[kind];
  const lines = selectedLines(doc, from, to);
  const hasStyledText = lines.some((line) => splitStyledLine(line.text).pieces.some((piece) => !piece.markup && piece.to > from - line.from && piece.from < to - line.from && Object.keys(piece.styles).length > 0));
  const hasExistingWrapper = lines.some((line) => {
    const start = Math.max(from, line.from), end = Math.min(to, line.to);
    const selected = doc.sliceString(start, end);
    return isWrapped(selected, delimiter) || doc.sliceString(Math.max(line.from, start - delimiter.length), start) === delimiter && doc.sliceString(end, end + delimiter.length) === delimiter && (kind !== "italic" || doc.sliceString(Math.max(line.from, start - 2), start) !== "**" || doc.sliceString(end, end + 2) !== "**");
  });
  if (!hasStyledText || hasExistingWrapper) return wrapSelection(view, delimiter);
  if (kind === "strikethrough") return toggleTextDecoration(view, "line-through");
  const property = kind === "bold" ? "font-weight" : "font-style";
  styleSelection(view, property, selectedStyles(view)[property] === kind ? void 0 : kind);
}
function isWrapped(value, open, close = open) {
  return value.length > open.length + close.length && value.startsWith(open) && value.endsWith(close) && (open !== "*" || !value.startsWith("**") && !value.endsWith("**"));
}
function wrapSelection(view, open, close = open) {
  const { from, to } = view.state.selection.main;
  const doc = view.state.doc;
  if (from === to) return;
  const edits = [];
  for (const line of selectedLines(doc, from, to)) {
    const start = Math.max(line.from, from), end = Math.min(line.to, to);
    const value = doc.sliceString(start, end);
    if (!value.trim()) continue;
    const singleMark = open === "*";
    if (isWrapped(value, open, close)) {
      const insert = value.slice(open.length, -close.length);
      edits.push({ from: start, to: end, insert, start: 0, end: insert.length });
    } else if (start - open.length >= line.from && doc.sliceString(start - open.length, start) === open && end + close.length <= line.to && doc.sliceString(end, end + close.length) === close && (!singleMark || doc.sliceString(Math.max(line.from, start - 2), start) !== "**" || doc.sliceString(end, Math.min(line.to, end + 2)) !== "**")) {
      edits.push({ from: start - open.length, to: end + close.length, insert: value, start: 0, end: value.length });
    } else {
      const trimmed = value.trim();
      const left = value.length - value.trimStart().length, right = left + trimmed.length;
      const insert = value.slice(0, left) + open + trimmed + close + value.slice(right);
      edits.push({ from: start, to: end, insert, start: left + open.length, end: right + open.length });
    }
  }
  applyEdits(view, edits);
}
var prefixes = { paragraph: "", h1: "# ", h2: "## ", h3: "### ", bullet: "- ", ordered: "1. ", task: "- [ ] ", quote: "> " };
var taskMarker = /^[-+*][ \t]+\[[^\]]\](?:[ \t]+|$)/;
var orderedMarker = /^\d{1,9}[.)](?:[ \t]+|$)/;
var bulletMarker = /^[-+*](?:[ \t]+|$)/;
var otherMarker = /^(#{1,6}[ \t]+|>[ \t]?)/;
function currentHeading(view) {
  const m = view.state.doc.lineAt(view.state.selection.main.from).text.match(/^\s*(#{1,6})\s+/);
  return m ? "h" + m[1].length : "paragraph";
}
function setBlock(view, kind) {
  const { from, to } = view.state.selection.main;
  const lines = selectedLines(view.state.doc, from, to);
  if (kind === "code") {
    const first = lines[0].from, last = lines.at(-1).to;
    const body = view.state.doc.sliceString(first, last);
    const fence2 = String.fromCharCode(96).repeat(Math.max(2, ...Array.from(body.matchAll(/[\x60]+/g), (m) => m[0].length)) + 1);
    applyEdits(view, [{ from: first, to: last, insert: fence2 + "\n" + body + "\n" + fence2, start: fence2.length + 1, end: fence2.length + 1 + body.length }]);
    return;
  }
  const toggle = lines.filter((line) => line.text.trim()).every((line) => {
    const body = line.text.trimStart();
    if (kind === "task") return taskMarker.test(body);
    if (kind === "ordered") return orderedMarker.test(body);
    if (kind === "bullet") return bulletMarker.test(body) && !taskMarker.test(body);
    return kind === "quote" && body.startsWith(">");
  });
  const counts = /* @__PURE__ */ new Map();
  applyEdits(view, lines.flatMap((line) => {
    var _a, _b, _c, _d, _e, _f;
    if (!line.text.trim()) {
      counts.clear();
      return [];
    }
    const body = line.text.trimStart();
    const indent = line.text.slice(0, line.length - body.length);
    const originalMarker = (_e = (_d = (_c = (_b = (_a = taskMarker.exec(body)) != null ? _a : orderedMarker.exec(body)) != null ? _b : bulletMarker.exec(body)) != null ? _c : otherMarker.exec(body)) == null ? void 0 : _d[0]) != null ? _e : "";
    const depth = indent.replace(/\t/g, "    ").length;
    for (const level of counts.keys()) if (level > depth) counts.delete(level);
    const number = ((_f = counts.get(depth)) != null ? _f : 0) + 1;
    counts.set(depth, number);
    const prefix = toggle ? "" : kind === "ordered" ? `${number}. ` : kind === "task" && taskMarker.test(body) ? originalMarker : prefixes[kind];
    const insert = indent + prefix + body.slice(originalMarker.length);
    const mapPosition = (position) => indent.length + prefix.length + Math.max(0, Math.min(line.to, position) - line.from - indent.length - originalMarker.length);
    return [{ from: line.from, to: line.to, insert, start: mapPosition(from), end: mapPosition(to) }];
  }));
}
function setAlignment(view, value) {
  const { from, to } = view.state.selection.main;
  const edits = selectedLines(view.state.doc, from, to).flatMap((line) => {
    if (!line.text.trim()) return [];
    const matched = line.text.match(alignment);
    const has = matched && line.text.endsWith("</span>");
    const body = has ? line.text.slice(matched[0].length, -7) : line.text;
    const insert = alignedMarkup(body, value === "left" ? void 0 : value);
    return [{ from: line.from, to: line.to, insert, start: value === "left" ? 0 : insert.length - body.length - 7, end: value === "left" ? insert.length : insert.length - 7 }];
  });
  applyEdits(view, edits);
}

// vendor/min-director-canvas/src/settings.ts
var import_obsidian27 = require("obsidian");

// src/settings/rgb-color.ts
var DEFAULT_CANVAS_RGB_COLOR = "#000000";
var DEFAULT_CANVAS_EDGE_COLOR = "#8B8579";
var legacyPalette = [
  void 0,
  "#E93147",
  "#EC7500",
  "#E0AC00",
  "#08B94E",
  "#00BFBC",
  "#7852EE"
];
function parseRgbColor(value) {
  const hex = value.trim();
  return /^#[0-9a-f]{6}$/i.test(hex) ? hex.toUpperCase() : void 0;
}
function normalizeSavedCanvasColor(value, fallback = DEFAULT_CANVAS_RGB_COLOR) {
  var _a;
  if (typeof value === "string") {
    const hex = parseRgbColor(value);
    if (hex) return hex;
  }
  if (typeof value === "number" || typeof value === "string" && /^[0-6]$/.test(value))
    return (_a = legacyPalette[Number(value)]) != null ? _a : fallback;
  return fallback;
}

// vendor/min-director-canvas/src/palette.ts
var defaultPalettes = {
  color: ["#E03E3E", "#D9730D", "#DFAB01", "#0F7B6C", "#0B6E99", "#6940A5", "#AD1A72", "#9B9A97", "#000000"],
  "background-color": ["#FBF3DB", "#FDE2DD", "#FDECC8", "#D3E5EF", "#E8DEEE", "#E3E2E0", "#D3E8D9", "#F5E0E9"]
};
function parseToolbarColour(input) {
  const hex = parseRgbColor(input);
  if (hex) return hex;
  const value = input.trim().replace(/^rgb\(\s*(.*)\s*\)$/i, "$1");
  const match = /^(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})$/.exec(value);
  if (!match) return;
  const channels = match.slice(1).map(Number);
  if (channels.some((channel) => channel > 255)) return;
  return parseRgbColor("#" + channels.map((channel) => channel.toString(16).padStart(2, "0")).join(""));
}
function toolbarColourIcon(background) {
  const channel = (offset) => {
    const value = parseInt(background.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return luminance > 0.179 ? "#000000" : "#FFFFFF";
}

// vendor/min-director-canvas/src/settings.ts
var t3 = (zh, en2) => (0, import_obsidian27.getLanguage)().toLowerCase().startsWith("zh") ? zh : en2;
var groups = [
  { name: t3("\u6BB5\u843D", "Paragraph"), buttons: {
    style: t3("\u6BB5\u843D\u6837\u5F0F", "Text style")
  } },
  { name: t3("\u6587\u5B57\u683C\u5F0F", "Text formatting"), buttons: {
    bold: t3("\u52A0\u7C97", "Bold"),
    italic: t3("\u659C\u4F53", "Italic"),
    underline: t3("\u4E0B\u5212\u7EBF", "Underline"),
    strikethrough: t3("\u5220\u9664\u7EBF", "Strikethrough"),
    code: t3("\u884C\u5185\u4EE3\u7801", "Inline code")
  } },
  { name: t3("\u989C\u8272\u548C\u5B57\u4F53", "Colour and type"), buttons: {
    highlight: t3("\u6587\u5B57\u9AD8\u4EAE", "Highlight"),
    color: t3("\u6587\u5B57\u989C\u8272", "Text colour"),
    font: t3("\u5B57\u4F53", "Font"),
    size: t3("\u5B57\u53F7\uFF08\u78C5\uFF09", "Font size (pt)")
  } },
  { name: t3("\u5BF9\u9F50", "Alignment"), buttons: {
    alignLeft: t3("\u5DE6\u5BF9\u9F50", "Align left"),
    alignCenter: t3("\u5C45\u4E2D", "Align centre"),
    alignRight: t3("\u53F3\u5BF9\u9F50", "Align right")
  } },
  { name: t3("\u5217\u8868\u548C\u5F15\u7528", "Lists and quotes"), buttons: {
    bullet: t3("\u65E0\u5E8F\u5217\u8868", "Bulleted list"),
    ordered: t3("\u6709\u5E8F\u5217\u8868", "Numbered list"),
    task: t3("\u5F85\u529E\u5217\u8868", "To-do list"),
    quote: t3("\u5F15\u7528", "Quote"),
    star: t3("\u661F\u661F\u6807\u8BB0", "Star")
  } },
  { name: t3("\u94FE\u63A5\u548C\u6E05\u9664\u683C\u5F0F", "Links and clearing format"), buttons: {
    link: t3("\u94FE\u63A5", "Link"),
    brush: t3("\u683C\u5F0F\u5237", "Format painter"),
    clear: t3("\u6E05\u9664\u683C\u5F0F", "Clear formatting")
  } }
];
var toolbarButtonLabels = Object.assign({}, ...groups.map((group) => group.buttons));
function renderToolbarSettings(containerEl, visibility, setButton, openPalette) {
  new import_obsidian27.Setting(containerEl).setName(t3("\u6D6E\u52A8\u683C\u5F0F\u680F", "Floating formatting toolbar")).setDesc(t3(
    "\u9009\u62E9\u5728\u767D\u677F\u6587\u672C\u5361\u7247\u4E2D\u9009\u4E2D\u6587\u5B57\u65F6\u663E\u793A\u7684\u6309\u94AE\u3002\u5173\u95ED\u6240\u6709\u6309\u94AE\u5373\u53EF\u9690\u85CF\u5DE5\u5177\u680F\u3002",
    "Choose which buttons appear when you select text in a Canvas card. Turn off every button to hide the toolbar."
  )).setHeading();
  new import_obsidian27.Setting(containerEl).setName(t3("\u53F3\u952E\u521B\u5EFA\u5361\u7247", "Create cards from the editor menu")).setDesc(t3(
    "\u7F16\u8F91\u767D\u677F\u6587\u672C\u5361\u7247\u65F6\uFF0C\u53F3\u952E\u9009\u62E9\u300C\u5411\u4E0B\u521B\u5EFA\u5361\u7247\u300D\u6216\u300C\u5411\u53F3\u521B\u5EFA\u5361\u7247\u300D\u3002\u5DF2\u6709\u9009\u533A\u65F6\uFF0C\u628A\u9009\u4E2D\u6587\u5B57\u526A\u5230\u65B0\u5361\u7247\uFF0C\u5176\u4F59\u6587\u5B57\u7559\u5728\u539F\u5361\u7247\uFF1B\u672A\u9009\u4E2D\u6587\u5B57\u65F6\uFF0C\u4ECE\u53F3\u952E\u843D\u70B9\u5F00\u59CB\uFF0C\u5C06\u4E4B\u540E\u7684\u6587\u5B57\u79FB\u5230\u65B0\u5361\u7247\u3002",
    "In a Canvas text card, right-click and choose Create card below or Create card to the right. Selected text moves to the new card and the rest stays in the original. With no selection, all text from the right-click position onward moves to the new card."
  ));
  for (const group of groups) {
    const row = new import_obsidian27.Setting(containerEl).setName(group.name);
    row.settingEl.classList.add("ce-multiselect-setting");
    const doc = row.settingEl.ownerDocument;
    const header = doc.createElement("div");
    header.className = "ce-multiselect-header";
    while (row.settingEl.firstChild) header.appendChild(row.settingEl.firstChild);
    row.settingEl.appendChild(header);
    const grid = row.settingEl.createDiv({ cls: "ce-multiselect-grid" });
    const ids = Object.keys(group.buttons);
    const chips = /* @__PURE__ */ new Map();
    const syncGroup = () => {
      for (const id of ids) {
        var _a;
        (_a = chips.get(id)) == null ? void 0 : _a.classList.toggle("is-selected", visibility[id] !== false);
      }
    };
    const setGroup = (visible) => {
      const updates = {};
      for (const id of ids) {
        visibility[id] = visible;
        updates[id] = visible;
      }
      syncGroup();
      setButton(updates);
    };
    row.addButton((btn) => btn.setButtonText(t3("\u5168\u9009", "All")).onClick(() => setGroup(true)));
    row.addButton((btn) => btn.setButtonText(t3("\u6E05\u7A7A", "Clear")).onClick(() => setGroup(false)));
    for (const id of ids) {
      const chip = grid.createEl("button", { type: "button", cls: "ce-multiselect-chip" });
      chip.createSpan({ cls: "ce-multiselect-check", text: "\u2713" });
      chip.createSpan({ text: toolbarButtonLabels[id] });
      chip.classList.toggle("is-selected", visibility[id] !== false);
      chip.addEventListener("click", () => {
        const next = visibility[id] === false;
        visibility[id] = next;
        syncGroup();
        setButton({ [id]: next });
      });
      chips.set(id, chip);
    }
  }
  new import_obsidian27.Setting(containerEl).setName(t3("\u5E38\u7528\u8272\u677F", "Colour palettes")).setHeading();
  for (const kind of ["color", "background-color"]) {
    new import_obsidian27.Setting(containerEl).setName(paletteLabel(kind)).addButton((button2) => button2.setButtonText(t3("\u7F16\u8F91\u8272\u677F", "Edit palette")).onClick(() => openPalette(kind)));
  }
}
function paletteLabel(kind) {
  return kind === "color" ? t3("\u6587\u5B57\u989C\u8272\u8272\u677F", "Text colour palette") : t3("\u9AD8\u4EAE\u8272\u677F", "Highlight palette");
}
function openToolbarPalette(app, kind, palette, save) {
  const modal3 = new import_obsidian27.Modal(app);
  modal3.setTitle(paletteLabel(kind));
  modal3.modalEl.addClass("mdc-palette-modal");
  modal3.contentEl.createEl("p", {
    cls: "mdc-palette-hint",
    text: t3("\u70B9\u51FB\u8272\u5757\u9009\u8272\uFF0C\u6216\u8F93\u5165 30, 100, 200\u3001#1E64C8\u3002", "Pick a colour or enter 30, 100, 200 or #1E64C8.")
  });
  const list = modal3.contentEl.createDiv({ cls: "mdc-palette-list" });
  const inputs = /* @__PURE__ */ new Set();
  const add = (value = "") => {
    const row = new import_obsidian27.Setting(list).setClass("mdc-palette-row");
    let input;
    row.addText((text) => {
      input = text.inputEl;
      text.setValue(value).setPlaceholder("R, G, B");
      input.setAttribute("aria-label", t3("RGB \u989C\u8272", "RGB colour"));
      inputs.add(input);
      text.onChange(() => input.setCustomValidity(""));
    }).addColorPicker((picker) => {
      picker.setValue(value || "#000000").onChange((color) => {
        input.value = color.toUpperCase();
        input.setCustomValidity("");
      });
      input.addEventListener("input", () => {
        const color = parseToolbarColour(input.value);
        if (color) picker.setValue(color);
      });
    }).addExtraButton((button2) => button2.setIcon("trash-2").setTooltip(t3("\u5220\u9664\u989C\u8272", "Remove colour")).onClick(() => {
      inputs.delete(input);
      row.settingEl.remove();
    }));
    if (!value) input.focus();
  };
  for (const color of palette) add(color);
  new import_obsidian27.Setting(modal3.contentEl).setClass("mdc-palette-actions").addButton((button2) => button2.setButtonText(t3("\u65B0\u589E\u989C\u8272", "Add colour")).onClick(() => add())).addButton((button2) => button2.setButtonText(t3("\u4FDD\u5B58\u8272\u677F", "Save palette")).setCta().onClick(async () => {
    const colors = /* @__PURE__ */ new Set();
    for (const input of inputs) {
      if (!input.value.trim()) continue;
      const color = parseToolbarColour(input.value);
      if (!color) {
        input.setCustomValidity(t3(
          "\u8BF7\u8F93\u5165\u6709\u6548\u7684 RGB \u503C\uFF0C\u6BCF\u4E2A\u5206\u91CF\u4E3A 0 \u5230 255\u3002",
          "Enter a valid RGB colour with channels between 0 and 255."
        ));
        input.reportValidity();
        return;
      }
      colors.add(color);
    }
    await save([...colors]);
    modal3.close();
  }));
  modal3.open();
}

// vendor/min-director-canvas/src/toolbar.ts
var import_obsidian29 = require("obsidian");

// vendor/min-director-canvas/src/format-brush.ts
var import_state = require("@codemirror/state");

// vendor/min-director-canvas/src/brush-markdown.ts
function normalizeRanges(ranges) {
  const sorted = ranges.map((range) => ({
    from: Math.min(range.from, range.to),
    to: Math.max(range.from, range.to)
  })).sort((a, b) => a.from - b.from || a.to - b.to);
  const out = [];
  for (const range of sorted) {
    const last = out[out.length - 1];
    if (last && range.from <= last.to)
      out[out.length - 1] = {
        from: last.from,
        to: Math.max(last.to, range.to)
      };
    else out.push(range);
  }
  return out;
}
function order(changes) {
  const seen = /* @__PURE__ */ new Set();
  return [...changes].sort((a, b) => a.from - b.from).filter((change) => {
    const key = `${change.from}:${change.to}:${change.text}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
var WORD_CHAR = /[\p{L}\p{N}]/u;
var WHITESPACE = /\s/;
function direction(doc, at, length) {
  var _a, _b;
  const before = (_a = doc[at - 1]) != null ? _a : "\n";
  const after = (_b = doc[at + length]) != null ? _b : "\n";
  const underscore = doc[at] === "_";
  const opens = !WHITESPACE.test(after) && !(underscore && WORD_CHAR.test(before));
  const closes = !WHITESPACE.test(before) && !(underscore && WORD_CHAR.test(after));
  if (!opens && !closes) return null;
  return opens === closes ? void 0 : opens;
}
function nextInlineMarker(doc, at, state) {
  const ch = doc[at];
  if (ch === void 0) return null;
  if (ch === "\\") return { at, kind: "escape", length: 2 };
  const ticks = doc.startsWith("```", at) ? 3 : 1;
  if (state.code)
    return ch === "`" ? { at, kind: "code", length: ticks } : null;
  if (state.math) return ch === "$" ? { at, kind: "math", length: 1 } : null;
  if (ch === "`") return { at, kind: "code", length: ticks };
  if (ch === "$") return { at, kind: "math", length: 1 };
  if (ch === "*" || ch === "_") {
    const double = doc.startsWith(ch === "*" ? "**" : "__", at);
    const length2 = double ? 2 : 1;
    const open = direction(doc, at, length2);
    return open === null ? null : { at, kind: double ? "bold" : "italic", length: length2, open };
  }
  if (ch === "~")
    return doc.startsWith("~~", at) ? { at, kind: "strikethrough", length: 2 } : null;
  if (ch === "=") {
    if (!doc.startsWith("==", at)) return null;
    return { at, kind: "highlight", length: 2 };
  }
  if (ch !== "<") return null;
  const tag = inlineTagAt(doc, at);
  if (!tag) return null;
  const length = tag.to - tag.from;
  if (tag.name === "span")
    return { at, closing: tag.closing, kind: "span", length, style: tag.style };
  const kind = tag.name === "u" ? "underline" : tag.name === "sub" ? "subscript" : "superscript";
  return { at, closing: tag.closing, kind, length };
}
function scanInline(doc, from, to, visit, verbatim) {
  const state = verbatim != null ? verbatim : { code: false, math: false };
  const end = Math.min(to, doc.length);
  let at = Math.max(0, from);
  while (at < end) {
    const marker = nextInlineMarker(doc, at, state);
    if (!marker) {
      at++;
      continue;
    }
    if (visit(marker) === false) return;
    if (marker.kind === "code") state.code = !state.code;
    else if (marker.kind === "math") state.math = !state.math;
    at += marker.length;
  }
}
var SPAN_CLOSE = "</span>";
var SPAN_WHOLE = /^<span (?:data-min-director="1" )?style="([^"]*)">([\s\S]*)<\/span>$/;
var INLINE_TAG = /<(\/?)(span|u|sub|sup)\b[^>]*>/i;
var SPAN_STYLE = /style="([^"]*)"/i;
function tagPattern() {
  return new RegExp(INLINE_TAG, "gi");
}
function tagOf(match) {
  var _a, _b, _c, _d, _e;
  const raw = (_a = match[0]) != null ? _a : "";
  const from = (_b = match.index) != null ? _b : 0;
  const name = ((_c = match[2]) != null ? _c : "").toLowerCase();
  return {
    closing: match[1] === "/",
    from,
    name,
    raw,
    style: name === "span" ? (_e = (_d = SPAN_STYLE.exec(raw)) == null ? void 0 : _d[1]) != null ? _e : "" : "",
    to: from + raw.length
  };
}
function inlineTagAt(doc, at) {
  const pattern = tagPattern();
  pattern.lastIndex = at;
  const match = pattern.exec(doc);
  if (!match || match.index !== at) return null;
  return tagOf(match);
}

// vendor/min-director-canvas/src/brush-inline.ts
function isDropCapStyle(style) {
  return /float:\s*left/.test(style);
}
var PAIRS = [
  { key: "bold", open: "**", close: "**" },
  { key: "italic", open: "*", close: "*" },
  { key: "strikethrough", open: "~~", close: "~~" },
  { key: "highlight", open: "==", close: "==" },
  { key: "underline", open: "<u>", close: "</u>" },
  { key: "subscript", open: "<sub>", close: "</sub>" },
  { key: "superscript", open: "<sup>", close: "</sup>" }
];
function freshState() {
  return {
    code: false,
    math: false,
    dropDepth: 0,
    on: {
      bold: false,
      italic: false,
      strikethrough: false,
      highlight: false,
      underline: false,
      subscript: false,
      superscript: false
    },
    openAt: {},
    spans: []
  };
}
function copyState(state) {
  return {
    ...state,
    on: { ...state.on },
    openAt: { ...state.openAt },
    spans: [...state.spans]
  };
}
function apply(state, marker) {
  var _a, _b, _c;
  switch (marker.kind) {
    case "escape":
    case "code":
    case "math":
      return;
    case "span":
      if (marker.closing) {
        if (state.dropDepth > 0) state.dropDepth--;
        else state.spans.pop();
        return;
      }
      if (isDropCapStyle((_a = marker.style) != null ? _a : "")) {
        state.dropDepth++;
        return;
      }
      state.spans.push({
        at: marker.at,
        end: marker.at + marker.length,
        style: (_b = marker.style) != null ? _b : ""
      });
      return;
    default: {
      const on = (_c = marker.open) != null ? _c : !state.on[marker.kind];
      state.on[marker.kind] = on;
      if (on) {
        state.openAt[marker.kind] = { at: marker.at, length: marker.length };
      } else {
        delete state.openAt[marker.kind];
      }
    }
  }
}
function paragraphStart(doc, at) {
  if (at <= 0) return 0;
  const found = doc.lastIndexOf("\n\n", at - 1);
  return found < 0 ? 0 : found + 2;
}
function paragraphEnd(doc, at) {
  const found = doc.indexOf("\n\n", at);
  return found < 0 ? doc.length : found;
}
function peelLayers(doc, range, state) {
  var _a, _b, _c;
  let inner = range;
  for (; ; ) {
    const pair = PAIRS.find(
      (candidate) => inner.to - inner.from > candidate.open.length + candidate.close.length && doc.startsWith(candidate.open, inner.from) && doc.startsWith(candidate.close, inner.to - candidate.close.length)
    );
    if (pair) {
      state.on[pair.key] = true;
      state.openAt[pair.key] = {
        at: inner.from,
        length: pair.open.length
      };
      inner = {
        from: inner.from + pair.open.length,
        to: inner.to - pair.close.length
      };
      continue;
    }
    const span = SPAN_WHOLE.exec(doc.slice(inner.from, inner.to));
    if (span && !isDropCapStyle((_a = span[1]) != null ? _a : "")) {
      const openLength = span[0].length - SPAN_CLOSE.length - ((_b = span[2]) != null ? _b : "").length;
      state.spans.push({
        at: inner.from,
        end: inner.from + openLength,
        style: (_c = span[1]) != null ? _c : ""
      });
      inner = {
        from: inner.from + openLength,
        to: inner.to - SPAN_CLOSE.length
      };
      continue;
    }
    return inner;
  }
}
function capture(doc, range) {
  const state = freshState();
  scanInline(
    doc,
    paragraphStart(doc, range.from),
    range.from,
    (marker) => {
      apply(state, marker);
      return true;
    },
    state
  );
  return { state, inner: peelLayers(doc, range, state) };
}
function closingOffset(doc, state, from, key) {
  const scan = copyState(state);
  let found = null;
  scanInline(
    doc,
    from,
    paragraphEnd(doc, from),
    (marker) => {
      apply(scan, marker);
      if (marker.kind === key && !scan.on[key]) {
        found = { at: marker.at, length: marker.length };
        return false;
      }
      return true;
    },
    scan
  );
  return found;
}
function closeOf(key) {
  var _a, _b;
  return (_b = (_a = PAIRS.find((pair) => pair.key === key)) == null ? void 0 : _a.close) != null ? _b : "";
}
function enclosedMarkers(doc, state, from, to) {
  const scan = copyState(state);
  const pending = /* @__PURE__ */ new Map();
  const openSpans = [];
  let dropOpen = 0;
  const whole = [];
  const opened = [];
  const closed = [];
  const walk = (marker) => {
    var _a, _b;
    const within = marker.at >= from && marker.at + marker.length <= to;
    apply(scan, marker);
    if (marker.kind === "escape" || marker.kind === "code" || marker.kind === "math")
      return true;
    if (marker.kind === "span") {
      if (!marker.closing) {
        if (isDropCapStyle((_a = marker.style) != null ? _a : "")) dropOpen++;
        else if (within) openSpans.push(marker);
        return true;
      }
      if (dropOpen > 0) {
        dropOpen--;
        return true;
      }
      const open2 = openSpans.pop();
      if (!open2) {
        if (within) closed.push(marker);
      } else if (within) whole.push(open2, marker);
      else opened.push(open2);
      return true;
    }
    const stack = (_b = pending.get(marker.kind)) != null ? _b : [];
    if (scan.on[marker.kind]) {
      if (within) stack.push(marker);
      pending.set(marker.kind, stack);
      return true;
    }
    const open = stack.pop();
    pending.set(marker.kind, stack);
    if (!open) {
      if (within) closed.push(marker);
    } else if (within) whole.push(open, marker);
    else opened.push(open);
    return true;
  };
  scanInline(doc, from, paragraphEnd(doc, from), walk, scan);
  return { whole, opened, closed };
}
function leadingMarkers(doc, at, state) {
  let cursor = at;
  for (; ; ) {
    const marker = nextInlineMarker(doc, cursor, state);
    if (!marker || marker.closing) return;
    if (marker.kind === "escape" || marker.kind === "code" || marker.kind === "math")
      return;
    const known = marker.kind === "span" ? state.spans.some((span) => span.at === marker.at) : state.on[marker.kind];
    if (!known) apply(state, marker);
    cursor += marker.length;
  }
}
function spanProperty(spans2, property) {
  var _a, _b;
  for (let i = spans2.length - 1; i >= 0; i--) {
    const value = parseStyles((_b = (_a = spans2[i]) == null ? void 0 : _a.style) != null ? _b : "")[property];
    if (value) return value;
  }
  return null;
}
function styleText(style) {
  var _a, _b, _c, _d, _e, _f, _g;
  return cssForStyles({
    color: (_a = style.color) != null ? _a : void 0,
    "background-color": (_b = style.background) != null ? _b : void 0,
    "font-size": (_c = style.fontSize) != null ? _c : void 0,
    "font-family": (_d = style.fontFamily) != null ? _d : void 0,
    "text-decoration": (_e = style.decoration) != null ? _e : void 0,
    "font-weight": (_f = style.fontWeight) != null ? _f : void 0,
    "font-style": (_g = style.fontStyle) != null ? _g : void 0
  });
}
function spanStyleOf(state) {
  return styleText({
    color: spanProperty(state.spans, "color"),
    background: spanProperty(state.spans, "background-color"),
    fontSize: spanProperty(state.spans, "font-size"),
    fontFamily: spanProperty(state.spans, "font-family"),
    decoration: spanProperty(state.spans, "text-decoration"),
    fontWeight: spanProperty(state.spans, "font-weight"),
    fontStyle: spanProperty(state.spans, "font-style")
  });
}
function captureFormat(doc, range) {
  const { state } = capture(doc, range);
  leadingMarkers(doc, range.from, state);
  const fontWeight = spanProperty(state.spans, "font-weight");
  const fontStyle = spanProperty(state.spans, "font-style");
  const decoration = spanProperty(state.spans, "text-decoration");
  return {
    bold: state.on.bold || fontWeight === "bold",
    italic: state.on.italic || fontStyle === "italic",
    strikethrough: state.on.strikethrough || !!(decoration == null ? void 0 : decoration.includes("line-through")),
    highlight: state.on.highlight,
    underline: state.on.underline,
    subscript: state.on.subscript,
    superscript: state.on.superscript,
    color: spanProperty(state.spans, "color"),
    background: spanProperty(state.spans, "background-color"),
    fontSize: spanProperty(state.spans, "font-size"),
    fontFamily: spanProperty(state.spans, "font-family"),
    decoration,
    fontWeight,
    fontStyle
  };
}
function paintFormat(doc, ranges, format) {
  var _a, _b, _c, _d, _e;
  const changes = [];
  const wantedStyle = styleText(format);
  for (const range of normalizeRanges(ranges)) {
    if (range.from === range.to) continue;
    const { state, inner } = capture(doc, range);
    const open = [];
    const close = [];
    const cuts = [];
    const outside = /* @__PURE__ */ new Map();
    const placeOutside = (at, marker, closing) => {
      var _a2;
      const markers = (_a2 = outside.get(at)) != null ? _a2 : [];
      if (closing) markers.unshift(marker);
      else markers.push(marker);
      outside.set(at, markers);
    };
    let tail = inner.to;
    let head = inner.from;
    const cut = (marker) => {
      if (marker.at === inner.from) head = marker.at + marker.length;
      else
        cuts.push({ from: marker.at, to: marker.at + marker.length, text: "" });
    };
    const enclosed = enclosedMarkers(doc, state, inner.from, inner.to);
    const spans2 = [...state.spans];
    for (const marker of enclosed.whole) cut(marker);
    for (const marker of enclosed.opened) {
      cut(marker);
      close.push(doc.slice(marker.at, marker.at + marker.length));
    }
    for (const marker of enclosed.closed) {
      cut(marker);
      open.unshift(marker.kind === "span" ? SPAN_CLOSE : closeOf(marker.kind));
      if (marker.kind === "span") spans2.pop();
    }
    for (const pair of PAIRS) {
      const wanted = format[pair.key] && !(pair.key === "bold" && format.fontWeight || pair.key === "italic" && format.fontStyle || pair.key === "strikethrough" && ((_a = format.decoration) == null ? void 0 : _a.includes("line-through")));
      const carries = state.on[pair.key] && !enclosed.closed.some((marker) => marker.kind === pair.key);
      if (wanted === carries) continue;
      if (wanted) {
        open.push(pair.open);
        close.unshift(pair.close);
        continue;
      }
      const start = state.openAt[pair.key];
      if (!start) continue;
      const end = closingOffset(doc, state, inner.to, pair.key);
      const opening = doc.slice(start.at, start.at + start.length);
      const closing = end ? doc.slice(end.at, end.at + end.length) : pair.close;
      if (end && end.at === inner.to) tail = Math.max(tail, end.at + end.length);
      else {
        const whitespace = (_c = (_b = /^[ \t]+/.exec(doc.slice(inner.to))) == null ? void 0 : _b[0].length) != null ? _c : 0;
        if (whitespace) placeOutside(inner.to + whitespace, opening, false);
        else close.push(opening);
      }
      if (start.at + start.length === inner.from) cut(start);
      else {
        const whitespace = (_e = (_d = /[ \t]+$/.exec(doc.slice(start.at + start.length, inner.from))) == null ? void 0 : _d[0].length) != null ? _e : 0;
        if (whitespace) placeOutside(inner.from - whitespace, closing, true);
        else open.unshift(closing);
      }
    }
    const outer = spanStyleOf({ ...state, spans: spans2 });
    if (wantedStyle !== outer) {
      const span = spans2[spans2.length - 1];
      if (span && span.end === inner.from && doc.startsWith(SPAN_CLOSE, inner.to)) {
        cuts.push({ from: span.at, to: span.end, text: "" });
        if (wantedStyle) open.push(`<span data-min-director="1" style="${wantedStyle}">`);
        else tail = inner.to + SPAN_CLOSE.length;
      } else if (wantedStyle) {
        open.push(`<span data-min-director="1" style="${wantedStyle}">`);
        close.unshift(SPAN_CLOSE);
      } else if (span) {
        if (doc.startsWith(SPAN_CLOSE, inner.to))
          tail = inner.to + SPAN_CLOSE.length;
        else close.push(doc.slice(span.at, span.end));
        if (span.end === inner.from)
          cuts.push({ from: span.at, to: span.end, text: "" });
        else open.unshift(SPAN_CLOSE);
      }
    }
    changes.push(...cuts);
    for (const [at, markers] of outside) changes.push({ from: at, to: at, text: markers.join("") });
    if (open.length || head > inner.from)
      changes.push({ from: inner.from, to: head, text: open.join("") });
    if (close.length || tail > inner.to)
      changes.push({ from: inner.to, to: tail, text: close.join("") });
  }
  return { changes: merge(order(changes)) };
}
function merge(changes) {
  const out = [];
  for (const change of changes) {
    const last = out[out.length - 1];
    if (last && last.to === change.from)
      out[out.length - 1] = {
        from: last.from,
        to: change.to,
        text: last.text + change.text
      };
    else out.push(change);
  }
  return out;
}

// vendor/min-director-canvas/src/format-brush.ts
var fence = /^\s*(?:```|~~~)/;
var blockStart = /^([ \t]*)((?:>[ \t]*)*(?:#{1,6}[ \t]+|[-+*][ \t]+\[[ xX]\][ \t]+|[-+*][ \t]+|\d+[.)][ \t]+)?)/;
function readLine(text) {
  var _a;
  const { layout } = splitStyledLine(text);
  const bodyStart = layout ? text.indexOf(">") + 1 : 0;
  const bodyEnd = layout ? text.length - "</span>".length : text.length;
  const lead = blockStart.exec(text.slice(bodyStart, bodyEnd));
  const start = bodyStart + lead[0].length;
  return { indent: lead[1], prefix: (_a = lead[2]) != null ? _a : "", layout, start, end: bodyEnd, body: text.slice(start, bodyEnd) };
}
function isTableCell(view) {
  return Boolean(view.dom.closest(".cm-table-widget"));
}
function captureBrush(view) {
  const { doc, selection: { main } } = view.state;
  if (main.empty) return;
  for (const line of selectedLines(doc, main.from, main.to)) {
    if (fence.test(line.text) || inFencedCode(doc.sliceString(0, line.from))) continue;
    const part = readLine(line.text);
    const from = Math.max(0, main.from - line.from - part.start);
    const to = Math.min(part.body.length, main.to - line.from - part.start);
    if (from >= to) continue;
    const value = part.body.slice(from, to);
    if (!value.trim()) continue;
    const prefix = part.prefix.replace(/\[[xX]\]/, "[ ]");
    return {
      inline: captureFormat(part.body, { from: from + value.length - value.trimStart().length, to }),
      paragraph: isTableCell(view) ? void 0 : { prefix, alignment: part.layout }
    };
  }
}
function applyBrush(view, format) {
  var _a, _b, _c;
  const { doc, selection: { main } } = view.state;
  if (main.empty || view.state.readOnly) return false;
  const paragraph = isTableCell(view) ? void 0 : format.paragraph;
  const tables = findCardMarkdownTables(doc.toString());
  const edits = [];
  for (const line of selectedLines(doc, main.from, main.to)) {
    if (tables.some((table) => line.number - 1 >= table.start && line.number - 1 <= table.end) || fence.test(line.text) || inFencedCode(doc.sliceString(0, line.from))) continue;
    const part = readLine(line.text);
    let from = Math.max(0, main.from - line.from - part.start);
    let to = Math.min(part.body.length, main.to - line.from - part.start);
    if (from >= to) continue;
    const value = part.body.slice(from, to);
    if (!value.trim()) continue;
    from += value.length - value.trimStart().length;
    to -= value.length - value.trimEnd().length;
    const plan = paintFormat(part.body, [{ from, to }], format.inline);
    const changes = import_state.ChangeSet.of(plan.changes.map((change) => ({
      from: change.from,
      to: change.to,
      insert: change.text
    })), part.body.length);
    const newBody = changes.apply(import_state.Text.of([part.body])).toString();
    const targetTaskState = (_b = (_a = /\[[ xX]\]/.exec(part.prefix)) == null ? void 0 : _a[0]) != null ? _b : "[ ]";
    const prefix = part.indent + ((_c = paragraph == null ? void 0 : paragraph.prefix.replace("[ ]", targetTaskState)) != null ? _c : part.prefix);
    const layout = paragraph ? paragraph.alignment : part.layout;
    const text = prefix + newBody;
    const insert = alignedMarkup(text, layout);
    if (insert === line.text) continue;
    const offset = prefix.length + (layout ? insert.length - text.length - "</span>".length : 0);
    edits.push({
      from: line.from,
      to: line.to,
      insert,
      start: offset + changes.mapPos(from, 1),
      end: offset + changes.mapPos(to, -1)
    });
  }
  if (!edits.length) return false;
  applyEdits(view, edits);
  return true;
}

// vendor/min-director-canvas/src/on2od-icons.ts
var import_obsidian28 = require("obsidian");
var icons = {
  bold: '<g transform="scale(4.1666667)" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4h8a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z"/><path d="M6 12h9a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z"/></g>',
  italic: '<g transform="scale(4.1666667)" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="4" x2="10" y2="4"/><line x1="14" y1="20" x2="5" y2="20"/><line x1="15" y1="4" x2="9" y2="20"/></g>',
  underline: '<g transform="scale(4.1666667)" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3v7a6 6 0 0 0 6 6 6 6 0 0 0 6-6V3"/><line x1="4" y1="21" x2="20" y2="21"/></g>',
  strikethrough: '<g transform="scale(4.1666667)" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4H9a3 3 0 0 0-2.83 4"/><path d="M14 12a4 4 0 0 1 0 8H6"/><line x1="4" y1="12" x2="20" y2="12"/></g>',
  bullet: '<g transform="scale(4.1666667)" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="4" cy="6" r="1.5" fill="currentColor"/><circle cx="4" cy="12" r="1.5" fill="currentColor"/><circle cx="4" cy="18" r="1.5" fill="currentColor"/></g>',
  ordered: '<g transform="scale(4.1666667)" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="10" y1="6" x2="21" y2="6"/><line x1="10" y1="12" x2="21" y2="12"/><line x1="10" y1="18" x2="21" y2="18"/><path d="M4 10V4h1"/><path d="M3 18h3.5a1.5 1.5 0 0 0 0-3H5a1 1 0 0 1 0-2h1.5"/></g>',
  task: '<g transform="scale(4.1666667)" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="3"/><polyline points="9 12 11.5 14.5 16 9"/></g>',
  highlight: '<g transform="scale(4.1666667)" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 11-6 6v3h3l6-6"/><path d="m22 7-4.5-4.5a2.12 2.12 0 0 0-3 0L10.5 6.5l7 7L21.5 9.5a2.12 2.12 0 0 0 0-3Z"/><line x1="14" y1="21" x2="20" y2="21"/></g>',
  star: '<g transform="scale(4.1666667)" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></g>'
};
function toggleStar(view) {
  const { doc, selection: { main } } = view.state;
  if (main.empty || view.state.readOnly) return;
  const edits = [];
  const lines = selectedLines(doc, main.from, main.to);
  for (const line of lines) {
    if (lines.length > 1 && !line.text.trim()) continue;
    const part = readLine(line.text);
    const hasStar = part.body.includes("\u2605");
    const newBody = hasStar ? part.body.replace(/\u2605[ \t]?/g, "") : "\u2605 " + part.body;
    const insert = alignedMarkup(part.indent + part.prefix + newBody, part.layout);
    if (insert !== line.text) edits.push({ from: line.from, to: line.to, insert });
  }
  if (edits.length) applyEdits(view, edits);
}
function on2odIcon(id, fallback) {
  return Object.prototype.hasOwnProperty.call(icons, id) ? "ce-on2od-" + id : fallback;
}
function registerOn2OdIcons() {
  const entries = Object.entries(icons);
  for (const [id, svg] of entries) (0, import_obsidian28.addIcon)("ce-on2od-" + id, svg);
  return () => {
    for (const [id] of entries) (0, import_obsidian28.removeIcon)("ce-on2od-" + id);
  };
}

// vendor/min-director-canvas/src/toolbar.ts
var sizes = [8, 9, 9.5, 10, 10.5, 11, 11.5, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72];
var commonFonts = [
  ["Microsoft YaHei", t3("\u5FAE\u8F6F\u96C5\u9ED1", "Microsoft YaHei")],
  ["DengXian", t3("\u7B49\u7EBF", "DengXian")],
  ["SimSun", t3("\u5B8B\u4F53", "SimSun")],
  ["SimHei", t3("\u9ED1\u4F53", "SimHei")],
  ["KaiTi", t3("\u6977\u4F53", "KaiTi")],
  ["FangSong", t3("\u4EFF\u5B8B", "FangSong")],
  ["Calibri", "Calibri"],
  ["Aptos", "Aptos"],
  ["Arial", "Arial"],
  ["Segoe UI", "Segoe UI"],
  ["Tahoma", "Tahoma"],
  ["Verdana", "Verdana"],
  ["Times New Roman", "Times New Roman"],
  ["Consolas", "Consolas"]
];
var diagramFonts = [
  ["CE-Diagram-Mono", t3("\u7ED3\u6784\u56FE\u7B49\u5BBD (\u63A8\u8350)", "Diagram Mono")],
  ["Sarasa Mono SC", t3("\u66F4\u7EB1\u9ED1\u4F53\u7B49\u5BBD", "Sarasa Mono SC")],
  ["Maple Mono CN", "Maple Mono CN"],
  ["Consolas", "Consolas"],
  ["Courier New", "Courier New"],
  ["NSimSun", t3("\u65B0\u5B8B\u4F53", "NSimSun")]
];
var allKnownFonts = [...commonFonts, ...diagramFonts];
function isDiagramLayoutView(view) {
  var _a;
  return Boolean((_a = view == null ? void 0 : view.dom) == null ? void 0 : _a.closest(".canvas-node.ce-card-diagram-layout"));
}
function fontName(value) {
  var _a, _b;
  const first = value.split(",")[0].trim().replace(/^(['"])(.*)\1$/, "$2");
  return (_b = (_a = allKnownFonts.find(
    ([family, label]) => [family, label].some((candidate) => candidate.toLowerCase() === first.toLowerCase())
  )) == null ? void 0 : _a[0]) != null ? _b : first;
}
function pointValue(value) {
  const number = parseFloat(value);
  if (!Number.isFinite(number)) return "";
  return String(Math.round((value.endsWith("px") ? number * 0.75 : number) * 100) / 100);
}
var toolbarNames = {
  paragraph: t3("\u6B63\u6587", "Body text"),
  h1: t3("\u4E00\u7EA7\u6807\u9898", "Heading 1"),
  h2: t3("\u4E8C\u7EA7\u6807\u9898", "Heading 2"),
  h3: t3("\u4E09\u7EA7\u6807\u9898", "Heading 3"),
  code: t3("\u4EE3\u7801\u5757", "Code block")
};
function canvasSurface(view) {
  var _a;
  const doc = view.dom.ownerDocument;
  const frame = (_a = doc.defaultView) == null ? void 0 : _a.frameElement;
  const anchor = frame != null ? frame : view.dom;
  const card = anchor.closest(".canvas-node");
  const canvas = card == null ? void 0 : card.closest(".canvas-wrapper");
  if (!card || !canvas) return;
  return { card, canvas, doc: card.ownerDocument, frame };
}
function screenPoint(point, frame) {
  if (!frame) return point;
  const r = frame.getBoundingClientRect();
  const sx = r.width / (frame.offsetWidth || 1), sy = r.height / (frame.offsetHeight || 1);
  return {
    left: r.left + (frame.clientLeft + point.left) * sx,
    right: r.left + (frame.clientLeft + point.right) * sx,
    top: r.top + (frame.clientTop + point.top) * sy,
    bottom: r.top + (frame.clientTop + point.bottom) * sy
  };
}
function button(doc, className, label) {
  const el = doc.createElement("button");
  el.type = "button";
  el.className = className;
  el.setAttribute("aria-label", label);
  return el;
}
var SelectionToolbar = class {
  constructor(doc, visibility, getPalettes, editPalette, recentColour) {
    this.doc = doc;
    this.getPalettes = getPalettes;
    this.editPalette = editPalette;
    this.recentColour = recentColour;
    this.controllers = new AbortController();
    this.blockButtons = [];
    this.buttons = /* @__PURE__ */ new Map();
    this.typographyFields = /* @__PURE__ */ new Map();
    this.statusButtons = /* @__PURE__ */ new Map();
    this.quickColourButtons = /* @__PURE__ */ new Map();
    this.hasVisibleButtons = true;
    this.job = 0;
    this.win = doc.defaultView;
    this.el = doc.createElement("div");
    this.el.className = "mdc-format-bar";
    this.el.setAttribute("role", "toolbar");
    this.el.setAttribute("aria-label", t3("\u767D\u677F\u6587\u5B57\u683C\u5F0F", "Canvas text formatting"));
    this.el.hidden = true;
    this.typographyRow = this.el.createDiv({ cls: "mdc-fb-row mdc-fb-typography-row" });
    this.formatRow = this.el.createDiv({ cls: "mdc-fb-row mdc-fb-format-row" });
    doc.body.appendChild(this.el);
    this.preventSelectionLoss(this.el);
    this.build();
    this.setVisibility(visibility);
    const { signal } = this.controllers;
    doc.addEventListener("pointerdown", (e) => {
      var _a;
      const target = e.target;
      if (target && (this.el.contains(target) || ((_a = this.popup) == null ? void 0 : _a.contains(target)))) return;
      this.closePopup();
    }, { capture: true, signal });
    doc.addEventListener("keydown", (event) => {
      if (event.key === "Escape") this.clearBrush();
    }, { capture: true, signal });
    doc.addEventListener("scroll", () => this.requestPosition(), { capture: true, passive: true, signal });
    this.win.addEventListener("resize", () => this.requestPosition(), { signal });
    this.win.addEventListener("blur", () => {
      if (this.doc.hasFocus()) return;
      this.requestPosition();
    }, { signal });
  }
  preventSelectionLoss(el) {
    el.addEventListener("mousedown", (e) => {
      if (!e.target.closest("input")) e.preventDefault();
    });
    el.addEventListener("pointerdown", (e) => e.stopPropagation());
  }
  run(action) {
    var _a;
    const view = this.active;
    const tableSel = view ? getActiveTableCellSelection(view, true) : null;
    if (!view || view.state.readOnly || (view.state.selection.main.empty && !tableSel) || !((_a = canvasSurface(view)) == null ? void 0 : _a.card.classList.contains("is-editing"))) return;
    action(view);
    this.closePopup();
    if (!tableSel) view.focus();
    this.update(view);
  }
  addButton(id, icon, click, block = false, row = this.formatRow) {
    const label = toolbarButtonLabels[id];
    const b = button(this.doc, "mdc-fb-btn", label);
    (0, import_obsidian29.setIcon)(b, on2odIcon(id, icon));
    (0, import_obsidian29.setTooltip)(b, label, { placement: "top" });
    b.addEventListener("click", () => click(b));
    if (block) this.blockButtons.push(b);
    this.buttons.set(id, b);
    row.appendChild(b);
    return b;
  }
  sep(row = this.formatRow) {
    const el = this.doc.createElement("span");
    el.className = "mdc-fb-sep";
    el.setAttribute("aria-hidden", "true");
    row.appendChild(el);
  }
  addQuickColourButton(id, kind, icon, tooltip) {
    const button2 = this.addButton(id, icon, () => this.run((view) => styleSelection(view, kind, this.recentColour.get(kind))));
    button2.classList.add("mdc-fb-quick-colour");
    (0, import_obsidian29.setTooltip)(button2, tooltip, { placement: "top" });
    button2.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.openColors(button2, kind);
    });
    this.quickColourButtons.set(kind, button2);
    this.statusButtons.set(button2, kind);
  }
  build() {
    this.addTypographyField("font");
    this.addTypographyField("size");
    this.sep(this.typographyRow);
    const style = this.styleLabel = button(this.doc, "mdc-fb-select", toolbarButtonLabels.style);
    style.textContent = toolbarNames.paragraph;
    this.typographyRow.appendChild(style);
    this.blockButtons.push(style);
    this.buttons.set("style", style);
    style.addEventListener("click", () => this.openList(style, Object.entries(toolbarNames), this.active ? currentHeading(this.active) : "", (value) => {
      this.run((view) => setBlock(view, value));
    }));
    this.sep(this.typographyRow);
    this.addButton("alignLeft", "align-left", () => this.run((v) => setAlignment(v, "left")), true, this.typographyRow);
    this.addButton("alignCenter", "align-center", () => this.run((v) => setAlignment(v, "center")), true, this.typographyRow);
    this.addButton("alignRight", "align-right", () => this.run((v) => setAlignment(v, "right")), true, this.typographyRow);
    this.statusButtons.set(this.addButton("bold", "bold", () => this.run((v) => toggleEmphasis(v, "bold"))), "font-weight");
    this.statusButtons.set(this.addButton("italic", "italic", () => this.run((v) => toggleEmphasis(v, "italic"))), "font-style");
    const underline = this.addButton("underline", "underline", () => this.run(toggleUnderline));
    this.statusButtons.set(underline, "text-decoration");
    this.addButton("strikethrough", "strikethrough", () => this.run((v) => toggleEmphasis(v, "strikethrough")));
    this.addButton("bullet", "list", () => this.run((v) => setBlock(v, "bullet")), true);
    this.addButton("ordered", "list-ordered", () => this.run((v) => setBlock(v, "ordered")), true);
    this.addButton("task", "list-checks", () => this.run((v) => setBlock(v, "task")), true);
    this.addQuickColourButton(
      "highlight",
      "background-color",
      "highlighter",
      t3("\u5DE6\u952E\u5E94\u7528\u6700\u8FD1\u7684\u9AD8\u4EAE\u989C\u8272\uFF0C\u53F3\u952E\u9009\u8272", "Click to apply the last highlight colour. Right-click to choose a colour.")
    );
    this.addButton("code", "code", () => this.run((v) => wrapSelection(v, String.fromCharCode(96))));
    this.addQuickColourButton(
      "color",
      "color",
      "palette",
      t3("\u5DE6\u952E\u5E94\u7528\u6700\u8FD1\u7684\u6587\u5B57\u989C\u8272\uFF0C\u53F3\u952E\u9009\u8272", "Click to apply the last text colour. Right-click to choose a colour.")
    );
    this.addButton("quote", "quote", () => this.run((v) => setBlock(v, "quote")), true);
    this.sep();
    this.addButton("link", "link", (b) => this.openLink(b));
    this.brushButton = this.addButton("brush", "paintbrush", () => this.toggleBrush());
    this.addButton("star", "star", () => this.run((v) => toggleStar(v)), true);
    this.addButton("clear", "remove-formatting", () => this.run((v) => styleSelection(v)));
  }
  clearBrush() {
    this.brush = void 0;
    this.brushButton.classList.remove("is-active");
    this.brushButton.setAttribute("aria-pressed", "false");
  }
  toggleBrush() {
    if (this.brush) {
      this.clearBrush();
      return;
    }
    const view = this.active;
    const format = view && captureBrush(view);
    if (!view || !format) return;
    const { from, to } = view.state.selection.main;
    this.brush = { format, source: view, from, to };
    this.brushButton.classList.add("is-active");
    this.brushButton.setAttribute("aria-pressed", "true");
  }
  addTypographyField(kind) {
    const label = toolbarButtonLabels[kind];
    const field = this.doc.createElement("div");
    field.className = "mdc-fb-combo is-" + kind;
    const input = this.doc.createElement("input");
    input.type = "text";
    input.autocomplete = "off";
    input.spellcheck = false;
    input.setAttribute("aria-label", label);
    if (kind === "size") input.inputMode = "decimal";
    const trigger = button(this.doc, "mdc-fb-combo-toggle", t3("\u5C55\u5F00", "Show") + " " + label);
    (0, import_obsidian29.setIcon)(trigger, "chevron-down");
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-haspopup", "listbox");
    field.append(input, trigger);
    this.typographyRow.appendChild(field);
    this.buttons.set(kind, field);
    this.typographyFields.set(kind, { input, trigger, current: "" });
    trigger.addEventListener("click", () => {
      if (this.popupAnchor === field) this.closePopup();
      else this.openTypographyList(kind, field);
    });
    input.addEventListener("focus", () => input.select());
    input.addEventListener("input", () => input.setCustomValidity(""));
    input.addEventListener("keydown", (event) => {
      var _a, _b, _c, _d;
      if (event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        if (!this.applyTypography(kind, input.value)) {
          input.setCustomValidity(kind === "size" ? t3("\u8BF7\u8F93\u5165 1 \u81F3 200 \u78C5\uFF0C\u4F8B\u5982 11 \u6216 10.5\u3002", "Enter a size from 1 to 200 pt, such as 11 or 10.5.") : t3("\u8BF7\u8F93\u5165\u6709\u6548\u7684\u5B57\u4F53\u540D\u79F0\u3002", "Enter a valid font name."));
          input.reportValidity();
        }
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        event.stopPropagation();
        this.openTypographyList(kind, field);
        const option = (_c = (_a = this.popup) == null ? void 0 : _a.querySelector(".is-active")) != null ? _c : (_b = this.popup) == null ? void 0 : _b.querySelector('[role="option"]');
        option == null ? void 0 : option.focus();
      } else if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        this.closePopup();
        (_d = this.active) == null ? void 0 : _d.focus();
      }
    });
  }
  applyTypography(kind, input) {
    if (kind === "font" && isDiagramLayoutView(this.active)) return false;
    const property = kind === "font" ? "font-family" : "font-size";
    const raw = input.trim();
    const value = kind === "font" ? formatFontFamily(fontName(raw)) : formatPointSize(raw);
    if (raw && !value) return false;
    this.run((view) => styleSelection(view, property, value));
    return true;
  }
  openTypographyList(kind, anchor) {
    if (kind === "font" && isDiagramLayoutView(this.active)) return;
    const field = this.typographyFields.get(kind);
    if (!field) return;
    const { current, trigger } = field;
    const fontList = isDiagramLayoutView(this.active) ? diagramFonts : commonFonts;
    const options = kind === "font" ? fontList.map(([value, label]) => [value, label]) : sizes.map((value) => [String(value), String(value)]);
    if (current && !options.some(([value]) => value === current)) options.unshift([current, current]);
    options.unshift(["", t3("\u6062\u590D\u9ED8\u8BA4", "Restore default")]);
    const popup = this.openPopup(anchor, "is-list is-typography");
    popup.setAttribute("role", "listbox");
    popup.setAttribute("aria-label", toolbarButtonLabels[kind]);
    trigger.setAttribute("aria-expanded", "true");
    let selected;
    for (const [value, label] of options) {
      const active = value === current;
      const item = button(this.doc, "mdc-fb-item" + (active ? " is-active" : ""), label);
      item.textContent = label;
      item.setAttribute("role", "option");
      item.setAttribute("aria-selected", String(active));
      item.addEventListener("click", () => this.applyTypography(kind, value));
      popup.appendChild(item);
      if (active) selected = item;
    }
    this.positionPopup();
    selected == null ? void 0 : selected.scrollIntoView({ block: "nearest" });
  }
  updateTypographyFields(view, styles) {
    var _a, _b, _c, _d, _e, _f, _g;
    const { node } = view.domAtPos(view.state.selection.main.from);
    const sample = node.nodeType === 1 ? node : node.parentElement;
    const computed = (_a = view.dom.ownerDocument.defaultView) == null ? void 0 : _a.getComputedStyle(sample != null ? sample : view.contentDOM);
    const values = {
      font: fontName((_c = (_b = styles["font-family"]) != null ? _b : computed == null ? void 0 : computed.fontFamily) != null ? _c : ""),
      size: pointValue((_e = (_d = styles["font-size"]) != null ? _d : computed == null ? void 0 : computed.fontSize) != null ? _e : "")
    };
    for (const [kind, field] of this.typographyFields) {
      field.current = values[kind];
      if (this.doc.activeElement === field.input) continue;
      field.input.value = kind === "font" ? (_g = (_f = allKnownFonts.find(([value]) => value === field.current)) == null ? void 0 : _f[1]) != null ? _g : field.current : field.current;
      field.input.setCustomValidity("");
    }
  }
  setVisibility(visibility) {
    var _a;
    this.baseVisibility = visibility;
    for (const [id, button2] of this.buttons) button2.hidden = visibility[id] === false;
    for (const row of [this.typographyRow, this.formatRow]) {
      let seenButton = false;
      let separator;
      for (const child of Array.from(row.children)) {
        if (child.classList.contains("mdc-fb-sep")) {
          child.hidden = true;
          separator = child;
        } else if (!child.hidden) {
          if (seenButton && separator) separator.hidden = false;
          seenButton = true;
          separator = void 0;
        }
      }
      row.hidden = !seenButton;
    }
    if (this.brushButton.hidden) this.clearBrush();
    this.hasVisibleButtons = !this.typographyRow.hidden || !this.formatRow.hidden;
    if ((_a = this.popupAnchor) == null ? void 0 : _a.hidden) this.closePopup();
    if (!this.hasVisibleButtons && this.active) this.hide(this.active);
    else this.requestPosition();
  }
  update(view, selectionFinished = false) {
    var _a, _b, _c, _d, _e;
    const surface = canvasSurface(view);
    const retainsFocus = this.active === view && (this.el.contains(this.doc.activeElement) || !!((_a = this.popup) == null ? void 0 : _a.contains(this.doc.activeElement)));
    const tableSel = view.state.selection.main.empty ? getActiveTableCellSelection(view) : null;
    const hasEditorFocus = view.hasFocus || retainsFocus || (!!tableSel && (view.dom.contains(this.doc.activeElement) || this.doc.activeElement === this.doc.body));
    if (!this.hasVisibleButtons || !surface || surface.doc !== this.doc || !surface.card.classList.contains("is-editing") || surface.canvas.classList.contains("mod-readonly") || view.state.readOnly || (view.state.selection.main.empty && !tableSel) || !hasEditorFocus) {
      this.hide(view);
      return;
    }
    if (this.active && this.active !== view) this.closePopup();
    this.active = view;
    const { from, to } = view.state.selection.main;
    const brush = this.brush;
    if (selectionFinished && brush && (view !== brush.source || from !== brush.from || to !== brush.to)) {
      this.clearBrush();
      this.run((target) => {
        applyBrush(target, brush.format);
      });
      return;
    }
    const nestedCell = !!view.dom.closest(".cm-table-widget") || !!tableSel;
    for (const b of this.blockButtons) b.disabled = nestedCell;
    const fontBtn = this.buttons.get("font");
    if (fontBtn) {
      const inDiagram = isDiagramLayoutView(view);
      const baseHidden = (this.baseVisibility && this.baseVisibility.font === false);
      fontBtn.hidden = inDiagram || baseHidden;
      let seenBtn = false;
      let sep;
      for (const child of Array.from(this.typographyRow.children)) {
        if (child.classList.contains("mdc-fb-sep")) {
          child.hidden = true;
          sep = child;
        } else if (!child.hidden) {
          if (seenBtn && sep) sep.hidden = false;
          seenBtn = true;
          sep = void 0;
        }
      }
      this.typographyRow.hidden = !seenBtn;
    }
    this.styleLabel.textContent = (_b = toolbarNames[currentHeading(view)]) != null ? _b : toolbarNames.paragraph;
    const styles = selectedStyles(view);
    for (const [kind, button2] of this.quickColourButtons) {
      const colour = this.recentColour.get(kind);
      button2.style.setProperty("--mdc-quick-colour", colour);
      button2.style.setProperty("--mdc-quick-colour-icon", toolbarColourIcon(colour));
    }
    this.updateTypographyFields(view, styles);
    for (const [b, key] of this.statusButtons) {
      const pressed = key === "text-decoration" ? !!((_c = styles[key]) == null ? void 0 : _c.split(" ").includes("underline")) : !!styles[key];
      b.classList.toggle("is-active", pressed);
      b.setAttribute("aria-pressed", String(pressed));
    }
    this.el.hidden = false;
    const viewport = surface.card.closest(".canvas");
    if (viewport && this.viewport !== viewport) {
      (_d = this.observer) == null ? void 0 : _d.disconnect();
      this.viewport = viewport;
      const NativeObserver = (_e = this.doc.defaultView) == null ? void 0 : _e.MutationObserver;
      if (NativeObserver) {
        this.observer = new NativeObserver(() => this.requestPosition());
        this.observer.observe(viewport, { attributes: true, attributeFilter: ["style"] });
      }
    }
    this.position();
  }
  requestPosition() {
    if (!this.active || this.job) return;
    this.job = this.win.requestAnimationFrame(() => {
      this.job = 0;
      if (this.active) this.update(this.active);
    });
  }
  position() {
    const view = this.active;
    if (!view) return;
    const surface = canvasSurface(view);
    if (!surface) return this.hide(view);
    const { from, to } = view.state.selection.main;
    let low, high;
    if (from === to) {
      const tableSel = getActiveTableCellSelection(view);
      if (!tableSel) return this.hide(view);
      low = high = screenPoint(tableSel.rect, surface.frame);
    } else {
      const a = view.coordsAtPos(from, 1), b = view.coordsAtPos(to, -1);
      if (!a && !b) return this.hide(view);
      low = screenPoint(a != null ? a : b, surface.frame);
      high = screenPoint(b != null ? b : a, surface.frame);
    }
    const top = Math.min(low.top, high.top), bottom = Math.max(low.bottom, high.bottom);
    const area = surface.canvas.getBoundingClientRect();
    if (bottom < area.top || top > area.bottom) return this.hide(view);
    const bar = this.el.getBoundingClientRect();
    let y = top - bar.height - 10;
    if (y < Math.max(4, area.top + 4)) y = bottom + 10;
    const left = Math.min(low.left, high.left), right = Math.max(low.right, high.right);
    const x = (left + right - bar.width) / 2;
    this.el.style.left = Math.max(4, Math.min(x, this.win.innerWidth - bar.width - 4)) + "px";
    this.el.style.top = Math.max(4, Math.min(y, this.win.innerHeight - bar.height - 4)) + "px";
    this.positionPopup();
  }
  hide(view) {
    var _a;
    if (this.active !== view) return;
    if (view) activeTableSelections.delete(view);
    this.active = void 0;
    this.el.hidden = true;
    this.closePopup();
    (_a = this.observer) == null ? void 0 : _a.disconnect();
    this.viewport = void 0;
  }
  destroy() {
    var _a;
    if (this.job) this.win.cancelAnimationFrame(this.job);
    this.closePopup();
    this.controllers.abort();
    (_a = this.observer) == null ? void 0 : _a.disconnect();
    this.el.remove();
  }
  closePopup() {
    var _a, _b, _c;
    (_b = (_a = this.popupAnchor) == null ? void 0 : _a.querySelector(".mdc-fb-combo-toggle")) == null ? void 0 : _b.setAttribute("aria-expanded", "false");
    (_c = this.popup) == null ? void 0 : _c.remove();
    this.popup = void 0;
    this.popupAnchor = void 0;
  }
  positionPopup() {
    if (!this.popup || !this.popupAnchor) return;
    const p = this.popup.getBoundingClientRect(), r = this.popupAnchor.getBoundingClientRect();
    this.popup.style.left = Math.max(4, Math.min(r.left, this.win.innerWidth - p.width - 4)) + "px";
    const y = r.bottom + 6 + p.height > this.win.innerHeight ? r.top - p.height - 6 : r.bottom + 6;
    this.popup.style.top = Math.max(4, y) + "px";
  }
  openPopup(anchor, variant) {
    this.closePopup();
    const p = this.doc.createElement("div");
    p.className = "mdc-fb-popup " + variant;
    this.preventSelectionLoss(p);
    p.addEventListener("keydown", (e) => {
      var _a;
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      this.closePopup();
      (_a = this.active) == null ? void 0 : _a.focus();
    });
    this.doc.body.appendChild(p);
    this.popup = p;
    this.popupAnchor = anchor;
    return p;
  }
  openList(anchor, options, current, choose) {
    const popup = this.openPopup(anchor, "is-list");
    for (const [value, label] of options) {
      const el = button(this.doc, "mdc-fb-item" + (value === current ? " is-active" : ""), label);
      el.textContent = label;
      el.addEventListener("click", () => choose(value));
      popup.appendChild(el);
    }
    this.positionPopup();
  }
  openColors(anchor, kind) {
    var _a;
    const popup = this.openPopup(anchor, "is-colors");
    const apply2 = (value) => this.run((view) => {
      styleSelection(view, kind, value);
      if (value) this.recentColour.remember(kind, value);
    });
    const current = parseToolbarColour(this.active ? (_a = selectedStyles(this.active)[kind]) != null ? _a : "" : "");
    const none2 = button(this.doc, "mdc-fb-swatch is-none", t3("\u8FD8\u539F\u9ED8\u8BA4", "Reset colour"));
    none2.addEventListener("click", () => apply2());
    popup.appendChild(none2);
    for (const color of this.getPalettes()[kind]) {
      const el = button(this.doc, "mdc-fb-swatch", color);
      el.title = color;
      el.style.backgroundColor = color;
      el.setAttribute("aria-pressed", String(color === current));
      el.addEventListener("click", () => apply2(color));
      popup.appendChild(el);
    }
    const edit = button(this.doc, "mdc-fb-item mdc-fb-edit-palette", t3("\u7F16\u8F91\u8272\u677F", "Edit palette"));
    (0, import_obsidian29.setIcon)(edit, "settings-2");
    edit.createSpan({ text: t3("\u7F16\u8F91\u8272\u677F", "Edit palette") });
    edit.addEventListener("click", () => {
      this.closePopup();
      this.editPalette(kind);
    });
    popup.appendChild(edit);
    this.positionPopup();
  }
  openLink(anchor) {
    const popup = this.openPopup(anchor, "is-link");
    const input = this.doc.createElement("input");
    input.type = "url";
    input.placeholder = "https://\u2026";
    input.setAttribute("aria-label", t3("\u94FE\u63A5\u5730\u5740", "Link address"));
    const confirm = button(this.doc, "mdc-fb-item", t3("\u5E94\u7528\u94FE\u63A5", "Apply link"));
    confirm.textContent = t3("\u5E94\u7528", "Apply");
    const save = () => {
      const value = input.value.trim();
      if (!/^(?:https?:\/\/|mailto:|obsidian:\/\/)[^\s<>]+$/i.test(value)) {
        input.setCustomValidity(t3("\u8BF7\u8F93\u5165\u6709\u6548\u94FE\u63A5", "Enter a valid link"));
        input.reportValidity();
        return;
      }
      const dest = value.replace(/[()]/g, (c) => c === "(" ? "%28" : "%29");
      this.run((v) => wrapSelection(v, "[", "](" + dest + ")"));
    };
    confirm.addEventListener("click", save);
    input.addEventListener("input", () => input.setCustomValidity(""));
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        save();
      }
    });
    popup.append(input, confirm);
    this.positionPopup();
    input.focus();
  }
};

// vendor/min-director-canvas/src/list-markers.ts
var import_view2 = require("@codemirror/view");
var cardListTheme = import_view2.EditorView.baseTheme({
  ".mdc-list-marker": {
    display: "inline-block",
    marginInlineEnd: "0.45em",
    minInlineSize: "0.7em",
    textAlign: "center"
  },
  ".mdc-list-check > input": {
    margin: "0",
    verticalAlign: "-0.1em"
  },
  ".mdc-list-marker.mdc-list-check": {
    marginInlineEnd: "0",
    boxSizing: "border-box",
    inlineSize: "calc(var(--checkbox-size, 1em) + 0.45em)",
    textAlign: "start"
  },
  ".cm-line:has(.mdc-list-check)": {
    paddingInlineStart: "var(--mdc-task-indent, calc(var(--checkbox-size, 1em) + 0.45em)) !important",
    textIndent: "calc(-1 * var(--mdc-task-indent, calc(var(--checkbox-size, 1em) + 0.45em))) !important"
  }
});
var setTaskIndents = import_state2.StateEffect.define();
var taskIndentField = import_state2.StateField.define({
  create() {
    return import_view2.Decoration.none;
  },
  update(decorations, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setTaskIndents)) return effect.value;
    }
    if (tr.docChanged) return decorations.map(tr.changes);
    return decorations;
  },
  provide: (field) => import_view2.EditorView.decorations.from(field)
});
var taskIndentMeasure = {};
function measureTaskIndents(view) {
  view.requestMeasure({
    key: taskIndentMeasure,
    read() {
      const win = view.dom.ownerDocument.defaultView;
      if (!win) return [];
      const indents = [];
      const seenLines = /* @__PURE__ */ new Set();
      for (const marker of Array.from(view.contentDOM.querySelectorAll(".mdc-list-check"))) {
        const line = marker.closest(".cm-line");
        if (!(line == null ? void 0 : line.offsetWidth)) continue;
        const lineRect = line.getBoundingClientRect();
        const markerRect = marker.getBoundingClientRect();
        if (!lineRect.width || !markerRect.width) continue;
        const isRtl = win.getComputedStyle(line).direction === "rtl";
        const scaleX = line.offsetWidth / lineRect.width;
        const prefix = (isRtl ? lineRect.right - markerRect.right : markerRect.left - lineRect.left) * scaleX;
        const end = isRtl ? lineRect.right - markerRect.left : markerRect.right - lineRect.left;
        const width = end * scaleX;
        const markerInline = parseFloat(win.getComputedStyle(marker).inlineSize) || 0;
        if (prefix <= 0.5 && (!markerInline || Math.abs(width - markerInline) <= 0.5)) continue;
        if (width > 0) {
          let lineFrom = -1;
          try {
            lineFrom = view.state.doc.lineAt(view.posAtDOM(line, 0)).from;
          } catch (e) {}
          if (lineFrom < 0 || seenLines.has(lineFrom)) continue;
          seenLines.add(lineFrom);
          const snapped = (Math.round(width * 20) / 20).toFixed(2).replace(/\.?0+$/, "");
          indents.push({ from: lineFrom, value: snapped + "px" });
        }
      }
      return indents;
    },
    write(indents) {
      for (const marker of Array.from(view.contentDOM.querySelectorAll(".mdc-list-check"))) {
        const line = marker.closest(".cm-line");
        if (line && line.style.getPropertyValue("--mdc-task-indent"))
          line.style.removeProperty("--mdc-task-indent");
      }
      const field = view.state.field(taskIndentField, false);
      if (!field) return;
      const cur = [];
      const iter = field.iter();
      while (iter.value) {
        cur.push(iter.from + ":" + iter.value.spec.attributes.style);
        iter.next();
      }
      const nxt = indents.map(({ from, value }) => from + ":--mdc-task-indent:" + value);
      if (cur.length === nxt.length && cur.every((v, i) => v === nxt[i])) return;
      const targetDoc = view.state.doc;
      const nextDecos = nxt.length ? import_view2.Decoration.set(indents.map(({ from, value }) => import_view2.Decoration.line({ attributes: { style: "--mdc-task-indent:" + value } }).range(from)), true) : import_view2.Decoration.none;
      queueMicrotask(() => {
        if (!view.dom.isConnected || view.state.doc !== targetDoc || !view.state.field(taskIndentField, false)) return;
        view.dispatch({ effects: setTaskIndents.of(nextDecos), userEvent: "set" });
      });
    }
  });
}
var listPrefix = /^([ \t]*(?:>[ \t]*)*)([-+*]|\d{1,9}[.)])(?:[ \t]+|$)/;
var taskPrefix = /^\[([^\]\r\n])\](?:[ \t]+|$)/;
var ListMarker = class extends import_view2.WidgetType {
  constructor(display, task = false) {
    super();
    this.display = display;
    this.task = task;
  }
  eq(other) {
    return this.display === other.display && this.task === other.task;
  }
  toDOM(view) {
    const doc = view.dom.ownerDocument;
    const marker = doc.createElement("span");
    marker.className = "mdc-list-marker";
    marker.contentEditable = "false";
    if (!this.task) {
      marker.textContent = this.display;
      marker.setAttribute("aria-hidden", "true");
      return marker;
    }
    marker.classList.add("mdc-list-check");
    const checkbox = marker.appendChild(doc.createElement("input"));
    checkbox.type = "checkbox";
    checkbox.tabIndex = -1;
    checkbox.className = "task-list-item-checkbox";
    checkbox.checked = this.display !== " ";
    checkbox.dataset.task = this.display;
    checkbox.setAttribute("aria-label", t3("\u5F85\u529E\u4E8B\u9879", "To-do item"));
    marker.addEventListener("mousedown", (event) => {
      if (event.button === 0) event.preventDefault();
    });
    checkbox.addEventListener("change", () => {
      var _a;
      const line = view.state.doc.lineAt(view.posAtDOM(marker));
      const prefix = listPrefix.exec(line.text);
      const task = prefix && taskPrefix.exec(line.text.slice(prefix[0].length));
      if (!prefix || !task || view.state.readOnly) {
        checkbox.checked = ((_a = task == null ? void 0 : task[1]) != null ? _a : this.display) !== " ";
        return;
      }
      const from = line.from + prefix[0].length + 1;
      view.dispatch({ changes: { from, to: from + 1, insert: task[1] === " " ? "x" : " " }, userEvent: "input" });
    });
    return marker;
  }
};
function listMarkerDecoration(line, listFrom, hasTask, number) {
  var _a;
  const prefix = listPrefix.exec(line.text);
  if (!prefix || line.from + prefix[1].length !== listFrom) return;
  const task = hasTask ? taskPrefix.exec(line.text.slice(prefix[0].length)) : null;
  const symbol = /^\d/.test(prefix[2]) ? number != null ? number : prefix[2].slice(0, -1) + "." : "\u2022";
  const widget = task ? new ListMarker(task[1], true) : new ListMarker(symbol);
  return import_view2.Decoration.replace({ widget, mdcTag: true }).range(listFrom, line.from + prefix[0].length + ((_a = task == null ? void 0 : task[0].length) != null ? _a : 0));
}

// vendor/min-director-canvas/src/main.ts
var splitSection = "min-director-split-card";
var star = "\u2605";
var starDecoration = import_view3.Decoration.mark({
  class: "mdc-card-star",
  attributes: { style: "color: #d18a00; text-shadow: 0 0 0.04em #995d00;" }
});
var hideMarker = import_view3.Decoration.replace({ mdcTag: true });
var listNumbersByDoc = /* @__PURE__ */ new WeakMap();
function formattingDecorations(view, hideMarkdown) {
  const ranges = [];
  const lists = [];
  const tags2 = [];
  const doc = view.state.doc;
  const tree = hideMarkdown ? (0, import_language3.syntaxTree)(view.state) : void 0;
  let previousLine = 0;
  for (const { from, to } of view.visibleRanges) {
    for (let number = Math.max(previousLine + 1, doc.lineAt(from).number); number <= doc.lineAt(to).number; number++) {
      previousLine = number;
      const line = doc.line(number);
      let listFrom;
      let hasTask = false;
      tree == null ? void 0 : tree.iterate({
        from: line.from,
        to: line.to,
        enter(node) {
          var _a, _b;
          if (node.from >= node.to || node.from < line.from || node.to > line.to) return;
          const tokens = node.name.split("_");
          if (tokens.some((token) => /^formatting-list(?:-|$)/.test(token))) listFrom != null ? listFrom : listFrom = node.from;
          if (tokens.includes("formatting-task")) hasTask = true;
          if (!tokens.some((token) => token === "formatting" || /^formatting-(?:strong|em|strikethrough|highlight|header)(?:-|$)/.test(token)) || tokens.some((token) => /^formatting-(?:list|task|code-block|math|hashtag)(?:-|$)/.test(token))) return;
          const mark = doc.sliceString(node.from, node.to);
          if (/^(?:[*_]{1,3}|~~|==)$/.test(mark)) ranges.push(hideMarker.range(node.from, node.to));
          else if (/^#{1,6}$/.test(mark) && line.text.slice(node.to - line.from).trim()) {
            const space2 = (_b = (_a = /^[ 	]+/.exec(line.text.slice(node.to - line.from))) == null ? void 0 : _a[0].length) != null ? _b : 0;
            ranges.push(hideMarker.range(node.from, node.to + space2));
          }
        }
      });
      if (listFrom !== void 0) {
        let number2;
        if (/^\d/.test(line.text.slice(listFrom - line.from))) {
          let numbers = listNumbersByDoc.get(doc);
          if (!numbers) {
            const source = doc.toString();
            numbers = cardListNumbers(source, parser.parse(source));
            listNumbersByDoc.set(doc, numbers);
          }
          number2 = numbers.get(listFrom);
        }
        const listMarker = listMarkerDecoration(line, listFrom, hasTask, number2);
        if (listMarker) lists.push(listMarker);
      }
      for (let index = line.text.indexOf(star); index !== -1; index = line.text.indexOf(star, index + 1)) {
        ranges.push(starDecoration.range(line.from + index, line.from + index + 1));
      }
      if (!line.text.includes("data-min-director")) continue;
      const { tags: spanTags, pieces, layout } = splitStyledLine(line.text);
      if (layout) ranges.push(import_view3.Decoration.line({ attributes: { style: "text-align:" + layout } }).range(line.from));
      for (const tag of spanTags) tags2.push(hideMarker.range(line.from + tag.from, line.from + tag.to));
      for (const piece of pieces) {
        const css = cssForStyles(piece.styles);
        if (css) ranges.push(import_view3.Decoration.mark({ attributes: { style: css }, class: "mdc-inline-style" }).range(line.from + piece.from, line.from + piece.to));
      }
      if (spanTags.length > 0) {
        const sortedTags = [...spanTags].sort((a, b) => a.from - b.from);
        const cleanChars = [];
        const cleanToLine = [];
        let scanPos = 0;
        for (const tag of sortedTags) {
          for (let idx = scanPos; idx < tag.from; idx++) {
            cleanChars.push(line.text[idx]);
            cleanToLine.push(idx);
          }
          scanPos = Math.max(scanPos, tag.to);
        }
        for (let idx = scanPos; idx < line.text.length; idx++) {
          cleanChars.push(line.text[idx]);
          cleanToLine.push(idx);
        }
        const cleanText = cleanChars.join("");
        if (cleanText.length > 0 && /[*_~`=]/.test(cleanText)) {
          const mapRange = (cFrom, cTo) => {
            if (cFrom < 0 || cTo <= cFrom || cTo - 1 >= cleanToLine.length) return null;
            return [line.from + cleanToLine[cFrom], line.from + cleanToLine[cTo - 1] + 1];
          };
          const overlapsStyled = (mFrom, mTo) => pieces.some((piece) => !piece.markup && mFrom < line.from + piece.to && mTo > line.from + piece.from);
          const cursorInRange = (mFrom, mTo) => view.hasFocus && view.state.selection.ranges.some((r) => r.from <= mTo && r.to >= mFrom);
          const codeSpans = [];
          const innerTree = parser.configure(Strikethrough).parse(cleanText);
          innerTree.iterate({
            enter(innerNode) {
              const name = innerNode.name;
              const mapped = mapRange(innerNode.from, innerNode.to);
              if (!mapped || !overlapsStyled(mapped[0], mapped[1])) return;
              const [mFrom, mTo] = mapped;
              if (name === "InlineCode") codeSpans.push([innerNode.from, innerNode.to]);
              const cls = name === "StrongEmphasis" ? "cm-strong" : name === "Emphasis" ? "cm-em" : name === "Strikethrough" ? "cm-strikethrough" : name === "InlineCode" ? "cm-inline-code" : "";
              if (cls) ranges.push(import_view3.Decoration.mark({ class: cls }).range(mFrom, mTo));
              if (hideMarkdown && (name === "EmphasisMark" || name === "StrikethroughMark" || name === "CodeMark")) {
                const parentNode = innerNode.node.parent;
                const pMapped = parentNode ? mapRange(parentNode.from, parentNode.to) : mapped;
                if (!pMapped || !cursorInRange(pMapped[0], pMapped[1])) {
                  ranges.push(hideMarker.range(mFrom, mTo));
                }
              }
            }
          });
          const hlRx = /==([^=\n]+?)==/g;
          let hlMatch;
          while ((hlMatch = hlRx.exec(cleanText)) !== null) {
            const hFrom = hlMatch.index;
            const hTo = hFrom + hlMatch[0].length;
            if (codeSpans.some(([cF, cT]) => hFrom < cT && hTo > cF)) continue;
            const mapped = mapRange(hFrom, hTo);
            if (!mapped || !overlapsStyled(mapped[0], mapped[1])) continue;
            ranges.push(import_view3.Decoration.mark({ class: "cm-highlight" }).range(mapped[0], mapped[1]));
            if (hideMarkdown && !cursorInRange(mapped[0], mapped[1])) {
              const openM = mapRange(hFrom, hFrom + 2);
              const closeM = mapRange(hTo - 2, hTo);
              if (openM) ranges.push(hideMarker.range(openM[0], openM[1]));
              if (closeM) ranges.push(hideMarker.range(closeM[0], closeM[1]));
            }
          }
        }
      }
    }
  }
  return { format: import_view3.Decoration.set(ranges, true), lists: import_view3.Decoration.set(lists, true), tags: import_view3.Decoration.set(tags2, true) };
}
var emptyFormatting = { format: import_view3.Decoration.none, lists: import_view3.Decoration.none, tags: import_view3.Decoration.none };
function ownedHtmlWidget(node) {
  const element = (node == null ? void 0 : node.nodeType) === 1 ? node : node == null ? void 0 : node.parentElement;
  const widget = element == null ? void 0 : element.closest(".cm-html-embed");
  return (widget == null ? void 0 : widget.querySelector('[data-min-director="1"], [data-min-director-align]')) ? widget : void 0;
}
function visualPosition(view, node, offset) {
  const widget = ownedHtmlWidget(node);
  if (!(widget == null ? void 0 : widget.parentNode)) return view.posAtDOM(node, offset);
  const parent = widget.parentNode;
  const index = Array.prototype.indexOf.call(parent.childNodes, widget);
  const from = view.posAtDOM(parent, index);
  const to = view.posAtDOM(parent, index + 1);
  const line = view.state.doc.lineAt(from);
  const range = widget.ownerDocument.createRange();
  range.selectNodeContents(widget);
  range.setEnd(node, offset);
  let remaining = range.toString().length;
  let last = from;
  for (const piece of splitStyledLine(line.text).pieces) {
    if (piece.markup) continue;
    const left = Math.max(piece.from + line.from, from);
    const right = Math.min(piece.to + line.from, to);
    if (left >= right) continue;
    if (remaining <= right - left) return left + remaining;
    remaining -= right - left;
    last = right;
  }
  return last;
}
var MinDirectorCanvas = class {
  constructor(host, loadVisibility, saveVisibility, paletteSettings, createSplitBranch) {
    this.host = host;
    this.loadVisibility = loadVisibility;
    this.saveVisibility = saveVisibility;
    this.paletteSettings = paletteSettings;
    this.createSplitBranch = createSplitBranch;
    this.visibility = {};
    this.palettes = defaultPalettes;
    this.recentColours = { color: "#000000", "background-color": "#FEF08A" };
    this.toolbars = /* @__PURE__ */ new Map();
    this.pendingSave = Promise.resolve();
  }
  renderSettings(containerEl) {
    new import_obsidian30.Setting(containerEl).setName(t3("\u7F16\u8F91\u6A21\u5F0F\u5DE5\u5177\u680F", "Editor toolbar")).setDesc(t3("\u914D\u7F6E\u5361\u7247\u7F16\u8F91\u6A21\u5F0F\u4E0B\u9009\u4E2D\u6587\u5B57\u65F6\u60AC\u6D6E\u5DE5\u5177\u680F\u663E\u793A\u7684\u6309\u94AE\u4E0E\u8C03\u8272\u677F\u3002", "Configure buttons and palettes shown on the floating editor toolbar.")).setHeading();
    new import_obsidian30.Setting(containerEl).setName(t3("\u7F16\u8F91\u65F6\u9690\u85CF Markdown \u6807\u8BB0", "Hide Markdown markers while editing")).setDesc(t3(
      "\u767D\u677F\u6587\u672C\u5361\u7247\u5728\u5B9E\u65F6\u9884\u89C8\u4E0B\u9690\u85CF\u683C\u5F0F\u6807\u8BB0\uFF0C\u5E76\u5728\u5149\u6807\u6240\u5728\u884C\u7EE7\u7EED\u663E\u793A\u590D\u9009\u6846\u3001\u9879\u76EE\u7B26\u53F7\u548C\u5E8F\u53F7\u3002\u5173\u95ED\u53EF\u67E5\u770B Markdown \u6807\u8BB0\u3002",
      "Hide formatting markers and keep checkboxes, bullets and numbers visible on the active line in Canvas Live Preview."
    )).addToggle((toggle) => toggle.setValue(this.paletteSettings.hideMarkdown()).onChange(async (value) => {
      await this.paletteSettings.setHideMarkdown(value);
      this.host.app.workspace.updateOptions();
    }));
    renderToolbarSettings(
      containerEl,
      this.visibility,
      (updates) => this.setButton(updates),
      (kind) => this.editPalette(kind)
    );
  }
  editPalette(kind) {
    openToolbarPalette(this.host.app, kind, this.palettes[kind], (colors) => {
      const palettes = this.palettes = { ...this.palettes, [kind]: colors };
      return this.queueSave(() => this.paletteSettings.save(palettes));
    });
  }
  rememberColour(kind, value) {
    const color = parseToolbarColour(value);
    if (!color || this.recentColours[kind] === color) return;
    this.recentColours[kind] = color;
    void this.queueSave(() => this.paletteSettings.saveRecentColour(kind, color)).catch((error) => console.warn("Canvas Enhance: could not save recent toolbar colour", error));
  }
  queueSave(save) {
    this.pendingSave = this.pendingSave.catch(() => {
    }).then(save);
    return this.pendingSave;
  }
  applyKeyFormat(view, kind) {
    const surface = canvasSurface(view);
    if (!(surface == null ? void 0 : surface.card.classList.contains("is-editing")) || surface.canvas.classList.contains("mod-readonly") || view.state.readOnly || view.state.selection.main.empty) return false;
    if (kind === "underline") return toggleUnderline(view);
    toggleEmphasis(view, kind);
    return true;
  }
  setButton(idOrUpdates, visible) {
    const updates = typeof idOrUpdates === "string" ? { [idOrUpdates]: visible } : idOrUpdates;
    const visibility = this.visibility = { ...this.visibility, ...updates };
    for (const toolbar3 of this.toolbars.values()) toolbar3.setVisibility(visibility);
    return this.queueSave(() => this.saveVisibility(visibility));
  }
  async start() {
    var _a, _b;
    this.visibility = (_a = await this.loadVisibility()) != null ? _a : {};
    this.palettes = { ...defaultPalettes, ...this.paletteSettings.load() };
    for (const kind of ["color", "background-color"]) {
      const saved = this.paletteSettings.loadRecentColour(kind);
      if (saved) this.recentColours[kind] = (_b = parseToolbarColour(saved)) != null ? _b : this.recentColours[kind];
    }
    this.host.register(registerOn2OdIcons());
    const controller = this;
    const toolbars = this.toolbars;
    const active = /* @__PURE__ */ new WeakMap();
    this.host.register(() => {
      for (const toolbar3 of toolbars.values()) toolbar3.destroy();
      toolbars.clear();
    });
    const populatedMenus = /* @__PURE__ */ new WeakSet();
    const pointerSplits = /* @__PURE__ */ new WeakMap();
    this.host.registerEvent(this.host.app.workspace.on("editor-menu", (menu3, editor, info) => {
      var _a2, _b2, _c;
      const node = info == null ? void 0 : info.node;
      if (!(node == null ? void 0 : node.isEditing) || node.canvas.readonly || node.getData().type !== "text" || populatedMenus.has(menu3)) return;
      populatedMenus.add(menu3);
      const position = editor.getCursor();
      const sections = menu3.sections;
      sections == null ? void 0 : sections.unshift(splitSection);
      const splitMenuSection = sections ? splitSection : "title";
      const original = editor.getValue();
      const view = editor.cm;
      const primaryEditor = view == null ? void 0 : view.dom;
      const selectedFrom = editor.posToOffset(editor.getCursor("from"));
      const selectedTo = editor.posToOffset(editor.getCursor("to"));
      const pointer = view && pointerSplits.get(view);
      if (view) pointerSplits.delete(view);
      const range = pointer && pointer.doc === (view == null ? void 0 : view.state.doc) ? pointer.range : void 0;
      const { from, to } = range != null ? range : {
        from: selectedFrom,
        to: selectedFrom === selectedTo ? original.length : selectedTo
      };
      const canSplit = !!primaryEditor && primaryEditor === ((_c = (_b2 = (_a2 = node.child) == null ? void 0 : _a2.editMode) == null ? void 0 : _b2.cm) == null ? void 0 : _c.dom) && from < to;
      const start = editor.offsetToPos(from);
      const end = editor.offsetToPos(to);
      const actions = [
        { side: "bottom", icon: "arrow-down", title: t3("\u5411\u4E0B\u521B\u5EFA\u5361\u7247", "Create card below") },
        { side: "right", icon: "arrow-right", title: t3("\u5411\u53F3\u521B\u5EFA\u5361\u7247", "Create card to the right") }
      ];
      for (const { side, icon, title } of actions) {
        menu3.addItem((item) => item.setSection(splitMenuSection).setTitle(title).setIcon(icon).setDisabled(!canSplit).onClick(() => {
          var _a3, _b3, _c2;
          if (!canSplit || !node.isEditing || node.canvas.readonly || ((_c2 = (_b3 = (_a3 = node.child) == null ? void 0 : _a3.editMode) == null ? void 0 : _b3.cm) == null ? void 0 : _c2.dom) !== primaryEditor || editor.getValue() !== original) return;
          this.createSplitBranch(node, side, {
            text: original.slice(from, to).replace(/^(?:[^\S\r\n]*\r?\n)+/, ""),
            commitSource: () => editor.replaceRange("", start, end)
          });
        }));
      }
      menu3.addItem((item) => item.setSection("selection.insert.basic").setTitle(t3("\u63D2\u5165\u661F\u6807", "Insert star")).setIcon("star").onClick(() => {
        if (node.isEditing && !node.canvas.readonly) editor.replaceRange(star, position);
      }));
    }));
    const extension = import_view3.ViewPlugin.fromClass(class {
      constructor(view) {
        this.view = view;
        this.decorations = emptyFormatting;
        this.insideCanvas = false;
        this.hidesMarkdown = false;
        this.job = 0;
        this.selectionFinished = false;
        this.clearPointerSplit = () => {
          this.rightPress = void 0;
          pointerSplits.delete(this.view);
        };
        this.rememberRightPress = (event) => {
          var _a2;
          this.clearPointerSplit();
          if (event.button !== 2 || !this.isOwnEditorEvent(event) || !((_a2 = canvasSurface(this.view)) == null ? void 0 : _a2.card.classList.contains("is-editing"))) return;
          const { doc, selection } = this.view.state;
          this.rightPress = { doc, selection: selection.main };
        };
        this.captureSplitRange = (event) => {
          var _a2;
          if (!this.isOwnEditorEvent(event)) return;
          const press = this.rightPress;
          this.clearPointerSplit();
          if (event.button !== 2 || !((_a2 = canvasSurface(this.view)) == null ? void 0 : _a2.card.classList.contains("is-editing"))) return;
          const { doc, selection } = this.view.state;
          const selected = (press == null ? void 0 : press.doc) === doc ? press.selection : selection.main;
          const range = selected.from < selected.to ? selected : {
            from: this.view.posAtCoords({ x: event.clientX, y: event.clientY }, false),
            to: doc.length
          };
          pointerSplits.set(this.view, { doc, range });
        };
        this.syncVisualSelection = (event) => {
          var _a2;
          const widget = ownedHtmlWidget(event.target);
          const view = this.view;
          if (event.button !== 0 || !widget || !this.isOwnEditorEvent(event) || view.state.readOnly || !((_a2 = canvasSurface(view)) == null ? void 0 : _a2.card.classList.contains("is-editing"))) return;
          const doc = widget.ownerDocument;
          const selection = doc.getSelection();
          let anchor, head;
          if ((selection == null ? void 0 : selection.anchorNode) && selection.focusNode && !selection.isCollapsed && view.contentDOM.contains(selection.anchorNode) && view.contentDOM.contains(selection.focusNode) && (ownedHtmlWidget(selection.anchorNode) || ownedHtmlWidget(selection.focusNode))) {
            anchor = visualPosition(view, selection.anchorNode, selection.anchorOffset);
            head = visualPosition(view, selection.focusNode, selection.focusOffset);
          } else if (event.type === "click") {
            const caret = doc.caretRangeFromPoint(event.clientX, event.clientY);
            if (!caret || !widget.contains(caret.startContainer)) return;
            anchor = head = visualPosition(view, caret.startContainer, caret.startOffset);
          } else return;
          view.dispatch({ selection: { anchor, head }, userEvent: "select.pointer" });
          view.focus();
          this.schedule(anchor !== head);
        };
        view.dom.addEventListener("click", this.syncVisualSelection, true);
        view.dom.addEventListener("dblclick", this.syncVisualSelection, true);
        view.dom.addEventListener("pointerdown", this.rememberRightPress, true);
        view.dom.addEventListener("contextmenu", this.captureSplitRange, true);
        view.dom.addEventListener("keydown", this.clearPointerSplit, true);
        this.scheduleTableSelection = () => {
          if (!this.view.dom.closest(".cm-table-widget")) this.schedule(true);
        };
        view.dom.addEventListener("pointerup", this.scheduleTableSelection, true);
        view.dom.addEventListener("keyup", this.scheduleTableSelection, true);
        this.updateDecorations();
        this.schedule();
      }
      isOwnEditorEvent(event) {
        var _a2, _b2;
        return ((_b2 = (_a2 = event.target) == null ? void 0 : _a2.closest) == null ? void 0 : _b2.call(_a2, ".cm-editor")) === this.view.dom;
      }
      update(update) {
        const isCanvas = !!canvasSurface(this.view);
        const hidesMarkdown = isCanvas && this.shouldHideMarkdown();
        if (isCanvas !== this.insideCanvas || hidesMarkdown !== this.hidesMarkdown || update.docChanged || update.viewportChanged || (update.selectionSet || update.focusChanged) && update.state.doc.toString().includes("data-min-director") || hidesMarkdown && (0, import_language3.syntaxTree)(update.startState) !== (0, import_language3.syntaxTree)(update.state))
          this.updateDecorations(isCanvas, hidesMarkdown);
        if (this.decorations.lists.size && (update.geometryChanged || update.selectionSet || update.focusChanged))
          measureTaskIndents(this.view);
        if (update.selectionSet || update.focusChanged || update.docChanged || update.geometryChanged)
          this.schedule();
      }
      shouldHideMarkdown() {
        return controller.paletteSettings.hideMarkdown() && !!this.view.state.field(import_obsidian30.editorLivePreviewField, false);
      }
      updateDecorations(insideCanvas = !!canvasSurface(this.view), hidesMarkdown = insideCanvas && this.shouldHideMarkdown()) {
        this.insideCanvas = insideCanvas;
        this.hidesMarkdown = hidesMarkdown;
        this.decorations = insideCanvas ? formattingDecorations(this.view, hidesMarkdown) : emptyFormatting;
        if (this.decorations.lists.size) measureTaskIndents(this.view);
      }
      schedule(selectionFinished = false) {
        var _a2;
        if (this.job) {
          this.selectionFinished || (this.selectionFinished = selectionFinished);
          return;
        }
        const view = this.view;
        const tableSelCheck = view.state.selection.main.empty ? getActiveTableCellSelection(view) : null;
        if (!view.hasFocus && !active.has(view) && !tableSelCheck) return;
        const surface = canvasSurface(view);
        if (!surface && !active.has(view)) return;
        const win = (_a2 = surface == null ? void 0 : surface.doc.defaultView) != null ? _a2 : view.dom.ownerDocument.defaultView;
        if (!win) return;
        this.win = win;
        this.selectionFinished = selectionFinished;
        this.job = win.requestAnimationFrame(() => {
          this.job = 0;
          const current = canvasSurface(view);
          let toolbar3 = active.get(view);
          const liveTableSel = view.state.selection.main.empty ? getActiveTableCellSelection(view) : null;
          if (current && (view.hasFocus || liveTableSel) && !view.state.readOnly && (!view.state.selection.main.empty || liveTableSel)) {
            toolbar3 = toolbars.get(current.doc);
            if (!toolbar3) {
              toolbar3 = new SelectionToolbar(
                current.doc,
                controller.visibility,
                () => controller.palettes,
                (kind) => controller.editPalette(kind),
                {
                  get: (kind) => controller.recentColours[kind],
                  remember: (kind, color) => controller.rememberColour(kind, color)
                }
              );
              toolbars.set(current.doc, toolbar3);
            }
            active.set(view, toolbar3);
          }
          const finished = this.selectionFinished;
          this.selectionFinished = false;
          toolbar3 == null ? void 0 : toolbar3.update(view, finished);
        });
      }
      destroy() {
        var _a2, _b2;
        this.view.dom.removeEventListener("click", this.syncVisualSelection, true);
        this.view.dom.removeEventListener("dblclick", this.syncVisualSelection, true);
        this.view.dom.removeEventListener("pointerdown", this.rememberRightPress, true);
        this.view.dom.removeEventListener("contextmenu", this.captureSplitRange, true);
        this.view.dom.removeEventListener("keydown", this.clearPointerSplit, true);
        this.view.dom.removeEventListener("pointerup", this.scheduleTableSelection, true);
        this.view.dom.removeEventListener("keyup", this.scheduleTableSelection, true);
        this.clearPointerSplit();
        if (this.job) (_a2 = this.win) == null ? void 0 : _a2.cancelAnimationFrame(this.job);
        (_b2 = active.get(this.view)) == null ? void 0 : _b2.hide(this.view);
        active.delete(this.view);
      }
    }, {
      decorations: (instance) => instance.decorations.format,
      eventHandlers: {
        pointerup(event) {
          this.schedule(event.button === 0);
        },
        keyup(event) {
          this.schedule(event.shiftKey);
        },
        focus() {
          this.schedule();
        },
        blur() {
          this.schedule();
        }
      }
    });
    this.host.registerEditorExtension([
      extension,
      import_state2.Prec.highest(import_view3.EditorView.decorations.of((view) => {
        var _a2, _b2;
        return (_b2 = (_a2 = view.plugin(extension)) == null ? void 0 : _a2.decorations.lists) != null ? _b2 : import_view3.Decoration.none;
      })),
      // Keep Obsidian's complete HTML widget above the hidden tag ranges. Otherwise
      // an inactive styled line can lose the entire widget and appear blank.
      import_state2.Prec.lowest(import_view3.EditorView.decorations.of((view) => {
        var _a2, _b2;
        return (_b2 = (_a2 = view.plugin(extension)) == null ? void 0 : _a2.decorations.tags) != null ? _b2 : import_view3.Decoration.none;
      })),
      cardListTheme,
      taskIndentField,
      import_state2.Prec.highest(import_view3.keymap.of([
        { key: "Mod-b", run: (view) => this.applyKeyFormat(view, "bold") },
        { key: "Mod-i", run: (view) => this.applyKeyFormat(view, "italic") },
        { key: "Ctrl-u", run: (view) => this.applyKeyFormat(view, "underline") }
      ])),
      import_view3.EditorView.atomicRanges.of((view) => {
        var _a2, _b2;
        return (_b2 = (_a2 = view.plugin(extension)) == null ? void 0 : _a2.decorations.lists) != null ? _b2 : import_view3.Decoration.none;
      }),
      import_view3.EditorView.atomicRanges.of((view) => {
        var _a2, _b2;
        return (_b2 = (_a2 = view.plugin(extension)) == null ? void 0 : _a2.decorations.tags) != null ? _b2 : import_view3.Decoration.none;
      }),
      import_view3.EditorView.atomicRanges.of((view) => {
        var _a2, _b2;
        const formatting = (_a2 = view.plugin(extension)) == null ? void 0 : _a2.decorations.format;
        return (_b2 = formatting == null ? void 0 : formatting.update({ filter: (_from, _to, value) => value.spec.mdcTag === true })) != null ? _b2 : import_view3.Decoration.none;
      })
    ]);
  }
};