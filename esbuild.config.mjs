import fs from "fs";
import path from "path";

const rootDir = path.resolve(".");
const srcPath = path.join(rootDir, "src", "main.js");
const destPath = path.join(rootDir, "main.js");

const INCLUDE_RE = /^\/\/\s*@include\s+(.+?)\s*$/;

function assembleFile(filePath, seen = new Set()) {
  const absPath = path.resolve(filePath);
  if (seen.has(absPath)) {
    throw new Error(`Circular @include detected: ${absPath}`);
  }
  seen.add(absPath);

  const raw = fs.readFileSync(absPath, "utf8");
  const eol = raw.includes("\r\n") ? "\r\n" : "\n";
  const lines = raw.split(/\r?\n/);
  const baseDir = path.dirname(absPath);
  const out = [];
  let includedCount = 0;

  for (const line of lines) {
    const match = INCLUDE_RE.exec(line);
    if (!match) {
      out.push(line);
      continue;
    }
    const relTarget = match[1].trim();
    const targetPath = path.resolve(baseDir, relTarget);
    if (!fs.existsSync(targetPath)) {
      throw new Error(`Missing @include target: ${relTarget} (resolved to ${targetPath})`);
    }
    const sub = assembleFile(targetPath, seen);
    out.push(sub.content);
    includedCount += 1 + sub.includedCount;
  }

  seen.delete(absPath);
  return { content: out.join(eol), includedCount };
}

const { content, includedCount } = assembleFile(srcPath);
fs.writeFileSync(destPath, content, "utf8");
console.log(`Built main.js from src/main.js (${includedCount} included module(s), ${content.length} bytes)`);
