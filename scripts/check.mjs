import assert from "assert";
import { execFileSync } from "child_process";
import fs from "fs";
import path from "path";
import vm from "vm";

const rootDir = path.resolve(".");
const nodeBin = process.execPath;

function step(label, fn) {
  const t0 = Date.now();
  fn();
  console.log(`[PASS] ${label} (${Date.now() - t0}ms)`);
}

step("Build main.js via esbuild.config.mjs", () => {
  execFileSync(nodeBin, [path.join(rootDir, "esbuild.config.mjs")], {
    cwd: rootDir,
    stdio: "pipe",
  });
});

step("Syntax check main.js, src/main.js, and src/features/*.js", () => {
  const targets = [
    path.join(rootDir, "main.js"),
    path.join(rootDir, "src", "main.js"),
  ];
  const featuresDir = path.join(rootDir, "src", "features");
  for (const name of fs.readdirSync(featuresDir).sort()) {
    if (name.endsWith(".js")) {
      targets.push(path.join(featuresDir, name));
    }
  }
  for (const file of targets) {
    execFileSync(nodeBin, ["--check", file], { cwd: rootDir, stdio: "pipe" });
  }
  assert.ok(targets.length >= 10, `Expected >= 10 JS targets, got ${targets.length}`);
});

step("Verify key markers exist in built main.js & styles.css", () => {
  const mainText = fs.readFileSync(path.join(rootDir, "main.js"), "utf8");
  const requiredSymbols = [
    "ExportSelectionAsImageCommand",
    "styleSelection",
    "DEFAULT_SETTINGS_VALUES",
    "calibrateCardEditorHeightMap",
    "handleTableAdjacentDelete",
    "pasteMarkdownFromCanvas",
    "cardMarkdownToPlainText",
    "toggleDiagramLayout",
    "overviewExcerptStructured",
  ];
  for (const sym of requiredSymbols) {
    assert.ok(mainText.includes(sym), `Missing symbol in built main.js: ${sym}`);
  }

  const cssText = fs.readFileSync(path.join(rootDir, "styles.css"), "utf8");
  const requiredCss = [
    ".ce-card-diagram-layout",
    ".ce-overview-structured",
    "mindmap-collapse-toggle[aria-expanded=true]",
  ];
  for (const sel of requiredCss) {
    assert.ok(cssText.includes(sel), `Missing selector in styles.css: ${sel}`);
  }
  const openBraces = (cssText.match(/\{/g) || []).length;
  const closeBraces = (cssText.match(/\}/g) || []).length;
  assert.strictEqual(openBraces, closeBraces, `Unbalanced braces in styles.css: {=${openBraces}, }=${closeBraces}`);
});

step("Unit test overviewExcerptStructured (H1-H3 headings & priority)", () => {
  const code = fs.readFileSync(
    path.join(rootDir, "src", "features", "overview-excerpt.js"),
    "utf8"
  );
  const ctx = {};
  vm.runInNewContext(code, ctx);
  const res = ctx.overviewExcerptStructured(
    "---\ntags: test\n---\n# Title One\nNormal body\n## Sub Two\n### Sub Three\n| a | b |\n| --- | --- |\n| 1 | 2 |",
    true
  );
  assert.ok(res && res.hasHeadings, "Should detect H1-H3 headings");
  assert.strictEqual(res.items[0].level, 1);
  assert.strictEqual(res.items[0].text, "Title One");
  assert.strictEqual(res.items[1].level, 2);
  assert.strictEqual(res.items[2].level, 3);
  assert.ok(
    !res.text.includes("---"),
    "Frontmatter and table delimiter rows should be stripped"
  );
});

step("Unit test stripInlineHtmlTags & cardMarkdownToPlainText", () => {
  const code = fs.readFileSync(
    path.join(rootDir, "src", "features", "card-editing-and-preview.js"),
    "utf8"
  );
  const startIdx = code.indexOf("function stripInlineHtmlTags(");
  const endIdx = code.indexOf("// src/canvas-extensions/card-editing-canvas-extension.ts");
  assert.ok(startIdx >= 0 && endIdx > startIdx, "Could not locate cardMarkdownToPlainText slice");
  const slice = code.slice(startIdx, endIdx);
  const ctx = {
    copyVisibleCardText: (s) =>
      String(s || "")
        .replace(/^#{1,6}\s+/gm, "")
        .replace(/\*\*([^*]+)\*\*/g, "$1"),
    isTableDelimiterLine: (line) =>
      /^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/.test(line),
    splitTableRowCells: (line) => {
      const trimmed = line.replace(/^\s*\|/, "").replace(/\|\s*$/, "");
      const cells = [];
      let offset = line.indexOf(trimmed);
      for (const part of trimmed.split("|")) {
        cells.push({ from: offset, to: offset + part.length });
        offset += part.length + 1;
      }
      return cells;
    },
  };
  vm.runInNewContext(slice, ctx);
  const plain = ctx.cardMarkdownToPlainText(
    '# <span style="color:red">Title</span>\n**Bold** text\n| ColA | ColB |\n| --- | --- |\n| **v1** | v2 |'
  );
  assert.strictEqual(plain, "Title\nBold text\nColA\tColB\nv1\tv2");
});

console.log("\nAll checks passed.");
