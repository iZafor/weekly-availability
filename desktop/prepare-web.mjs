import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const desktopDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(desktopDir, "..");
const outDir = path.join(desktopDir, "web-dist");

const WEB_FILES = [
  "index.html",
  "editor.html",
  "styles.css",
  "app.js",
  "schedule.json",
  "favicon.svg",
  "manifest.webmanifest",
  "editor.webmanifest",
  "sw.js"
];

const WEB_DIRS = ["js", "icons"];

function detectDefaultRepo() {
  // Keep distributed desktop builds repo-agnostic by default so anyone can connect their own repo.
  // Set DESKTOP_DEFAULT_REPO=owner/repo explicitly only for custom pre-configured builds.
  if (process.env.DESKTOP_DEFAULT_REPO) {
    return process.env.DESKTOP_DEFAULT_REPO.trim();
  }
  return "";
}

function collectFiles(baseDir, relDir = "") {
  const fullDir = relDir ? path.join(baseDir, relDir) : baseDir;
  const entries = fs.readdirSync(fullDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  const files = [];
  for (const entry of entries) {
    const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      files.push(...collectFiles(baseDir, rel));
    } else if (entry.isFile()) {
      files.push(rel);
    }
  }
  return files;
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

const siteFiles = [
  ...WEB_FILES.filter((f) => f !== "schedule.json" && fs.existsSync(path.join(outDir, f))),
  ...WEB_DIRS.flatMap((dir) => (fs.existsSync(path.join(outDir, dir)) ? collectFiles(outDir, dir) : []))
];

fs.writeFileSync(
  path.join(outDir, "site-manifest.json"),
  JSON.stringify({ files: siteFiles }, null, 2) + "\n",
  "utf8"
);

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

console.log(
  `Prepared desktop web bundle in ${outDir} (defaultRepo=${config.defaultRepo || "unset"}, siteFiles=${siteFiles.length})`
);
