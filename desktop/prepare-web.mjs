import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const desktopDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(desktopDir, "..");
const outDir = path.join(desktopDir, "web-dist");

const WEB_FILES = [
  "index.html",
  "styles.css",
  "app.js",
  "schedule.json",
  "favicon.svg"
];

const WEB_DIRS = ["js"];

function detectDefaultRepo() {
  // Keep distributed desktop builds repo-agnostic by default so anyone can connect their own repo.
  // Set DESKTOP_DEFAULT_REPO=owner/repo explicitly only for custom pre-configured builds.
  if (process.env.DESKTOP_DEFAULT_REPO) {
    return process.env.DESKTOP_DEFAULT_REPO.trim();
  }
  return "";
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

for (const file of WEB_FILES) {
  const src = path.join(repoRoot, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(outDir, file));
  }
}

for (const dir of WEB_DIRS) {
  const srcDir = path.join(repoRoot, dir);
  if (fs.existsSync(srcDir)) {
    fs.cpSync(srcDir, path.join(outDir, dir), { recursive: true });
  }
}

const config = {
  defaultRepo: detectDefaultRepo(),
  defaultBranch: process.env.DEFAULT_BRANCH || "main",
  defaultPath: "schedule.json"
};

fs.writeFileSync(
  path.join(outDir, "desktop-config.json"),
  JSON.stringify(config, null, 2) + "\n",
  "utf8"
);

console.log(`Prepared desktop web bundle in ${outDir} (defaultRepo=${config.defaultRepo || "unset"})`);
