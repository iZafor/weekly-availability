import { DAY_META, STORAGE_KEYS } from "./constants.js";
import { CAN_EDIT } from "./env.js";
import { setCellNoteInData, setCellStatusInData } from "./schedule-model.js";

export const state = {
  publishedData: null,
  data: null,
  hasDraft: false,
  editMode: false,
  spotlightStatusId: null,
  activeBrushId: null, // status id, "__note__", or "__eraser__"
  viewMode: "week", // "week" | "day"
  selectedDayKey: DAY_META[new Date().getDay()].key,
  isPainting: false,
  popoverCell: null, // { dayKey, slotId, anchorEl }
  toastTimer: null,
  localServer: null, // populated when serve.py is running
  desktopConfig: { defaultRepo: "", defaultBranch: "main", defaultPath: "schedule.json" },
  isPublishing: false,
  fileHandle: null, // File System Access API handle for 1-click re-saves
  installPromptEvent: null // Deferred PWA beforeinstallprompt event
};

export function queryDom() {
  const byId = (id) => document.getElementById(id);
  return {
    profileTitle: byId("profileTitle"),
    profileSubtitle: byId("profileSubtitle"),
    weekRangePill: byId("weekRangePill"),
    liveNowDot: byId("liveNowDot"),
    liveNowText: byId("liveNowText"),
    guideSwatchCluster: byId("guideSwatchCluster"),
    colorGuideBtn: byId("colorGuideBtn"),
    themeToggleBtn: byId("themeToggleBtn"),
    editModeBtn: byId("editModeBtn"),
    editModeLabel: byId("editModeLabel"),
    editToolbar: byId("editToolbar"),
    editHintText: byId("editHintText"),
    draftBadge: byId("draftBadge"),
    installPwaBtn: byId("installPwaBtn"),
    desktopSyncBtn: byId("desktopSyncBtn"),
    settingsBtn: byId("settingsBtn"),
    discardDraftBtn: byId("discardDraftBtn"),
    quickSaveBtn: byId("quickSaveBtn"),
    publishBtn: byId("publishBtn"),
    publishBtnLabel: byId("publishBtnLabel"),
    clearFilterBtn: byId("clearFilterBtn"),
    chipsRailWrap: byId("chipsRailWrap"),
    chipsScrollLeft: byId("chipsScrollLeft"),
    chipsScrollRight: byId("chipsScrollRight"),
    statusChips: byId("statusChips"),
    editToolsGroup: byId("editToolsGroup"),
    weeklyBalanceBar: byId("weeklyBalanceBar"),
    dayPickerBar: byId("dayPickerBar"),
    scheduleGridWrap: byId("scheduleGridWrap"),
    scheduleGrid: byId("scheduleGrid"),
    dayFocusView: byId("dayFocusView"),
    clockDisplay: byId("clockDisplay"),
    updatedAtDisplay: byId("updatedAtDisplay"),
    footerHint: byId("footerHint"),
    drawerBackdrop: byId("drawerBackdrop"),
    colorGuideDrawer: byId("colorGuideDrawer"),
    drawerSubtitle: byId("drawerSubtitle"),
    drawerTotalHours: byId("drawerTotalHours"),
    drawerBalanceBar: byId("drawerBalanceBar"),
    drawerStatusList: byId("drawerStatusList"),
    drawerTip: byId("drawerTip"),
    addStatusBtn: byId("addStatusBtn"),
    closeDrawerBtn: byId("closeDrawerBtn"),
    popoverBackdrop: byId("popoverBackdrop"),
    cellPopover: byId("cellPopover"),
    modalBackdrop: byId("modalBackdrop"),
    appModal: byId("appModal"),
    modalTitle: byId("modalTitle"),
    modalSubtitle: byId("modalSubtitle"),
    closeModalBtn: byId("closeModalBtn"),
    doneModalBtn: byId("doneModalBtn"),
    modalDraftStatus: byId("modalDraftStatus"),
    modalResetDraftBtn: byId("modalResetDraftBtn"),
    ghTokenDetails: byId("ghTokenDetails"),
    quickDesktopBox: byId("quickDesktopBox"),
    desktopConnectedBanner: byId("desktopConnectedBanner"),
    desktopRepoMeta: byId("desktopRepoMeta"),
    desktopLiveLink: byId("desktopLiveLink"),
    desktopConnectForm: byId("desktopConnectForm"),
    desktopIntroText: byId("desktopIntroText"),
    deskRepo: byId("deskRepo"),
    deskToken: byId("deskToken"),
    deskBranch: byId("deskBranch"),
    deskPath: byId("deskPath"),
    desktopStatusMsg: byId("desktopStatusMsg"),
    desktopDisconnectBtn: byId("desktopDisconnectBtn"),
    desktopPublishBtn: byId("desktopPublishBtn"),
    pwaInstallCard: byId("pwaInstallCard"),
    pwaInstallModalBtn: byId("pwaInstallModalBtn"),
    pwaInstallHint: byId("pwaInstallHint"),
    quickServerBox: byId("quickServerBox"),
    quickManualBox: byId("quickManualBox"),
    serverRepoMeta: byId("serverRepoMeta"),
    localCommitMsg: byId("localCommitMsg"),
    localStatusMsg: byId("localStatusMsg"),
    localSaveOnlyBtn: byId("localSaveOnlyBtn"),
    localPublishBtn: byId("localPublishBtn"),
    directSaveFileBtn: byId("directSaveFileBtn"),
    copyGitCmdBtn: byId("copyGitCmdBtn"),
    copyServeCmdBtn: byId("copyServeCmdBtn"),
    addSlotBtn: byId("addSlotBtn"),
    sortSlotsBtn: byId("sortSlotsBtn"),
    resetDefaultSlotsBtn: byId("resetDefaultSlotsBtn"),
    slotEditorList: byId("slotEditorList"),
    githubPublishForm: byId("githubPublishForm"),
    ghRepo: byId("ghRepo"),
    ghBranch: byId("ghBranch"),
    ghPath: byId("ghPath"),
    ghMessage: byId("ghMessage"),
    ghToken: byId("ghToken"),
    ghRemember: byId("ghRemember"),
    ghStatusMsg: byId("ghStatusMsg"),
    ghPushBtn: byId("ghPushBtn"),
    clearGhCredsBtn: byId("clearGhCredsBtn"),
    downloadJsonBtn: byId("downloadJsonBtn"),
    copyJsonBtn: byId("copyJsonBtn"),
    importJsonInput: byId("importJsonInput"),
    jsonPreview: byId("jsonPreview"),
    settingTitle: byId("settingTitle"),
    settingSubtitle: byId("settingSubtitle"),
    settingWeekStartGroup: byId("settingWeekStartGroup"),
    settingResetAtWeekEnd: byId("settingResetAtWeekEnd"),
    settingResetWeekHint: byId("settingResetWeekHint"),
    settingThemeGroup: byId("settingThemeGroup"),
    visibleDaysCheckboxes: byId("visibleDaysCheckboxes"),
    settingHideEdit: byId("settingHideEdit"),
    clearAllCellsBtn: byId("clearAllCellsBtn"),
    toast: byId("toast")
  };
}

export const dom = typeof document !== "undefined" ? queryDom() : {};

export function getSavedGitHubCreds() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.GITHUB) || "{}");
  } catch {
    return {};
  }
}

export function markDraftDirty() {
  if (!CAN_EDIT) return;
  state.data.updatedAt = new Date().toISOString();
  state.hasDraft = true;
  try {
    localStorage.setItem(STORAGE_KEYS.DRAFT, JSON.stringify(state.data));
  } catch {
    // Ignore storage quota issues
  }
  updateDraftUI();
}

export function clearDraft() {
  state.hasDraft = false;
  try {
    localStorage.removeItem(STORAGE_KEYS.DRAFT);
  } catch {
    // Ignore
  }
  updateDraftUI();
}

export function updateDraftUI() {
  if (dom.draftBadge) dom.draftBadge.hidden = !state.hasDraft;
  if (dom.discardDraftBtn) dom.discardDraftBtn.hidden = !state.hasDraft;
  if (dom.modalDraftStatus) {
    dom.modalDraftStatus.textContent = state.hasDraft
      ? "Unsaved changes in draft · Ready to publish"
      : "Up to date · All changes apply live";
  }
  if (dom.modalResetDraftBtn) {
    dom.modalResetDraftBtn.disabled = !state.hasDraft;
  }
}

export function setCellStatus(dayKey, slotId, statusId) {
  if (!CAN_EDIT) return;
  setCellStatusInData(state.data, dayKey, slotId, statusId);
  markDraftDirty();
}

export function setCellNote(dayKey, slotId, note) {
  if (!CAN_EDIT) return;
  setCellNoteInData(state.data, dayKey, slotId, note);
  markDraftDirty();
}

export function showToast(message) {
  if (!dom.toast) return;
  dom.toast.textContent = message;
  dom.toast.hidden = false;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    dom.toast.hidden = true;
  }, 2800);
}

export function syncSettingsControls() {
  const weekStart = state.data?.settings?.weekStart || "sun";
  if (dom.settingWeekStartGroup) {
    dom.settingWeekStartGroup.querySelectorAll("[data-week-start]").forEach((btn) => {
      const active = btn.dataset.weekStart === weekStart;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-checked", active ? "true" : "false");
    });
  }

  if (dom.settingResetWeekHint) {
    const startDay = DAY_META.find((d) => d.key === weekStart);
    const dayName = startDay ? startDay.full : "Sunday";
    dom.settingResetWeekHint.textContent = `Clear assigned colors and notes when a new week begins (${dayName})`;
  }

  const currentTheme = document.documentElement.getAttribute("data-theme") || "light";
  if (dom.settingThemeGroup) {
    dom.settingThemeGroup.querySelectorAll("[data-set-theme]").forEach((btn) => {
      const active = btn.dataset.setTheme === currentTheme;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-checked", active ? "true" : "false");
    });
  }
}

function syncThemeColorMeta(theme) {
  if (typeof document === "undefined") return;
  const color = theme === "dark" ? "#0f1013" : "#f7f6f2";
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  metas.forEach((meta) => {
    meta.setAttribute("content", color);
  });
}

export function setTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  syncThemeColorMeta(theme);
  try {
    localStorage.setItem(STORAGE_KEYS.THEME, theme);
  } catch {
    // Ignore
  }
  syncSettingsControls();
}

export function initTheme() {
  const saved = localStorage.getItem(STORAGE_KEYS.THEME);
  const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  const theme = saved || (prefersDark ? "dark" : "light");
  document.documentElement.setAttribute("data-theme", theme);
  syncThemeColorMeta(theme);
}

export function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme");
  setTheme(current === "dark" ? "light" : "dark");
}
