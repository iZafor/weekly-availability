import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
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
  if (process.env.GITHUB_REPOSITORY) {
    return process.env.GITHUB_REPOSITORY.trim();
  }
  try {
    const remote = execFileSync(
      "git",
      ["-c", `safe.directory=${repoRoot}`, "remote", "get-url", "origin"],
      { cwd: repoRoot, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }
    ).trim();
    const match = remote.match(/github\.com[:/]([^/]+\/[^/]+?)(?:\.git)?$/);
    if (match) return match[1];
  } catch {
    // No git remote detected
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
