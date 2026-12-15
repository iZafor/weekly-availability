import { STORAGE_KEYS } from "./constants.js";
import { CAN_EDIT, IS_DESKTOP_APP, derivePagesUrlFromRepo } from "./env.js";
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

export async function syncFromGitHub(silent = false) {
  if (!IS_DESKTOP_APP) return false;
  const saved = getSavedGitHubCreds();
  const repo = (saved.repo || state.desktopConfig.defaultRepo || "").trim();
  const branch = (saved.branch || state.desktopConfig.defaultBranch || "main").trim();
  const filePath = (saved.path || state.desktopConfig.defaultPath || "schedule.json").trim();
  const token = (saved.token || "").trim();
  if (!repo || !repo.includes("/")) return false;

  try {
    let remoteData = null;
    if (token) {
      const apiUrl = `https://api.github.com/repos/${repo}/contents/${filePath}?ref=${encodeURIComponent(branch)}`;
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
      const rawUrl = `https://raw.githubusercontent.com/${repo}/${encodeURIComponent(branch)}/${filePath}?t=${Date.now()}`;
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

export async function pushToGitHubApi({ repo, branch, filePath, token, message }) {
  const apiBase = `https://api.github.com/repos/${repo}/contents/${filePath}`;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28"
  };

  let sha = undefined;
  const getRes = await fetch(`${apiBase}?ref=${encodeURIComponent(branch)}`, { headers });
  if (getRes.ok) {
    const existing = await getRes.json();
    sha = existing.sha;
  } else if (getRes.status !== 404) {
    const errJson = await getRes.json().catch(() => ({}));
    throw new Error(errJson.message || `GitHub returned ${getRes.status}`);
  }

  state.data.updatedAt = new Date().toISOString();
  const payloadStr = JSON.stringify(state.data, null, 2) + "\n";

  const putRes = await fetch(apiBase, {
    method: "PUT",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({
      message,
      content: encodeBase64Utf8(payloadStr),
      branch,
      ...(sha ? { sha } : {})
    })
  });

  if (!putRes.ok) {
    const errJson = await putRes.json().catch(() => ({}));
    if (putRes.status === 403) {
      throw new Error(
        "Token lacks write access. In GitHub token settings, select this repository under Repository access and set Repository permissions → Contents to Read and write."
      );
    }
    throw new Error(errJson.message || `Publish failed (${putRes.status})`);
  }

  state.publishedData = deepClone(state.data);
  clearDraft();
  renderAll();
}

export function showDesktopStatus(text, type, linkUrl = "") {
  dom.desktopStatusMsg.innerHTML = linkUrl
    ? `${escapeHtml(text)} <a href="${escapeHtml(linkUrl)}" target="_blank" rel="noopener noreferrer" class="inline-link">View Website ↗</a>`
    : escapeHtml(text);
  dom.desktopStatusMsg.className = `status-banner ${type}`;
  dom.desktopStatusMsg.hidden = false;
}

export async function publishFromDesktop(overrideCreds = null) {
  if (!IS_DESKTOP_APP || state.isPublishing) return;
  const saved = overrideCreds || getSavedGitHubCreds();
  const repo = String(saved.repo || "").trim().replace(/^https?:\/\/github\.com\//, "").replace(/\.git$/, "").replace(/\/$/, "");
  const branch = String(saved.branch || "main").trim() || "main";
  const filePath = String(saved.path || "schedule.json").trim().replace(/^\/+/, "") || "schedule.json";
  const token = String(saved.token || "").trim();

  if (!repo.includes("/") || !token) {
    openModal("quick");
    return;
  }

  try {
    localStorage.setItem(STORAGE_KEYS.GITHUB, JSON.stringify({ repo, branch, path: filePath, token }));
  } catch {
    // Ignore
  }

  state.isPublishing = true;
  dom.publishBtn.disabled = true;
  dom.desktopPublishBtn.disabled = true;
  dom.publishBtnLabel.textContent = "Publishing…";
  dom.desktopPublishBtn.textContent = "Publishing…";
  dom.desktopStatusMsg.hidden = true;

  try {
    await pushToGitHubApi({
      repo,
      branch,
      filePath,
      token,
      message: "Update weekly availability"
    });
    const pagesUrl = derivePagesUrlFromRepo(repo);
    showToast("Published! Your website updates in ~30s");
    populateModalFields();
    if (!dom.appModal.hidden) {
      showDesktopStatus("Published! Your live website updates in ~30 seconds.", "success", pagesUrl);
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
  const repo = dom.ghRepo.value.trim().replace(/^https?:\/\/github\.com\//, "").replace(/\/$/, "");
  const branch = dom.ghBranch.value.trim() || "main";
  const filePath = dom.ghPath.value.trim().replace(/^\/+/, "") || "schedule.json";
  const message = dom.ghMessage.value.trim() || "Update weekly availability";
  const token = dom.ghToken.value.trim();

  if (!repo.includes("/") || !token) {
    showGhStatus("Please enter a valid owner/repo and GitHub token.", "error");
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
    await pushToGitHubApi({ repo, branch, filePath, token, message });
    showGhStatus("Published to GitHub! Your GitHub Pages site will update within ~30 seconds.", "success");
    showToast("Schedule published to GitHub");
  } catch (err) {
    showGhStatus(`Error: ${err.message}`, "error");
  } finally {
    dom.ghPushBtn.disabled = false;
    dom.ghPushBtn.textContent = "Commit & Publish Live";
  }
}
