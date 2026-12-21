import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  derivePagesUrlFromRepo,
  guessGitHubRepoFromLocation,
  isLocalHostOnly,
  isPwaEditor,
  isStandalonePwa,
  isTauriDesktop,
  normalizeGitHubRepo
} from "../js/env.js";

describe("Environment detection", () => {
  it("recognizes local origins and rejects public hosted origins", () => {
    assert.equal(isLocalHostOnly({ protocol: "http:", hostname: "localhost" }), true);
    assert.equal(isLocalHostOnly({ protocol: "http:", hostname: "127.0.0.1" }), true);
    assert.equal(isLocalHostOnly({ protocol: "http:", hostname: "::1" }), true);
    assert.equal(isLocalHostOnly({ protocol: "http:", hostname: "mybox.local" }), true);
    assert.equal(isLocalHostOnly({ protocol: "file:", hostname: "" }), true);

    assert.equal(isLocalHostOnly({ protocol: "https:", hostname: "izafor.github.io" }), false);
    assert.equal(isLocalHostOnly({ protocol: "https:", hostname: "example.com" }), false);
  });

  it("detects Tauri desktop and blocks ?desktop=1 spoof on hosted sites", () => {
    assert.equal(
      isTauriDesktop({ __TAURI_INTERNALS__: {}, location: { protocol: "https:", hostname: "example.com", search: "" } }),
      true
    );
    assert.equal(
      isTauriDesktop({ location: { protocol: "tauri:", hostname: "localhost", search: "" } }),
      true
    );
    assert.equal(
      isTauriDesktop({ location: { protocol: "http:", hostname: "tauri.localhost", search: "" } }),
      true
    );
    assert.equal(
      isTauriDesktop({ location: { protocol: "http:", hostname: "127.0.0.1", search: "?desktop=1" } }),
      true
    );
    assert.equal(
      isTauriDesktop({ location: { protocol: "https:", hostname: "izafor.github.io", search: "?desktop=1" } }),
      false
    );
  });

  it("detects dedicated PWA editor route while keeping index.html read-only", () => {
    assert.equal(
      isPwaEditor({
        __WEEKLY_AVAILABILITY_EDITOR__: true,
        location: { pathname: "/weekly-availability/editor.html" }
      }),
      true
    );
    assert.equal(
      isPwaEditor({ location: { pathname: "/weekly-availability/editor.html" } }),
      true
    );
    assert.equal(
      isPwaEditor({ location: { pathname: "/editor" } }),
      true
    );
    assert.equal(
      isPwaEditor({ location: { pathname: "/weekly-availability/" } }),
      false
    );
    assert.equal(
      isPwaEditor({ location: { pathname: "/weekly-availability/index.html" } }),
      false
    );

    assert.equal(isStandalonePwa({ navigator: { standalone: true } }), true);
    assert.equal(
      isStandalonePwa({ matchMedia: (q) => ({ matches: q === "(display-mode: standalone)" }) }),
      true
    );
    assert.equal(
      isStandalonePwa({ navigator: { standalone: false }, matchMedia: () => ({ matches: false }) }),
      false
    );
  });

  it("derives GitHub repo and GitHub Pages URLs accurately", () => {
    assert.equal(
      guessGitHubRepoFromLocation({ hostname: "izafor.github.io", pathname: "/weekly-availability/" }),
      "izafor/weekly-availability"
    );
    assert.equal(
      guessGitHubRepoFromLocation({ hostname: "izafor.github.io", pathname: "/" }),
      "izafor/izafor.github.io"
    );
    assert.equal(
      guessGitHubRepoFromLocation({ hostname: "izafor.github.io", pathname: "/editor.html" }),
      "izafor/izafor.github.io"
    );
    assert.equal(
      guessGitHubRepoFromLocation({ hostname: "127.0.0.1", pathname: "/" }),
      ""
    );

    assert.equal(
      derivePagesUrlFromRepo("iZafor/weekly-availability"),
      "https://izafor.github.io/weekly-availability/"
    );
    assert.equal(
      derivePagesUrlFromRepo("https://github.com/iZafor/weekly-availability.git"),
      "https://izafor.github.io/weekly-availability/"
    );
    assert.equal(
      derivePagesUrlFromRepo("iZafor/iZafor.github.io"),
      "https://izafor.github.io/"
    );
    assert.equal(derivePagesUrlFromRepo("invalid"), "");
  });

  it("normalizes any user's GitHub repo format (owner/repo, HTTPS, SSH, Pages URL)", () => {
    assert.equal(normalizeGitHubRepo("alice/weekly-availability"), "alice/weekly-availability");
    assert.equal(normalizeGitHubRepo("  /alice/my.repo-1.git/  "), "alice/my.repo-1");
    assert.equal(normalizeGitHubRepo("https://github.com/alice/weekly-availability"), "alice/weekly-availability");
    assert.equal(normalizeGitHubRepo("https://github.com/alice/weekly-availability.git"), "alice/weekly-availability");
    assert.equal(normalizeGitHubRepo("https://github.com/alice/weekly-availability/tree/main"), "alice/weekly-availability");
    assert.equal(normalizeGitHubRepo("github.com/alice/weekly-availability"), "alice/weekly-availability");
    assert.equal(normalizeGitHubRepo("git@github.com:alice/weekly-availability.git"), "alice/weekly-availability");
    assert.equal(normalizeGitHubRepo("https://alice.github.io/weekly-availability/"), "alice/weekly-availability");
    assert.equal(normalizeGitHubRepo("https://alice.github.io/"), "alice/alice.github.io");

    assert.equal(normalizeGitHubRepo(""), "");
    assert.equal(normalizeGitHubRepo("just-one-segment"), "");
    assert.equal(normalizeGitHubRepo("a/b/c"), "");
    assert.equal(normalizeGitHubRepo("https://gitlab.com/alice/repo"), "");
  });
});
