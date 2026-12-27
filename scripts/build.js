#!/usr/bin/env node
/* Copies /www -> /dist.  `release` also switches CONFIG.BUILD to "release",
   which removes the admin console from the shipped game. */
const fs = require("fs"), path = require("path");
const mode = process.argv[2] === "release" ? "release" : "dev";
const root = path.join(__dirname, ".."), src = path.join(root, "www"), out = path.join(root, "dist");

fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(src, out, { recursive: true });

const cfg = path.join(out, "js", "config.js");
let txt = fs.readFileSync(cfg, "utf8");
if(!/BUILD:\s*"(dev|release)"/.test(txt)){ console.error("Could not find BUILD flag in config.js"); process.exit(1); }
txt = txt.replace(/BUILD:\s*"(dev|release)"/, `BUILD: "${mode}"`);
fs.writeFileSync(cfg, txt);

const size = (function walk(d){ return fs.readdirSync(d, { withFileTypes: true }).reduce((s, e) => s + (e.isDirectory() ? walk(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size), 0); })(out);
fs.writeFileSync(path.join(out, "build-info.json"), JSON.stringify({ mode, builtAt: new Date().toISOString() }, null, 2));
console.log(`Built ${mode.toUpperCase()} -> dist/  (${(size / 1048576).toFixed(2)} MB)`);
