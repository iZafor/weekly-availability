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
    return seg ? `${owner}/${seg}` : `${owner}/${owner}.github.io`;
  }
  return "";
}

export function derivePagesUrlFromRepo(repo) {
  const clean = String(repo || "")
    .trim()
    .replace(/^https?:\/\/github\.com\//, "")
    .replace(/\.git$/, "")
    .replace(/\/$/, "");
  const [owner, name] = clean.split("/");
  if (!owner || !name) return "";
  if (name.toLowerCase() === `${owner.toLowerCase()}.github.io`) {
    return `https://${owner.toLowerCase()}.github.io/`;
  }
  return `https://${owner.toLowerCase()}.github.io/${name}/`;
}

export const IS_DESKTOP_APP = isTauriDesktop();
export const CAN_EDIT = IS_DESKTOP_APP || isLocalHostOnly();
