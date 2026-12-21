import { COLOR_PRESETS, PRESET_SLOTS, STORAGE_KEYS } from "./constants.js";
import { CAN_EDIT, IS_CLOUD_EDITOR, IS_DESKTOP_APP } from "./env.js";
import {
  computeStatusStats,
  createNextSlot,
  deepClone,
  getCellStatusId,
  getOrderedVisibleDays,
  getStatusById,
  normalizeData,
  removeSlotFromData,
  removeStatusFromData,
  sanitizeColor,
  sortSlotsByTime,
  toggleSlotAllDaysInData,
  toggleSlotDayInData,
  toggleVisibleDayInData
} from "./schedule-model.js";
import {
  clearDraft,
  dom,
  getSavedGitHubCreds,
  markDraftDirty,
  setCellStatus,
  setTheme,
  showToast,
  state,
  syncSettingsControls,
  toggleTheme
} from "./state.js";
import {
  renderBalanceBar,
  renderDayFocusView,
  renderHeader,
  renderLiveClockAndStatus,
  renderSchedule,
  renderStatusDeck,
  updateChipsRailOverflow
} from "./render.js";
import {
  closeCellPopover,
  closeColorGuide,
  closeModal,
  openCellPopover,
  openColorGuide,
  openModal,
  populateModalFields,
  renderAll,
  renderSlotEditor,
  switchModalTab
} from "./overlays.js";
import {
  handleGitHubPublish,
  publishFromDesktop,
  publishViaLocalServer,
  saveScheduleToFile,
  saveViaLocalServer,
  syncFromGitHub
} from "./publish.js";

export function setEditMode(enabled) {
  if (!CAN_EDIT) {
    state.editMode = false;
    return;
  }
  state.editMode = enabled;
  closeCellPopover();
  if (enabled) {
    state.spotlightStatusId = null;
    if (!state.activeBrushId) {
      state.activeBrushId = state.data.statuses[0]?.id || "__note__";
    }
  }
  renderAll();
}

export function applyBrushToCell(dayKey, slotId) {
  if (!state.editMode || state.activeBrushId === "__note__") return;
  const target = state.activeBrushId === "__eraser__" ? null : state.activeBrushId;
  if (getCellStatusId(state.data, dayKey, slotId) === target) return;
  setCellStatus(dayKey, slotId, target);
  renderStatusDeck();
  renderSchedule();
  renderLiveClockAndStatus();
}

async function triggerPwaInstall() {
  const promptEvent = state.installPromptEvent;
  if (!promptEvent) return;
  state.installPromptEvent = null;
  try {
    promptEvent.prompt();
    await promptEvent.userChoice;
  } catch {
    // Ignore dismissed or cancelled install prompts
  }
  renderHeader();
  populateModalFields();
}

function bindHeaderEvents() {
  dom.themeToggleBtn.addEventListener("click", toggleTheme);
  dom.colorGuideBtn.addEventListener("click", () => {
    if (dom.colorGuideDrawer.hidden) openColorGuide();
    else closeColorGuide();
  });
  dom.closeDrawerBtn.addEventListener("click", closeColorGuide);
  dom.drawerBackdrop.addEventListener("click", closeColorGuide);
  dom.popoverBackdrop.addEventListener("click", closeCellPopover);

  dom.editModeBtn.addEventListener("click", () => setEditMode(!state.editMode));
  if (dom.installPwaBtn) {
    dom.installPwaBtn.addEventListener("click", triggerPwaInstall);
  }
  dom.desktopSyncBtn.addEventListener("click", () => {
    if (state.hasDraft && !confirm("Reload live schedule from your website? Unsaved changes will be replaced.")) {
      return;
    }
    syncFromGitHub(false);
  });
  dom.quickSaveBtn.addEventListener("click", () => saveViaLocalServer());
  dom.publishBtn.addEventListener("click", () => {
    if (IS_CLOUD_EDITOR) {
      const saved = getSavedGitHubCreds();
      if (saved.repo && saved.token) {
        publishFromDesktop(saved);
      } else {
        openModal("quick");
      }
      return;
    }
    if (state.localServer) {
      publishViaLocalServer();
      return;
    }
    const saved = getSavedGitHubCreds();
    const hasSavedToken = Boolean(saved.token && saved.repo);
    openModal(hasSavedToken ? "github" : "quick");
  });
  dom.settingsBtn.addEventListener("click", () => openModal("settings"));
  dom.discardDraftBtn.addEventListener("click", () => {
    if (!confirm("Reset your unsaved draft back to the published schedule?")) return;
    state.data = deepClone(state.publishedData);
    clearDraft();
    renderAll();
    showToast("Draft reset to published schedule");
  });
}

function bindDeckEvents() {
  document.querySelectorAll(".view-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      state.viewMode = tab.dataset.view;
      closeCellPopover();
      renderSchedule();
    });
  });

  dom.clearFilterBtn.addEventListener("click", () => {
    state.spotlightStatusId = null;
    renderStatusDeck();
    renderSchedule();
  });

  const handleDeckChipClick = (e) => {
    const chip = e.target.closest(".status-chip");
    if (!chip || !chip.dataset.statusId) return;
    const sid = chip.dataset.statusId;

    if (state.editMode) {
      state.activeBrushId = sid;
      renderStatusDeck();
    } else {
      state.spotlightStatusId = state.spotlightStatusId === sid ? null : sid;
      renderStatusDeck();
      renderSchedule();
    }
  };

  dom.statusChips.addEventListener("click", handleDeckChipClick);
  dom.editToolsGroup.addEventListener("click", handleDeckChipClick);

  dom.statusChips.addEventListener("scroll", updateChipsRailOverflow, { passive: true });
  window.addEventListener("resize", updateChipsRailOverflow);
  dom.chipsScrollLeft.addEventListener("click", () => {
    dom.statusChips.scrollBy({ left: -220, behavior: "smooth" });
  });
  dom.chipsScrollRight.addEventListener("click", () => {
    dom.statusChips.scrollBy({ left: 220, behavior: "smooth" });
  });

  dom.dayPickerBar.addEventListener("click", (e) => {
    const pill = e.target.closest("[data-select-day]");
    if (!pill) return;
    state.selectedDayKey = pill.dataset.selectDay;
    closeCellPopover();
    renderDayFocusView(getOrderedVisibleDays(state.data));
  });
}

function loadPresetSlots(confirmIfNonEmpty = true) {
  if (!CAN_EDIT) return;
  if (
    confirmIfNonEmpty &&
    (state.data.slots || []).length > 0 &&
    !confirm("Replace current time slots with the 6 preset windows (8:00 AM – 5:50 PM)?")
  ) {
    return;
  }
  state.data.slots = deepClone(PRESET_SLOTS);
  markDraftDirty();
  renderSlotEditor();
  renderAll();
  showToast("Loaded 6 preset time slots");
}

function handleEmptyStateAction(target) {
  if (target.closest("[data-open-slots]")) {
    openModal("slots");
    return true;
  }
  if (target.closest("[data-start-editing]")) {
    if (CAN_EDIT) {
      setEditMode(true);
      openModal("slots");
    }
    return true;
  }
  if (target.closest("[data-load-preset-slots]")) {
    loadPresetSlots(false);
    return true;
  }
  return false;
}

function bindGridEvents() {
  let touchTapStart = null;

  function handleGridCellAction(target, { isMouseDown = false, event = null } = {}) {
    const enableBtn = target.closest("[data-enable-slot-day]");
    if (enableBtn && state.editMode) {
      if (event) event.preventDefault();
      const [slotId, dayKey] = enableBtn.dataset.enableSlotDay.split(":");
      const slot = state.data.slots.find((s) => s.id === slotId);
      if (slot) {
        if (!Array.isArray(slot.days)) {
          slot.days = getOrderedVisibleDays(state.data).map((d) => d.key);
        }
        if (!slot.days.includes(dayKey)) {
          slot.days.push(dayKey);
        }
        slot.enabled = true;
        markDraftDirty();
        renderAll();
      }
      return;
    }

    const noteBtn = target.closest("[data-note-cell]");
    const cell = target.closest(".slot-cell");
    if (!cell) return;

    if (noteBtn) {
      if (event) event.stopPropagation();
      openCellPopover(cell.dataset.day, cell.dataset.slot, cell, true);
      return;
    }

    if (state.editMode) {
      if (event && isMouseDown) event.preventDefault();
      if (state.activeBrushId === "__note__") {
        openCellPopover(cell.dataset.day, cell.dataset.slot, cell, true);
        return;
      }
      closeCellPopover();
      if (isMouseDown) {
        state.isPainting = true;
      }
      applyBrushToCell(cell.dataset.day, cell.dataset.slot);
    } else {
      openCellPopover(cell.dataset.day, cell.dataset.slot, cell);
    }
  }

  dom.scheduleGrid.addEventListener("click", (e) => {
    handleEmptyStateAction(e.target);
  });

  dom.scheduleGrid.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch") {
      touchTapStart = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
      return;
    }
    if (e.button !== 0) return;
    handleGridCellAction(e.target, { isMouseDown: true, event: e });
  });

  dom.scheduleGrid.addEventListener("pointerup", (e) => {
    if (e.pointerType === "touch" && touchTapStart && touchTapStart.pointerId === e.pointerId) {
      const dx = Math.abs(e.clientX - touchTapStart.x);
      const dy = Math.abs(e.clientY - touchTapStart.y);
      touchTapStart = null;
      if (dx < 10 && dy < 10) {
        handleGridCellAction(e.target, { isMouseDown: false, event: e });
      }
    }
    state.isPainting = false;
  });

  dom.scheduleGrid.addEventListener("pointercancel", () => {
    touchTapStart = null;
    state.isPainting = false;
  });

  dom.scheduleGrid.addEventListener("mouseover", (e) => {
    if (!state.isPainting || !state.editMode || state.activeBrushId === "__note__") return;
    const cell = e.target.closest(".slot-cell");
    if (!cell) return;
    applyBrushToCell(cell.dataset.day, cell.dataset.slot);
  });

  window.addEventListener("pointerup", () => {
    state.isPainting = false;
  });

  window.addEventListener("mouseup", () => {
    state.isPainting = false;
  });

  dom.scheduleGrid.addEventListener("contextmenu", (e) => {
    const cell = e.target.closest(".slot-cell");
    if (!cell) return;
    e.preventDefault();
    openCellPopover(cell.dataset.day, cell.dataset.slot, cell, state.editMode);
  });

  dom.scheduleGrid.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const noteBtn = e.target.closest("[data-note-cell]");
    const cell = e.target.closest(".slot-cell");
    if (!cell) return;
    e.preventDefault();
    if (noteBtn || (state.editMode && state.activeBrushId === "__note__")) {
      openCellPopover(cell.dataset.day, cell.dataset.slot, cell, true);
      return;
    }
    if (state.editMode) {
      applyBrushToCell(cell.dataset.day, cell.dataset.slot);
    } else {
      openCellPopover(cell.dataset.day, cell.dataset.slot, cell);
    }
  });

  dom.dayFocusView.addEventListener("click", (e) => {
    if (handleEmptyStateAction(e.target)) return;
    const noteBtn = e.target.closest("[data-note-cell]");
    const card = e.target.closest(".day-slot-card");
    if (!card) return;
    if (noteBtn) {
      e.stopPropagation();
      openCellPopover(card.dataset.day, card.dataset.slot, card, true);
      return;
    }
    if (state.editMode) {
      if (state.activeBrushId === "__note__") {
        openCellPopover(card.dataset.day, card.dataset.slot, card, true);
        return;
      }
      closeCellPopover();
      applyBrushToCell(card.dataset.day, card.dataset.slot);
    } else {
      openCellPopover(card.dataset.day, card.dataset.slot, card, false);
    }
  });

  dom.dayFocusView.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const noteBtn = e.target.closest("[data-note-cell]");
    const card = e.target.closest(".day-slot-card");
    if (!card) return;
    e.preventDefault();
    if (noteBtn || (state.editMode && state.activeBrushId === "__note__")) {
      openCellPopover(card.dataset.day, card.dataset.slot, card, true);
      return;
    }
    if (state.editMode) {
      applyBrushToCell(card.dataset.day, card.dataset.slot);
    } else {
      openCellPopover(card.dataset.day, card.dataset.slot, card, false);
    }
  });

  dom.cellPopover.addEventListener("click", (e) => {
    if (e.target.closest("[data-close-popover]")) {
      closeCellPopover();
      return;
    }
    const swatchBtn = e.target.closest("[data-pop-set-status]");
    if (swatchBtn && state.popoverCell) {
      const nextStatus = swatchBtn.dataset.popSetStatus || null;
      const { dayKey, slotId, anchorEl } = state.popoverCell;
      setCellStatus(dayKey, slotId, nextStatus);
      renderAll();
      const updatedAnchor =
        document.querySelector(`[data-day="${dayKey}"][data-slot="${slotId}"]`) || anchorEl;
      openCellPopover(dayKey, slotId, updatedAnchor);
    }
  });

  document.addEventListener("pointerdown", (e) => {
    if (dom.cellPopover.hidden) return;
    if (dom.cellPopover.contains(e.target)) return;
    if (e.target.closest(".slot-cell") || e.target.closest(".day-slot-card")) return;
    closeCellPopover();
  });
}

function bindDrawerEvents() {
  dom.drawerStatusList.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const spotlightCard = e.target.closest("[data-guide-spotlight]");
    if (spotlightCard && !state.editMode) {
      e.preventDefault();
      const sid = spotlightCard.dataset.guideSpotlight;
      state.spotlightStatusId = state.spotlightStatusId === sid ? null : sid;
      renderAll();
    }
  });

  dom.drawerStatusList.addEventListener("click", (e) => {
    const spotlightCard = e.target.closest("[data-guide-spotlight]");
    if (spotlightCard && !state.editMode) {
      const sid = spotlightCard.dataset.guideSpotlight;
      state.spotlightStatusId = state.spotlightStatusId === sid ? null : sid;
      renderAll();
      return;
    }

    const presetBtn = e.target.closest("[data-preset-color]");
    if (presetBtn && state.editMode) {
      const status = getStatusById(state.data, presetBtn.dataset.presetStatus);
      if (status) {
        status.color = presetBtn.dataset.presetColor;
        markDraftDirty();
        renderAll();
      }
      return;
    }

    const delBtn = e.target.closest("[data-delete-status]");
    if (delBtn && state.editMode) {
      const sid = delBtn.dataset.deleteStatus;
      removeStatusFromData(state.data, sid);
      if (state.activeBrushId === sid) {
        state.activeBrushId = state.data.statuses[0]?.id || "__note__";
      }
      markDraftDirty();
      renderAll();
    }
  });

  dom.drawerStatusList.addEventListener("input", (e) => {
    const field = e.target.dataset.field;
    const sid = e.target.dataset.statusId;
    if (!field || !sid) return;
    const status = getStatusById(state.data, sid);
    if (!status) return;

    status[field] = e.target.value;
    markDraftDirty();

    renderHeader();
    renderStatusDeck();
    renderSchedule();
    if (field === "color") {
      const card = e.target.closest(".guide-card");
      if (card) card.style.setProperty("--card-color", sanitizeColor(status.color));
      renderBalanceBar(dom.drawerBalanceBar, computeStatusStats(state.data));
    }
  });

  dom.addStatusBtn.addEventListener("click", () => {
    const id = `status_${Date.now().toString(36)}`;
    const color = COLOR_PRESETS[state.data.statuses.length % COLOR_PRESETS.length];
    state.data.statuses.push({
      id,
      label: "Custom Status",
      color
    });
    state.activeBrushId = id;
    markDraftDirty();
    renderAll();
  });
}

function bindSlotEditorEvents() {
  dom.visibleDaysCheckboxes.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-visible-day]");
    if (!btn) return;
    const ok = toggleVisibleDayInData(state.data, btn.dataset.visibleDay);
    if (!ok) {
      showToast("Keep at least one day visible");
      return;
    }
    markDraftDirty();
    renderSlotEditor();
    renderAll();
  });

  dom.addSlotBtn.addEventListener("click", () => {
    state.data.slots.push(createNextSlot(state.data));
    markDraftDirty();
    renderSlotEditor();
    renderAll();
    dom.slotEditorList.lastElementChild?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  });

  dom.sortSlotsBtn.addEventListener("click", () => {
    sortSlotsByTime(state.data);
    markDraftDirty();
    renderSlotEditor();
    renderAll();
    showToast("Time slots sorted chronologically");
  });

  dom.resetDefaultSlotsBtn.addEventListener("click", () => {
    loadPresetSlots(true);
  });

  dom.slotEditorList.addEventListener("change", (e) => {
    const toggleId = e.target.dataset.slotToggle;
    if (toggleId) {
      const slot = state.data.slots.find((s) => s.id === toggleId);
      if (slot) {
        slot.enabled = e.target.checked;
        markDraftDirty();
        renderSlotEditor();
        renderAll();
      }
      return;
    }

    const field = e.target.dataset.slotField;
    const slotId = e.target.dataset.slotId;
    if (field && slotId && e.target.value) {
      const slot = state.data.slots.find((s) => s.id === slotId);
      if (slot) {
        slot[field] = e.target.value;
        markDraftDirty();
        renderSlotEditor();
        renderAll();
      }
    }
  });

  dom.slotEditorList.addEventListener("click", (e) => {
    const delBtn = e.target.closest("[data-slot-delete]");
    if (delBtn && removeSlotFromData(state.data, delBtn.dataset.slotDelete)) {
      markDraftDirty();
      renderSlotEditor();
      renderAll();
      return;
    }

    const allBtn = e.target.closest("[data-slot-all-days]");
    if (allBtn) {
      const visibleKeys = getOrderedVisibleDays(state.data).map((d) => d.key);
      if (toggleSlotAllDaysInData(state.data, allBtn.dataset.slotAllDays, visibleKeys)) {
        markDraftDirty();
        renderSlotEditor();
        renderAll();
      }
      return;
    }

    const dayBtn = e.target.closest("[data-slot-day]");
    if (dayBtn) {
      const [sid, dayKey] = dayBtn.dataset.slotDay.split(":");
      const visibleKeys = getOrderedVisibleDays(state.data).map((d) => d.key);
      if (toggleSlotDayInData(state.data, sid, dayKey, visibleKeys)) {
        markDraftDirty();
        renderSlotEditor();
        renderAll();
      }
    }
  });
}

function bindModalEvents() {
  dom.closeModalBtn.addEventListener("click", closeModal);
  dom.doneModalBtn.addEventListener("click", closeModal);
  dom.modalBackdrop.addEventListener("click", closeModal);
  document.querySelectorAll(".modal-tab").forEach((tab) => {
    tab.addEventListener("click", () => switchModalTab(tab.dataset.tab));
  });

  dom.desktopConnectForm.addEventListener("submit", (e) => {
    e.preventDefault();
    publishFromDesktop({
      repo: dom.deskRepo.value.trim(),
      token: dom.deskToken.value.trim(),
      branch: dom.deskBranch.value.trim() || "main",
      path: dom.deskPath.value.trim() || "schedule.json"
    });
  });
  dom.desktopDisconnectBtn.addEventListener("click", () => {
    localStorage.removeItem(STORAGE_KEYS.GITHUB);
    dom.deskRepo.value = "";
    dom.deskToken.value = "";
    dom.desktopStatusMsg.hidden = true;
    populateModalFields();
    renderHeader();
    showToast("Disconnected from GitHub");
  });
  if (dom.pwaInstallModalBtn) {
    dom.pwaInstallModalBtn.addEventListener("click", triggerPwaInstall);
  }

  dom.localSaveOnlyBtn.addEventListener("click", () => saveViaLocalServer());
  dom.localPublishBtn.addEventListener("click", () => publishViaLocalServer(dom.localCommitMsg.value));
  dom.directSaveFileBtn.addEventListener("click", () => saveScheduleToFile());
  dom.copyGitCmdBtn.addEventListener("click", async () => {
    const cmd = 'git add schedule.json && git commit -m "Update weekly availability" && git push';
    try {
      await navigator.clipboard.writeText(cmd);
      showToast("Copied git push command");
    } catch {
      showToast(cmd);
    }
  });
  dom.copyServeCmdBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText("python3 serve.py");
      showToast("Copied: python3 serve.py");
    } catch {
      showToast("Run: python3 serve.py");
    }
  });

  dom.githubPublishForm.addEventListener("submit", handleGitHubPublish);
  dom.clearGhCredsBtn.addEventListener("click", () => {
    localStorage.removeItem(STORAGE_KEYS.GITHUB);
    dom.ghToken.value = "";
    showToast("Saved GitHub token cleared");
  });

  dom.downloadJsonBtn.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(state.data, null, 2) + "\n"], {
      type: "application/json"
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "schedule.json";
    a.click();
    URL.revokeObjectURL(url);
    showToast("Downloaded schedule.json");
  });

  dom.copyJsonBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(state.data, null, 2) + "\n");
      showToast("Copied schedule.json to clipboard");
    } catch {
      dom.jsonPreview.select();
      document.execCommand("copy");
      showToast("Copied schedule.json");
    }
  });

  dom.importJsonInput.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      state.data = normalizeData(parsed);
      markDraftDirty();
      renderAll();
      populateModalFields();
      showToast("Imported schedule.json");
    } catch {
      showToast("Invalid JSON file");
    }
    e.target.value = "";
  });

  dom.settingTitle.addEventListener("input", (e) => {
    state.data.profile.title = e.target.value.trim() || "Weekly Availability";
    markDraftDirty();
    renderHeader();
  });

  dom.settingSubtitle.addEventListener("input", (e) => {
    state.data.profile.subtitle = e.target.value.trim();
    markDraftDirty();
    renderHeader();
  });

  dom.settingWeekStartGroup.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-week-start]");
    if (!btn) return;
    state.data.settings.weekStart = btn.dataset.weekStart;
    markDraftDirty();
    syncSettingsControls();
    renderSlotEditor();
    renderAll();
  });

  dom.settingThemeGroup.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-set-theme]");
    if (!btn) return;
    setTheme(btn.dataset.setTheme);
  });

  dom.settingHideEdit.addEventListener("change", (e) => {
    state.data.settings.hideEditButton = e.target.checked;
    markDraftDirty();
    renderHeader();
  });

  dom.settingResetAtWeekEnd.addEventListener("change", (e) => {
    state.data.settings.resetAtWeekEnd = e.target.checked;
    markDraftDirty();
  });

  dom.modalResetDraftBtn.addEventListener("click", () => {
    if (!state.hasDraft) return;
    if (!confirm("Reset your unsaved draft back to the published schedule?")) return;
    state.data = deepClone(state.publishedData);
    clearDraft();
    renderAll();
    populateModalFields();
    showToast("Draft reset to published schedule");
  });

  dom.clearAllCellsBtn.addEventListener("click", () => {
    if (!confirm("Clear every slot across the entire week?")) return;
    state.data.grid = {};
    state.data.notes = {};
    markDraftDirty();
    renderAll();
    populateModalFields();
    showToast("All cells cleared");
  });
}

function bindKeyboardAndDesktopLinks() {
  if (IS_DESKTOP_APP) {
    document.addEventListener("click", async (e) => {
      const link = e.target.closest('a[href^="http://"], a[href^="https://"]');
      if (!link) return;
      e.preventDefault();
      const url = link.href;
      try {
        if (window.__TAURI_INTERNALS__ && typeof window.__TAURI_INTERNALS__.invoke === "function") {
          await window.__TAURI_INTERNALS__.invoke("open_external", { url });
          return;
        }
      } catch {
        // Fall through to clipboard fallback
      }
      try {
        await navigator.clipboard.writeText(url);
        showToast("Link copied — paste in your browser");
      } catch {
        showToast(url);
      }
    });
  }

  document.addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName;
    const isTyping = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

    if (e.key === "Escape") {
      if (!dom.cellPopover.hidden) closeCellPopover();
      else if (!dom.appModal.hidden) closeModal();
      else if (!dom.colorGuideDrawer.hidden) closeColorGuide();
      else if (state.spotlightStatusId) {
        state.spotlightStatusId = null;
        renderStatusDeck();
        renderSchedule();
      }
      return;
    }

    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s" && CAN_EDIT && state.editMode) {
      e.preventDefault();
      if (state.localServer) saveViaLocalServer();
      else saveScheduleToFile();
      return;
    }

    if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;

    const lower = e.key.toLowerCase();
    const isUpdating = CAN_EDIT && state.editMode;
    const hasOverlayOpen = !dom.appModal.hidden || !dom.colorGuideDrawer.hidden || !dom.cellPopover.hidden;

    if (lower === "e" && CAN_EDIT) {
      e.preventDefault();
      setEditMode(!state.editMode);
    } else if (lower === "g" && isUpdating && dom.appModal.hidden && dom.cellPopover.hidden) {
      e.preventDefault();
      if (dom.colorGuideDrawer.hidden) openColorGuide();
      else closeColorGuide();
    } else if (lower === "d") {
      e.preventDefault();
      toggleTheme();
    } else if (isUpdating && !hasOverlayOpen && lower === "n") {
      e.preventDefault();
      state.activeBrushId = "__note__";
      renderStatusDeck();
    }
  });
}

export function bindEvents() {
  bindHeaderEvents();
  bindDeckEvents();
  bindGridEvents();
  bindDrawerEvents();
  bindSlotEditorEvents();
  bindModalEvents();
  bindKeyboardAndDesktopLinks();
}
