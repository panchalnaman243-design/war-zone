const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const out = path.join(root, "dist");
const mode = process.argv[2] === "release" ? "release" : "dev";
const required = ["index.html", "css", "js", "assets", "icons", "manifest.webmanifest"];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

for (const entry of required) {
  const source = path.join(root, entry);
  if (!fs.existsSync(source)) {
    throw new Error("Required game file/folder is missing: " + entry);
  }
  fs.cpSync(source, path.join(out, entry), { recursive: true });
}

if (mode === "release") {
  const configPath = path.join(out, "js", "config.js");
  let config = fs.readFileSync(configPath, "utf8");
  const before = config;
  config = config.replace(/BUILD:\s*["']dev["']/, 'BUILD: "release"');
  if (config === before && !/BUILD:\s*["']release["']/.test(config)) {
    throw new Error("Could not switch the copied game config to release mode.");
  }
  fs.writeFileSync(configPath, config);
}

console.log("WAR ZONE web build ready: " + out + " (" + mode + ")");
