export function isLocalHostOnly(loc = globalThis.window?.location) {
  if (!loc) return false;
  const { protocol, hostname } = loc;
  if (protocol === "file:") return true;
  const host = (hostname || "").toLowerCase();
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "[::1]" ||
    host.endsWith(".local")
  );
}

export function isTauriDesktop(win = globalThis.window) {
  if (!win || !win.location) return false;
  const { protocol, hostname, search } = win.location;
  if (
    Boolean(win.__TAURI_INTERNALS__ || win.__TAURI__) ||
    protocol === "tauri:" ||
    (hostname || "").toLowerCase() === "tauri.localhost"
  ) {
    return true;
  }
  // Allow previewing desktop UX locally via ?desktop=1 (never on public hosted sites)
  if (isLocalHostOnly(win.location) && new URLSearchParams(search || "").get("desktop") === "1") {
    return true;
  }
  return false;
}

export function guessGitHubRepoFromLocation(loc = globalThis.window?.location) {
  if (!loc) return "";
  const host = loc.hostname || "";
  if (host.endsWith(".github.io")) {
    const owner = host.replace(".github.io", "");
    const seg = (loc.pathname || "").split("/").filter(Boolean)[0];
    const isRootPageFile = seg && /^(?:index|editor)(?:\.html)?$/i.test(seg);
    return seg && !isRootPageFile ? `${owner}/${seg}` : `${owner}/${owner}.github.io`;
  }
  return "";
}

export function normalizeGitHubRepo(input) {
  let raw = String(input || "").trim();
  if (!raw) return "";

  // Strip query string / hash fragments
  raw = raw.replace(/[?#].*$/, "").trim();

  // GitHub Pages URL: https://owner.github.io/repo/ or https://owner.github.io/
  const pagesMatch = raw.match(/^(?:https?:\/\/)?([a-zA-Z0-9-]+)\.github\.io(?:\/([^/]+))?\/?$/i);
  if (pagesMatch) {
    const owner = pagesMatch[1];
    const repo = pagesMatch[2] || `${owner}.github.io`;
    return `${owner}/${repo}`;
  }

  // SSH remote: git@github.com:owner/repo(.git)
  const sshMatch = raw.match(/^git@github\.com:([^/]+)\/([^/]+?)(?:\.git)?\/?$/i);
  if (sshMatch) {
    return `${sshMatch[1]}/${sshMatch[2]}`;
  }

  // HTTPS or bare github.com URL: (https://)(www.)github.com/owner/repo(/...)
  const ghUrlMatch = raw.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/]+)\/([^/]+?)(?:\.git)?(?:\/.*)?$/i);
  if (ghUrlMatch) {
    return `${ghUrlMatch[1]}/${ghUrlMatch[2]}`;
  }

  // Plain owner/repo (with optional leading/trailing slashes or .git suffix)
  const clean = raw.replace(/^\/+|\/+$/g, "").replace(/\.git$/i, "");
  const parts = clean.split("/");
  if (parts.length !== 2) return "";
  const [owner, name] = parts;
  if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?$/.test(owner)) return "";
  if (!/^[a-zA-Z0-9._-]+$/.test(name) || name === "." || name === "..") return "";
  return `${owner}/${name}`;
}

export function derivePagesUrlFromRepo(repo) {
  const clean = normalizeGitHubRepo(repo);
  if (!clean) return "";
  const [owner, name] = clean.split("/");
  if (name.toLowerCase() === `${owner.toLowerCase()}.github.io`) {
    return `https://${owner.toLowerCase()}.github.io/`;
  }
  return `https://${owner.toLowerCase()}.github.io/${name}/`;
}

export function isPwaEditor(win = globalThis.window) {
  if (!win || !win.location) return false;
  if (Boolean(win.__WEEKLY_AVAILABILITY_EDITOR__)) {
    return true;
  }
  const pathname = (win.location.pathname || "").toLowerCase();
  return /(?:^|\/)editor(?:\.html)?\/?$/.test(pathname);
}

export function isStandalonePwa(win = globalThis.window) {
  if (!win) return false;
  if (win.navigator && win.navigator.standalone === true) return true;
  if (typeof win.matchMedia === "function" && win.matchMedia("(display-mode: standalone)").matches) {
    return true;
  }
  return false;
}

export function isIosDevice(win = globalThis.window) {
  const ua = win?.navigator?.userAgent || "";
  const platform = win?.navigator?.platform || "";
  const maxTouch = win?.navigator?.maxTouchPoints || 0;
  return /iPhone|iPad|iPod/i.test(ua) || (platform === "MacIntel" && maxTouch > 1);
}

export const IS_DESKTOP_APP = isTauriDesktop();
export const IS_PWA_EDITOR = isPwaEditor();
export const IS_CLOUD_EDITOR = IS_DESKTOP_APP || IS_PWA_EDITOR;
export const CAN_EDIT = IS_CLOUD_EDITOR || isLocalHostOnly();
