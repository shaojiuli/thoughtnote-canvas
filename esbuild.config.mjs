import fs from "fs";
import path from "path";

const src = path.resolve("src", "main.js");
const dest = path.resolve("main.js");
fs.copyFileSync(src, dest);
console.log("Built main.js from src/main.js");
