import { STORAGE_KEYS } from "./constants.js";
import { CAN_EDIT, IS_CLOUD_EDITOR, derivePagesUrlFromRepo, normalizeGitHubRepo } from "./env.js";
import {
  applyWeeklyResetIfNeeded,
  decodeBase64Utf8,
  deepClone,
  encodeBase64Utf8,
  escapeHtml,
  normalizeData
} from "./schedule-model.js";
import { clearDraft, dom, getSavedGitHubCreds, markDraftDirty, showToast, state } from "./state.js";
import { renderHeader } from "./render.js";
import { openModal, populateModalFields, renderAll } from "./overlays.js";

export async function detectLocalServer() {
  if (!CAN_EDIT || window.location.protocol === "file:") return;
  try {
    const res = await fetch("./__api/status", { cache: "no-store" });
    if (!res.ok) return;
    const json = await res.json();
    if (json && json.ok && json.mode === "local-server") {
      state.localServer = json;
      renderHeader();
    }
  } catch {
    // Plain static server — fallback to direct file save / GitHub Token
  }
}

export function showLocalStatus(text, type, linkUrl = "") {
  dom.localStatusMsg.innerHTML = linkUrl
    ? `${escapeHtml(text)} <a href="${escapeHtml(linkUrl)}" target="_blank" rel="noopener noreferrer" class="inline-link">Open live page ↗</a>`
    : escapeHtml(text);
  dom.localStatusMsg.className = `status-banner ${type}`;
  dom.localStatusMsg.hidden = false;
}

export async function saveViaLocalServer() {
  if (!CAN_EDIT || !state.localServer || state.isPublishing) return;
  state.isPublishing = true;
  dom.quickSaveBtn.disabled = true;
  dom.localSaveOnlyBtn.disabled = true;
  try {
    state.data.updatedAt = new Date().toISOString();
    const res = await fetch("./__api/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ schedule: state.data })
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.ok) {
      throw new Error(json.error || `Save failed (${res.status})`);
    }
    state.publishedData = deepClone(state.data);
    clearDraft();
    renderAll();
    showToast("Saved directly to schedule.json");
    if (!dom.appModal.hidden) {
      showLocalStatus("Saved directly to schedule.json on disk.", "success");
    }
  } catch (err) {
    showToast(`Save error: ${err.message}`);
    if (!dom.appModal.hidden) {
      showLocalStatus(`Error: ${err.message}`, "error");
    }
  } finally {
    state.isPublishing = false;
    dom.quickSaveBtn.disabled = false;
    dom.localSaveOnlyBtn.disabled = false;
    renderHeader();
  }
}

export async function publishViaLocalServer(customMessage = "") {
  if (!CAN_EDIT || !state.localServer || state.isPublishing) return;
  if (!state.localServer.isGitRepo || !state.localServer.remoteUrl) {
    await saveViaLocalServer();
    return;
  }

  state.isPublishing = true;
  dom.publishBtn.disabled = true;
  dom.localPublishBtn.disabled = true;
  dom.publishBtnLabel.textContent = "Publishing…";
  dom.localPublishBtn.textContent = "Publishing…";

  try {
    state.data.updatedAt = new Date().toISOString();
    const message = (customMessage || dom.localCommitMsg?.value || "Update weekly availability").trim();
    const res = await fetch("./__api/publish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ schedule: state.data, message })
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.ok) {
      throw new Error(json.error || `Publish failed (${res.status})`);
    }

    state.localServer = { ...state.localServer, ...json };
    state.publishedData = deepClone(state.data);
    clearDraft();
    renderAll();

    const summary = json.committed
      ? `Published (${json.commitHash})! GitHub Pages updating…`
      : "Synced & pushed to GitHub!";
    showToast(summary);
    if (!dom.appModal.hidden) {
      showLocalStatus(summary, "success", json.pagesUrl || "");
    }
  } catch (err) {
    showToast(`Publish failed: ${err.message}`);
    if (dom.appModal.hidden) {
      openModal("quick");
    }
    showLocalStatus(`Error: ${err.message}`, "error");
  } finally {
    state.isPublishing = false;
    dom.publishBtn.disabled = false;
    dom.localPublishBtn.disabled = false;
    dom.localPublishBtn.textContent = "Save, Commit & Push Live";
    renderHeader();
  }
}

export async function saveScheduleToFile() {
  if (!CAN_EDIT) return;
  state.data.updatedAt = new Date().toISOString();
  const payload = JSON.stringify(state.data, null, 2) + "\n";

  if (typeof window.showSaveFilePicker === "function") {
    try {
      if (!state.fileHandle) {
        state.fileHandle = await window.showSaveFilePicker({
          suggestedName: "schedule.json",
          types: [
            {
              description: "JSON schedule file",
              accept: { "application/json": [".json"] }
            }
          ]
        });
      }
      const writable = await state.fileHandle.createWritable();
      await writable.write(payload);
      await writable.close();
      state.publishedData = deepClone(state.data);
      clearDraft();
      renderAll();
      showToast("Saved directly to schedule.json");
      return;
    } catch (err) {
      if (err && err.name === "AbortError") return;
      state.fileHandle = null;
    }
  }

  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "schedule.json";
  a.click();
  URL.revokeObjectURL(url);
  showToast("Downloaded schedule.json");
}

function encodeGitHubPath(filePath) {
  return (
    String(filePath || "schedule.json")
      .trim()
      .replace(/^\/+/, "")
      .split("/")
      .filter(Boolean)
      .map(encodeURIComponent)
      .join("/") || "schedule.json"
  );
}

export async function syncFromGitHub(silent = false) {
  if (!IS_CLOUD_EDITOR) return false;
  const saved = getSavedGitHubCreds();
  const repo = normalizeGitHubRepo(saved.repo || "");
  const branch = (saved.branch || state.desktopConfig.defaultBranch || "main").trim() || "main";
  const filePath = (saved.path || state.desktopConfig.defaultPath || "schedule.json").trim().replace(/^\/+/, "") || "schedule.json";
  const encodedPath = encodeGitHubPath(filePath);
  const token = (saved.token || "").trim();
  if (!repo) return false;

  try {
    let remoteData = null;
    if (token) {
      const apiUrl = `https://api.github.com/repos/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`;
      const res = await fetch(apiUrl, {
        cache: "no-store",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28"
        }
      });
      if (res.ok) {
        const json = await res.json();
        if (json.content) {
          remoteData = JSON.parse(decodeBase64Utf8(json.content));
        }
      }
    }

    if (!remoteData) {
      const rawUrl = `https://raw.githubusercontent.com/${repo}/${encodeURIComponent(branch)}/${encodedPath}?t=${Date.now()}`;
      const rawRes = await fetch(rawUrl, { cache: "no-store" });
      if (rawRes.ok) {
        remoteData = await rawRes.json();
      }
    }

    if (!remoteData) {
      if (!silent) showToast("Could not load live schedule from GitHub");
      return false;
    }

    state.publishedData = normalizeData(remoteData);
    const didReset = applyWeeklyResetIfNeeded(state.publishedData);
    const shouldReplaceData = !state.hasDraft || !silent;
    if (shouldReplaceData) {
      state.data = deepClone(state.publishedData);
      if (didReset) {
        markDraftDirty();
      } else {
        clearDraft();
      }
      renderAll();
    }
    if (didReset && shouldReplaceData) {
      showToast("New week started — schedule cleared");
    } else if (!silent) {
      showToast("Synced latest live schedule");
    }
    return true;
  } catch {
    if (!silent) showToast("Offline — using local schedule");
    return false;
  }
}

const DEFAULT_SITE_FILES = [
  "index.html",
  "editor.html",
  "styles.css",
  "app.js",
  "favicon.svg",
  "manifest.webmanifest",
  "editor.webmanifest",
  "sw.js",
  "js/constants.js",
  "js/env.js",
  "js/events.js",
  "js/overlays.js",
  "js/publish.js",
  "js/render.js",
  "js/schedule-model.js",
  "js/state.js",
  "icons/icon-180.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png"
];

const BINARY_FILE_RE = /\.(png|jpe?g|gif|webp|ico|woff2?|ttf|eot|pdf)$/i;

export function isBinaryPath(filePath) {
  return BINARY_FILE_RE.test(String(filePath || ""));
}

function encodeBase64Bytes(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function buildPagesWorkflowYaml(branch = "main", baseDir = "") {
  const cleanBranch = String(branch || "main").trim() || "main";
  const deployPath = String(baseDir || "").trim().replace(/^\/+|\/+$/g, "") || ".";
  return [
    "name: Deploy to GitHub Pages",
    "",
    "on:",
    "  push:",
    "    branches:",
    `      - ${JSON.stringify(cleanBranch)}`,
    "  workflow_dispatch:",
    "",
    "permissions:",
    "  contents: read",
    "  pages: write",
    "  id-token: write",
    "",
    "concurrency:",
    "  group: pages",
    "  cancel-in-progress: true",
    "",
    "jobs:",
    "  deploy:",
    "    environment:",
    "      name: github-pages",
    "      url: ${{ steps.deployment.outputs.page_url }}",
    "    runs-on: ubuntu-latest",
    "    steps:",
    "      - name: Checkout",
    "        uses: actions/checkout@v4",
    "      - name: Configure Pages",
    "        uses: actions/configure-pages@v5",
    "      - name: Upload site",
    "        uses: actions/upload-pages-artifact@v3",
    "        with:",
    `          path: ${JSON.stringify(deployPath)}`,
    "      - name: Deploy",
    "        id: deployment",
    "        uses: actions/deploy-pages@v4",
    ""
  ].join("\n");
}

function getBaseDir(filePath) {
  const clean = String(filePath || "schedule.json").trim().replace(/^\/+/, "");
  const idx = clean.lastIndexOf("/");
  return idx === -1 ? "" : clean.slice(0, idx + 1);
}

function formatGitHubError(status, errJson, repo, branch, fallback = "Publish failed") {
  if (status === 401) {
    return "Invalid or expired GitHub access key. Generate a new key with Contents: Read and write permission.";
  }
  if (status === 403) {
    return `Access key lacks write permission on "${repo}". In GitHub token settings, select this repository under Repository access and set Repository permissions → Contents to Read and write.`;
  }
  if (status === 404) {
    return `Repository "${repo}" or branch "${branch}" was not found. Check the owner/repo name, branch under Advanced options, and make sure your access key has access to this repository.`;
  }
  if (status === 409) {
    return "Schedule changed on GitHub since your last sync. Click Sync Live and try publishing again.";
  }
  return errJson?.message || `${fallback} (${status})`;
}

async function loadLocalSiteFiles() {
  let fileList = DEFAULT_SITE_FILES;
  try {
    const manifestRes = await fetch("./site-manifest.json", { cache: "no-store" });
    if (manifestRes.ok) {
      const manifest = await manifestRes.json();
      if (Array.isArray(manifest?.files) && manifest.files.length) {
        fileList = manifest.files;
      }
    }
  } catch {
    // Fall back to built-in DEFAULT_SITE_FILES list
  }

  const fetched = await Promise.all(
    fileList.map(async (relPath) => {
      const res = await fetch(`./${relPath}`, { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`Could not load bundled app file "${relPath}" (${res.status})`);
      }
      if (isBinaryPath(relPath)) {
        return {
          path: relPath,
          encoding: "base64",
          content: encodeBase64Bytes(await res.arrayBuffer())
        };
      }
      return { path: relPath, encoding: "utf-8", content: await res.text() };
    })
  );

  if (!fetched.some((f) => f.path === ".nojekyll")) {
    fetched.push({ path: ".nojekyll", encoding: "utf-8", content: "\n" });
  }
  return fetched;
}

async function bootstrapSiteFiles({ repo, branch, baseDir, headers }) {
  const repoApi = `https://api.github.com/repos/${repo}`;
  const encodedBranch = encodeGitHubPath(branch);

  let headSha = "";
  let baseTreeSha = "";

  const refRes = await fetch(`${repoApi}/git/ref/heads/${encodedBranch}`, { headers });
  if (refRes.ok) {
    const refJson = await refRes.json();
    headSha = refJson?.object?.sha || "";
  } else if (refRes.status === 409 || refRes.status === 404) {
    let isEmptyRepo = refRes.status === 409;
    if (refRes.status === 404) {
      const repoRes = await fetch(repoApi, { headers });
      if (!repoRes.ok) {
        const errJson = await repoRes.json().catch(() => ({}));
        throw new Error(formatGitHubError(repoRes.status, errJson, repo, branch, "Could not access repository"));
      }
      const repoJson = await repoRes.json().catch(() => ({}));
      if (repoJson.size === 0) {
        isEmptyRepo = true;
      } else {
        const defaultBranch = repoJson.default_branch || "main";
        throw new Error(
          `Branch "${branch}" was not found in "${repo}" (default branch is "${defaultBranch}"). Update Branch under Advanced options.`
        );
      }
    }

    if (isEmptyRepo) {
      const initPath = encodeGitHubPath(`${baseDir}.nojekyll`);
      const initRes = await fetch(`${repoApi}/contents/${initPath}`, {
        method: "PUT",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          message: "Initialize Weekly Availability repository",
          content: encodeBase64Utf8("\n"),
          branch
        })
      });
      if (!initRes.ok) {
        const errJson = await initRes.json().catch(() => ({}));
        throw new Error(formatGitHubError(initRes.status, errJson, repo, branch, "Failed to initialize repository"));
      }
      const initJson = await initRes.json().catch(() => ({}));
      headSha = initJson?.commit?.sha || "";
      baseTreeSha = initJson?.commit?.tree?.sha || "";
    }
  } else {
    const errJson = await refRes.json().catch(() => ({}));
    throw new Error(formatGitHubError(refRes.status, errJson, repo, branch, "Could not read repository branch"));
  }

  if (!headSha) {
    const retryRefRes = await fetch(`${repoApi}/git/ref/heads/${encodedBranch}`, { headers });
    if (!retryRefRes.ok) {
      const errJson = await retryRefRes.json().catch(() => ({}));
      throw new Error(formatGitHubError(retryRefRes.status, errJson, repo, branch, "Could not resolve repository branch"));
    }
    const retryRefJson = await retryRefRes.json();
    headSha = retryRefJson?.object?.sha || "";
  }

  if (!baseTreeSha) {
    const commitRes = await fetch(`${repoApi}/git/commits/${headSha}`, { headers });
    if (!commitRes.ok) {
      const errJson = await commitRes.json().catch(() => ({}));
      throw new Error(formatGitHubError(commitRes.status, errJson, repo, branch, "Could not read latest commit"));
    }
    const commitJson = await commitRes.json();
    baseTreeSha = commitJson?.tree?.sha || "";
  }

  const siteFiles = await loadLocalSiteFiles();
  const treeEntries = await Promise.all(
    siteFiles.map(async ({ path, content, encoding }) => {
      if (encoding === "base64") {
        const blobRes = await fetch(`${repoApi}/git/blobs`, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ content, encoding: "base64" })
        });
        if (!blobRes.ok) {
          const errJson = await blobRes.json().catch(() => ({}));
          throw new Error(
            formatGitHubError(blobRes.status, errJson, repo, branch, `Failed to upload asset "${path}"`)
          );
        }
        const blobJson = await blobRes.json();
        return {
          path: `${baseDir}${path}`,
          mode: "100644",
          type: "blob",
          sha: blobJson.sha
        };
      }
      return {
        path: `${baseDir}${path}`,
        mode: "100644",
        type: "blob",
        content
      };
    })
  );

  const treeRes = await fetch(`${repoApi}/git/trees`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({
      base_tree: baseTreeSha,
      tree: treeEntries
    })
  });
  if (!treeRes.ok) {
    const errJson = await treeRes.json().catch(() => ({}));
    throw new Error(formatGitHubError(treeRes.status, errJson, repo, branch, "Failed to upload website files"));
  }
  const treeJson = await treeRes.json();

  const newCommitRes = await fetch(`${repoApi}/git/commits`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({
      message: "Publish Weekly Availability website",
      tree: treeJson.sha,
      parents: [headSha]
    })
  });
  if (!newCommitRes.ok) {
    const errJson = await newCommitRes.json().catch(() => ({}));
    throw new Error(formatGitHubError(newCommitRes.status, errJson, repo, branch, "Failed to create commit"));
  }
  const newCommitJson = await newCommitRes.json();

  const patchRefRes = await fetch(`${repoApi}/git/refs/heads/${encodedBranch}`, {
    method: "PATCH",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ sha: newCommitJson.sha })
  });
  if (!patchRefRes.ok) {
    const errJson = await patchRefRes.json().catch(() => ({}));
    throw new Error(formatGitHubError(patchRefRes.status, errJson, repo, branch, "Failed to update branch"));
  }
}

async function ensurePagesWorkflow({ repo, branch, baseDir, headers }) {
  const repoApi = `https://api.github.com/repos/${repo}`;
  const workflowsDirPath = encodeGitHubPath(".github/workflows");

  try {
    const listRes = await fetch(`${repoApi}/contents/${workflowsDirPath}?ref=${encodeURIComponent(branch)}`, {
      headers
    });
    if (listRes.ok) {
      const entries = await listRes.json().catch(() => null);
      const hasWorkflowFile = Array.isArray(entries)
        ? entries.some((item) => item && /\.ya?ml$/i.test(String(item.name || "")))
        : true;
      if (hasWorkflowFile) {
        return { exists: true, created: false, missingPermission: false };
      }
    } else if (listRes.status !== 404) {
      return { exists: false, created: false, missingPermission: false };
    }

    const workflowPath = encodeGitHubPath(".github/workflows/pages.yml");
    const putRes = await fetch(`${repoApi}/contents/${workflowPath}`, {
      method: "PUT",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "Add GitHub Pages deployment workflow",
        content: encodeBase64Utf8(buildPagesWorkflowYaml(branch, baseDir)),
        branch
      })
    });
    if (putRes.ok) {
      return { exists: true, created: true, missingPermission: false };
    }
    if (putRes.status === 403 || putRes.status === 404 || putRes.status === 422) {
      return { exists: false, created: false, missingPermission: true };
    }
  } catch {
    // Best-effort — never block publishing the static website and schedule
  }
  return { exists: false, created: false, missingPermission: false };
}

async function ensurePagesWorkflowMode({ repo, headers }) {
  const pagesApi = `https://api.github.com/repos/${repo}/pages`;
  try {
    const getRes = await fetch(pagesApi, { headers });
    if (getRes.ok) {
      const pagesJson = await getRes.json().catch(() => ({}));
      return { configured: pagesJson?.build_type === "workflow", alreadyConfigured: true };
    }
    if (getRes.status === 404) {
      const postRes = await fetch(pagesApi, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ build_type: "workflow" })
      });
      return { configured: postRes.ok, alreadyConfigured: false };
    }
  } catch {
    // Best-effort — Pages creation requires Pages + Administration write permissions
  }
  return { configured: false, alreadyConfigured: false };
}

async function triggerPagesWorkflowDispatch({ repo, branch, headers }) {
  const dispatchApi = `https://api.github.com/repos/${repo}/actions/workflows/pages.yml/dispatches`;
  try {
    await fetch(dispatchApi, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ ref: branch })
    });
  } catch {
    // Best-effort — schedule.json PUT already triggers on: push
  }
}

export async function pushToGitHubApi({ repo, branch, filePath, token, message }) {
  const encodedPath = encodeGitHubPath(filePath);
  const baseDir = getBaseDir(filePath);
  const indexApi = `https://api.github.com/repos/${repo}/contents/${encodeGitHubPath(`${baseDir}index.html`)}`;
  const apiBase = `https://api.github.com/repos/${repo}/contents/${encodedPath}`;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28"
  };

  let bootstrapped = false;

  // Check whether the static website is already present in this repo; if not, publish the full site first.
  const indexRes = await fetch(`${indexApi}?ref=${encodeURIComponent(branch)}`, { headers });
  if (indexRes.status === 404) {
    await bootstrapSiteFiles({ repo, branch, baseDir, headers });
    bootstrapped = true;
  } else if (!indexRes.ok) {
    const errJson = await indexRes.json().catch(() => ({}));
    throw new Error(formatGitHubError(indexRes.status, errJson, repo, branch, "GitHub returned an error"));
  }

  // Ensure a GitHub Pages Actions workflow exists BEFORE committing schedule.json via the Contents API,
  // because Git Data API ref updates (PATCH /git/refs) do not trigger push workflows while Contents PUT does.
  const workflow = await ensurePagesWorkflow({ repo, branch, baseDir, headers });
  let pagesResult = { configured: false, alreadyConfigured: false };
  if (workflow.exists && (bootstrapped || workflow.created)) {
    pagesResult = await ensurePagesWorkflowMode({ repo, headers });
  }

  let sha = undefined;
  const getRes = await fetch(`${apiBase}?ref=${encodeURIComponent(branch)}`, { headers });
  if (getRes.ok) {
    const existing = await getRes.json();
    sha = existing.sha;
  } else if (getRes.status !== 404) {
    const errJson = await getRes.json().catch(() => ({}));
    throw new Error(formatGitHubError(getRes.status, errJson, repo, branch, "GitHub returned an error"));
  }

  state.data.updatedAt = new Date().toISOString();
  const payloadStr = JSON.stringify(state.data, null, 2) + "\n";

  const putRes = await fetch(apiBase, {
    method: "PUT",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({
      message: bootstrapped ? "Publish Weekly Availability schedule" : message,
      content: encodeBase64Utf8(payloadStr),
      branch,
      ...(sha ? { sha } : {})
    })
  });

  if (!putRes.ok) {
    const errJson = await putRes.json().catch(() => ({}));
    throw new Error(formatGitHubError(putRes.status, errJson, repo, branch));
  }

  if (workflow.created) {
    await triggerPagesWorkflowDispatch({ repo, branch, headers });
  }

  state.publishedData = deepClone(state.data);
  clearDraft();
  renderAll();
  return {
    bootstrapped,
    workflowExists: workflow.exists,
    workflowCreated: workflow.created,
    workflowMissingPermission: workflow.missingPermission,
    pagesConfigured: Boolean(pagesResult?.configured)
  };
}

function formatPublishSuccess({ repo, branch, pagesUrl, result }) {
  const pagesSettingsUrl = `https://github.com/${repo}/settings/pages`;
  const actionsUrl = `https://github.com/${repo}/actions`;
  const siteLink = pagesUrl ? [{ label: "View Website ↗", url: pagesUrl }] : [];

  if (result?.bootstrapped) {
    if (result.workflowExists && result.pagesConfigured) {
      return {
        toast: "Published website, workflow & schedule!",
        text: "Published the full Weekly Availability website, GitHub Pages workflow, and schedule! GitHub Actions is deploying your live site now.",
        links: [{ label: "Actions ↗", url: actionsUrl }, ...siteLink]
      };
    }
    if (result.workflowExists) {
      return {
        toast: "Published website, workflow & schedule!",
        text: "Published the full Weekly Availability website, GitHub Pages workflow, and schedule! Enable GitHub Pages (Source → GitHub Actions) once if this is a new repo.",
        links: [
          { label: "Pages Settings ↗", url: pagesSettingsUrl },
          { label: "Actions ↗", url: actionsUrl },
          ...siteLink
        ]
      };
    }
    return {
      toast: "Published full website & schedule!",
      text: `Published the full website and schedule! To deploy via GitHub Actions, enable Workflows: Read and write on your access key and publish again — or set GitHub Pages to Deploy from a branch (${branch}).`,
      links: [{ label: "Pages Settings ↗", url: pagesSettingsUrl }, ...siteLink]
    };
  }

  if (result?.workflowCreated) {
    if (result.pagesConfigured) {
      return {
        toast: "Published & added Pages workflow!",
        text: "Published schedule and added the GitHub Pages workflow! GitHub Actions is deploying your live site now.",
        links: [{ label: "Actions ↗", url: actionsUrl }, ...siteLink]
      };
    }
    return {
      toast: "Published & added Pages workflow!",
      text: "Published schedule and added the GitHub Pages workflow! Make sure Settings → Pages Source is set to GitHub Actions.",
      links: [
        { label: "Pages Settings ↗", url: pagesSettingsUrl },
        { label: "Actions ↗", url: actionsUrl },
        ...siteLink
      ]
    };
  }

  return {
    toast: "Published! Your website updates in ~30s",
    text: "Published! Your live website updates in ~30 seconds.",
    links: siteLink
  };
}

export function showDesktopStatus(text, type, links = []) {
  const linkList = typeof links === "string" ? (links ? [{ label: "View Website ↗", url: links }] : []) : links;
  const linkHtml = linkList
    .filter((l) => l && l.url && l.label)
    .map(
      (l) =>
        ` <a href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer" class="inline-link">${escapeHtml(l.label)}</a>`
    )
    .join(" · ");
  dom.desktopStatusMsg.innerHTML = `${escapeHtml(text)}${linkHtml}`;
  dom.desktopStatusMsg.className = `status-banner ${type}`;
  dom.desktopStatusMsg.hidden = false;
}

export async function publishFromDesktop(overrideCreds = null) {
  if (!IS_CLOUD_EDITOR || state.isPublishing) return;
  const saved = overrideCreds || getSavedGitHubCreds();
  const repo = normalizeGitHubRepo(saved.repo || "");
  const branch = String(saved.branch || "main").trim() || "main";
  const filePath = String(saved.path || "schedule.json").trim().replace(/^\/+/, "") || "schedule.json";
  const token = String(saved.token || "").trim();

  if (!repo || !token) {
    if (dom.appModal.hidden) {
      openModal("quick");
    }
    if (overrideCreds) {
      showDesktopStatus(
        "Please enter a valid GitHub repository (e.g. username/weekly-availability or full GitHub URL) and access key.",
        "error"
      );
    }
    return;
  }

  state.isPublishing = true;
  dom.publishBtn.disabled = true;
  dom.desktopPublishBtn.disabled = true;
  dom.publishBtnLabel.textContent = "Publishing…";
  dom.desktopPublishBtn.textContent = "Publishing…";
  dom.desktopStatusMsg.hidden = true;

  try {
    const result = await pushToGitHubApi({
      repo,
      branch,
      filePath,
      token,
      message: "Update weekly availability"
    });
    try {
      localStorage.setItem(STORAGE_KEYS.GITHUB, JSON.stringify({ repo, branch, path: filePath, token }));
    } catch {
      // Ignore
    }
    const pagesUrl = derivePagesUrlFromRepo(repo);
    populateModalFields();
    const feedback = formatPublishSuccess({ repo, branch, pagesUrl, result });
    showToast(feedback.toast);
    if (!dom.appModal.hidden) {
      showDesktopStatus(feedback.text, "success", feedback.links);
    }
  } catch (err) {
    showToast(`Publish failed: ${err.message}`);
    if (dom.appModal.hidden) {
      openModal("quick");
    }
    showDesktopStatus(`Could not publish: ${err.message}`, "error");
  } finally {
    state.isPublishing = false;
    dom.publishBtn.disabled = false;
    dom.desktopPublishBtn.disabled = false;
    dom.desktopPublishBtn.textContent = "Save & Publish Live";
    renderHeader();
  }
}

export function showGhStatus(text, type) {
  dom.ghStatusMsg.textContent = text;
  dom.ghStatusMsg.className = `status-banner ${type}`;
  dom.ghStatusMsg.hidden = false;
}

export async function handleGitHubPublish(e) {
  e.preventDefault();
  const repo = normalizeGitHubRepo(dom.ghRepo.value);
  const branch = dom.ghBranch.value.trim() || "main";
  const filePath = dom.ghPath.value.trim().replace(/^\/+/, "") || "schedule.json";
  const message = dom.ghMessage.value.trim() || "Update weekly availability";
  const token = dom.ghToken.value.trim();

  if (!repo || !token) {
    showGhStatus("Please enter a valid owner/repo (or GitHub URL) and access token.", "error");
    return;
  }

  if (dom.ghRemember.checked) {
    try {
      localStorage.setItem(STORAGE_KEYS.GITHUB, JSON.stringify({ repo, branch, path: filePath, token }));
    } catch {
      // Ignore
    }
  } else {
    localStorage.removeItem(STORAGE_KEYS.GITHUB);
  }

  dom.ghPushBtn.disabled = true;
  dom.ghPushBtn.textContent = "Publishing…";
  dom.ghStatusMsg.hidden = true;

  try {
    const result = await pushToGitHubApi({ repo, branch, filePath, token, message });
    const pagesUrl = derivePagesUrlFromRepo(repo);
    const feedback = formatPublishSuccess({ repo, branch, pagesUrl, result });
    showGhStatus(feedback.text, "success");
    showToast(feedback.toast);
  } catch (err) {
    showGhStatus(`Error: ${err.message}`, "error");
  } finally {
    dom.ghPushBtn.disabled = false;
    dom.ghPushBtn.textContent = "Commit & Publish Live";
  }
}
