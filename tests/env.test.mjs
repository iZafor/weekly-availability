import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  derivePagesUrlFromRepo,
  guessGitHubRepoFromLocation,
  isLocalHostOnly,
  isTauriDesktop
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
});
