import { DEFAULT_DATA, STORAGE_KEYS } from "./js/constants.js";
import { CAN_EDIT, IS_CLOUD_EDITOR, IS_DESKTOP_APP } from "./js/env.js";
import {
  applyWeeklyResetIfNeeded,
  deepClone,
  getCurrentWeekDates,
  getLiveSlotInfo,
  normalizeData
} from "./js/schedule-model.js";
import { initTheme, markDraftDirty, showToast, state } from "./js/state.js";
import { renderHeader, renderLiveClockAndStatus, renderSchedule } from "./js/render.js";
import { populateModalFields, renderAll } from "./js/overlays.js";
import { detectLocalServer, syncFromGitHub } from "./js/publish.js";
import { bindEvents } from "./js/events.js";

function initPwaSupport() {
  if (IS_DESKTOP_APP) return;

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    state.installPromptEvent = e;
    renderHeader();
    populateModalFields();
  });

  window.addEventListener("appinstalled", () => {
    state.installPromptEvent = null;
    renderHeader();
    populateModalFields();
    showToast("Installed on your home screen");
  });

  const { protocol } = window.location;
  if (
    "serviceWorker" in navigator &&
    (protocol === "https:" || protocol === "http:")
  ) {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      // Service worker registration is optional
    });
  }
}

async function init() {
  initTheme();

  if (window.innerWidth < 680) {
    state.viewMode = "day";
  }

  let loaded = DEFAULT_DATA;
  try {
    const res = await fetch("./schedule.json", { cache: "no-store" });
    if (res.ok) {
      loaded = await res.json();
    }
  } catch {
    // Fallback to DEFAULT_DATA when opened via file://
  }

  state.publishedData = normalizeData(loaded);
  const publishedReset = applyWeeklyResetIfNeeded(state.publishedData);
  let autoResetOnLoad = false;

  if (CAN_EDIT) {
    let loadedFromDraft = false;
    try {
      const savedDraft = localStorage.getItem(STORAGE_KEYS.DRAFT);
      if (savedDraft) {
        state.data = normalizeData(JSON.parse(savedDraft));
        state.hasDraft = true;
        loadedFromDraft = true;
      } else {
        state.data = deepClone(state.publishedData);
      }
    } catch {
      state.data = deepClone(state.publishedData);
    }

    const draftReset = loadedFromDraft ? applyWeeklyResetIfNeeded(state.data) : false;
    autoResetOnLoad = draftReset || (!loadedFromDraft && publishedReset);
    if (autoResetOnLoad) {
      markDraftDirty();
    }

    const params = new URLSearchParams(window.location.search);
    if (IS_CLOUD_EDITOR || params.get("edit") === "1") {
      state.editMode = true;
      state.activeBrushId = state.data.statuses[0]?.id || "__note__";
    }
  } else {
    state.data = deepClone(state.publishedData);
    state.hasDraft = false;
    state.editMode = false;
  }

  if (IS_DESKTOP_APP) {
    try {
      const cfgRes = await fetch("./desktop-config.json", { cache: "no-store" });
      if (cfgRes.ok) {
        const cfg = await cfgRes.json();
        state.desktopConfig = { ...state.desktopConfig, ...cfg };
      }
    } catch {
      // Optional config
    }
  }

  bindEvents();
  initPwaSupport();
  renderAll();
  if (autoResetOnLoad) {
    showToast("New week started — schedule cleared");
  }

  if (IS_CLOUD_EDITOR) {
    syncFromGitHub(true);
  } else {
    detectLocalServer();
  }

  const getWeekStartStamp = () => getCurrentWeekDates(state.data).weekStartDate.getTime();
  const getLiveKey = () => {
    const live = getLiveSlotInfo(state.data);
    return `${getWeekStartStamp()}:${live.todayKey}:${live.state}:${live.slot?.id || live.nextSlot?.id || ""}`;
  };
  let lastWeekStart = getWeekStartStamp();
  let lastLiveKey = getLiveKey();

  setInterval(() => {
    const nextWeekStart = getWeekStartStamp();
    if (nextWeekStart !== lastWeekStart) {
      lastWeekStart = nextWeekStart;
      applyWeeklyResetIfNeeded(state.publishedData);
      const didReset = applyWeeklyResetIfNeeded(state.data);
      if (didReset && CAN_EDIT) {
        markDraftDirty();
        showToast("New week started — schedule cleared");
      }
      renderAll();
      lastLiveKey = getLiveKey();
      return;
    }

    renderLiveClockAndStatus();
    const nextKey = getLiveKey();
    if (nextKey !== lastLiveKey) {
      lastLiveKey = nextKey;
      renderSchedule();
    }
  }, 15000);
}

init();
