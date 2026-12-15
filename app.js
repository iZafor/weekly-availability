import { DEFAULT_DATA, STORAGE_KEYS } from "./js/constants.js";
import { CAN_EDIT, IS_DESKTOP_APP } from "./js/env.js";
import { deepClone, getLiveSlotInfo, normalizeData } from "./js/schedule-model.js";
import { initTheme, state } from "./js/state.js";
import { renderLiveClockAndStatus, renderSchedule } from "./js/render.js";
import { renderAll } from "./js/overlays.js";
import { detectLocalServer, syncFromGitHub } from "./js/publish.js";
import { bindEvents } from "./js/events.js";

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

  if (CAN_EDIT) {
    try {
      const savedDraft = localStorage.getItem(STORAGE_KEYS.DRAFT);
      if (savedDraft) {
        state.data = normalizeData(JSON.parse(savedDraft));
        state.hasDraft = true;
      } else {
        state.data = deepClone(state.publishedData);
      }
    } catch {
      state.data = deepClone(state.publishedData);
    }

    const params = new URLSearchParams(window.location.search);
    if (IS_DESKTOP_APP || params.get("edit") === "1") {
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
  renderAll();

  if (IS_DESKTOP_APP) {
    syncFromGitHub(true);
  } else {
    detectLocalServer();
  }

  const getLiveKey = () => {
    const live = getLiveSlotInfo(state.data);
    return `${live.todayKey}:${live.state}:${live.slot?.id || live.nextSlot?.id || ""}`;
  };
  let lastLiveKey = getLiveKey();

  setInterval(() => {
    renderLiveClockAndStatus();
    const nextKey = getLiveKey();
    if (nextKey !== lastLiveKey) {
      lastLiveKey = nextKey;
      renderSchedule();
    }
  }, 15000);
}

init();
