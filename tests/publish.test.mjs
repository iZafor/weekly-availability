import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { buildPagesWorkflowYaml, isBinaryPath } from "../js/publish.js";

describe("GitHub Pages workflow bootstrap helpers", () => {
  it("generates a self-contained Pages workflow for default main branch and root dir", () => {
    const yaml = buildPagesWorkflowYaml();
    assert.match(yaml, /^name: Deploy to GitHub Pages/m);
    assert.match(yaml, /branches:\n\s+- "main"/);
    assert.match(yaml, /^\s*workflow_dispatch:/m);
    assert.match(yaml, /^\s*pages: write$/m);
    assert.match(yaml, /^\s*id-token: write$/m);
    assert.match(yaml, /uses: actions\/checkout@v4/);
    assert.match(yaml, /uses: actions\/configure-pages@v5/);
    assert.match(yaml, /uses: actions\/upload-pages-artifact@v3/);
    assert.match(yaml, /path: "\."/);
    assert.match(yaml, /uses: actions\/deploy-pages@v4/);
    // Must not depend on repo-only test files that don't exist in bootstrapped repos
    assert.doesNotMatch(yaml, /node --test/);
  });

  it("targets custom branch and subdirectory when configured", () => {
    const yaml = buildPagesWorkflowYaml("publish", "docs/");
    assert.match(yaml, /branches:\n\s+- "publish"/);
    assert.match(yaml, /path: "docs"/);
  });

  it("distinguishes binary assets from text files", () => {
    assert.equal(isBinaryPath("icons/icon-192.png"), true);
    assert.equal(isBinaryPath("icons/icon-512.PNG"), true);
    assert.equal(isBinaryPath("assets/logo.webp"), true);
    assert.equal(isBinaryPath("favicon.ico"), true);

    assert.equal(isBinaryPath("favicon.svg"), false);
    assert.equal(isBinaryPath("index.html"), false);
    assert.equal(isBinaryPath("js/publish.js"), false);
    assert.equal(isBinaryPath("manifest.webmanifest"), false);
    assert.equal(isBinaryPath("schedule.json"), false);
  });
});
