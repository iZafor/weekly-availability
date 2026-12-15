const DAY_META = [
  { key: "sun", short: "Sun", full: "Sunday", index: 0 },
  { key: "mon", short: "Mon", full: "Monday", index: 1 },
  { key: "tue", short: "Tue", full: "Tuesday", index: 2 },
  { key: "wed", short: "Wed", full: "Wednesday", index: 3 },
  { key: "thu", short: "Thu", full: "Thursday", index: 4 },
  { key: "fri", short: "Fri", full: "Friday", index: 5 },
  { key: "sat", short: "Sat", full: "Saturday", index: 6 }
];

const COLOR_PRESETS = [
  "#10B981",
  "#0EA5E9",
  "#6366F1",
  "#8B5CF6",
  "#EC4899",
  "#EF4444",
  "#F97316",
  "#F59E0B",
  "#14B8A6",
  "#64748B"
];

const STORAGE_KEYS = {
  DRAFT: "weekly_availability_draft_v1",
  THEME: "weekly_availability_theme_v1",
  GITHUB: "weekly_availability_gh_v1"
};

const DEFAULT_DATA = {
  profile: {
    title: "Weekly Availability",
    subtitle: "Live schedule (8:00 AM – 5:50 PM)",
    timezone: "auto"
  },
  settings: {
    weekStart: "sun",
    visibleDays: ["sun", "mon", "tue", "wed", "thu", "fri", "sat"],
    hideEditButton: false
  },
  slots: [
    { id: "s1", start: "08:00", end: "09:30" },
    { id: "s2", start: "09:40", end: "11:10" },
    { id: "s3", start: "11:20", end: "12:50" },
    { id: "s4", start: "13:00", end: "14:30" },
    { id: "s5", start: "14:40", end: "16:10" },
    { id: "s6", start: "16:20", end: "17:50" }
  ],
  statuses: [
    { id: "available", label: "Available", color: "#10B981" },
    { id: "focus", label: "Deep Focus", color: "#6366F1" },
    { id: "tentative", label: "Tentative", color: "#F59E0B" },
    { id: "busy", label: "Busy", color: "#EF4444" },
    { id: "away", label: "Out / Off", color: "#64748B" }
  ],
  grid: {
    sun: { s1: "focus", s2: "available", s3: "busy", s4: "available", s5: "focus", s6: "tentative" },
    mon: { s1: "available", s2: "busy", s3: "busy", s4: "available", s5: "available", s6: "focus" },
    tue: { s1: "focus", s2: "available", s3: "tentative", s4: "busy", s5: "available", s6: "away" },
    wed: { s1: "available", s2: "busy", s3: "focus", s4: "available", s5: "tentative", s6: "available" },
    thu: { s1: "focus", s2: "available", s3: "available", s4: "busy", s5: "busy", s6: "away" },
    fri: { s1: "away", s2: "away", s3: "away", s4: "tentative", s5: "available", s6: "away" },
    sat: { s1: "away", s2: "tentative", s3: "available", s4: "away", s5: "away", s6: "away" }
  },
  notes: {
    "sun:s3": "Weekly sync",
    "mon:s2": "Morning block",
    "wed:s4": "Open office hours",
    "thu:s4": "Project review"
  },
  updatedAt: new Date().toISOString()
};

function isTauriDesktop() {
  const { protocol, hostname, search } = window.location;
  if (
    Boolean(window.__TAURI_INTERNALS__ || window.__TAURI__) ||
    protocol === "tauri:" ||
    (hostname || "").toLowerCase() === "tauri.localhost"
  ) {
    return true;
  }
  // Allow previewing desktop UX locally via ?desktop=1 (never on public hosted sites)
  if (isLocalHostOnly() && new URLSearchParams(search).get("desktop") === "1") {
    return true;
  }
  return false;
}

function isLocalHostOnly() {
  const { protocol, hostname } = window.location;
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

const IS_DESKTOP_APP = isTauriDesktop();
const CAN_EDIT = IS_DESKTOP_APP || isLocalHostOnly();

const state = {
  publishedData: null,
  data: null,
  hasDraft: false,
  editMode: false,
  spotlightStatusId: null,
  activeBrushId: null, // status id or "__eraser__"
  viewMode: "week", // "week" | "day"
  selectedDayKey: DAY_META[new Date().getDay()].key,
  isPainting: false,
  popoverCell: null, // { dayKey, slotId, anchorEl }
  toastTimer: null,
  localServer: null, // populated when serve.py is running
  desktopConfig: { defaultRepo: "", defaultBranch: "main", defaultPath: "schedule.json" },
  isPublishing: false,
  fileHandle: null // File System Access API handle for 1-click re-saves
};

const dom = {
  profileTitle: document.getElementById("profileTitle"),
  profileSubtitle: document.getElementById("profileSubtitle"),
  weekRangePill: document.getElementById("weekRangePill"),
  liveNowDot: document.getElementById("liveNowDot"),
  liveNowText: document.getElementById("liveNowText"),
  guideSwatchCluster: document.getElementById("guideSwatchCluster"),
  colorGuideBtn: document.getElementById("colorGuideBtn"),
  themeToggleBtn: document.getElementById("themeToggleBtn"),
  editModeBtn: document.getElementById("editModeBtn"),
  editModeLabel: document.getElementById("editModeLabel"),
  editToolbar: document.getElementById("editToolbar"),
  draftBadge: document.getElementById("draftBadge"),
  desktopSyncBtn: document.getElementById("desktopSyncBtn"),
  settingsBtn: document.getElementById("settingsBtn"),
  discardDraftBtn: document.getElementById("discardDraftBtn"),
  quickSaveBtn: document.getElementById("quickSaveBtn"),
  publishBtn: document.getElementById("publishBtn"),
  publishBtnLabel: document.getElementById("publishBtnLabel"),
  clearFilterBtn: document.getElementById("clearFilterBtn"),
  chipsRailWrap: document.getElementById("chipsRailWrap"),
  chipsScrollLeft: document.getElementById("chipsScrollLeft"),
  chipsScrollRight: document.getElementById("chipsScrollRight"),
  statusChips: document.getElementById("statusChips"),
  editToolsGroup: document.getElementById("editToolsGroup"),
  weeklyBalanceBar: document.getElementById("weeklyBalanceBar"),
  dayPickerBar: document.getElementById("dayPickerBar"),
  scheduleGridWrap: document.getElementById("scheduleGridWrap"),
  scheduleGrid: document.getElementById("scheduleGrid"),
  dayFocusView: document.getElementById("dayFocusView"),
  clockDisplay: document.getElementById("clockDisplay"),
  updatedAtDisplay: document.getElementById("updatedAtDisplay"),
  footerHint: document.getElementById("footerHint"),
  drawerBackdrop: document.getElementById("drawerBackdrop"),
  colorGuideDrawer: document.getElementById("colorGuideDrawer"),
  drawerSubtitle: document.getElementById("drawerSubtitle"),
  drawerTotalHours: document.getElementById("drawerTotalHours"),
  drawerBalanceBar: document.getElementById("drawerBalanceBar"),
  drawerStatusList: document.getElementById("drawerStatusList"),
  drawerTip: document.getElementById("drawerTip"),
  addStatusBtn: document.getElementById("addStatusBtn"),
  closeDrawerBtn: document.getElementById("closeDrawerBtn"),
  popoverBackdrop: document.getElementById("popoverBackdrop"),
  cellPopover: document.getElementById("cellPopover"),
  modalBackdrop: document.getElementById("modalBackdrop"),
  appModal: document.getElementById("appModal"),
  modalTitle: document.getElementById("modalTitle"),
  modalSubtitle: document.getElementById("modalSubtitle"),
  closeModalBtn: document.getElementById("closeModalBtn"),
  doneModalBtn: document.getElementById("doneModalBtn"),
  modalDraftStatus: document.getElementById("modalDraftStatus"),
  modalResetDraftBtn: document.getElementById("modalResetDraftBtn"),
  ghTokenDetails: document.getElementById("ghTokenDetails"),
  quickDesktopBox: document.getElementById("quickDesktopBox"),
  desktopConnectedBanner: document.getElementById("desktopConnectedBanner"),
  desktopRepoMeta: document.getElementById("desktopRepoMeta"),
  desktopLiveLink: document.getElementById("desktopLiveLink"),
  desktopConnectForm: document.getElementById("desktopConnectForm"),
  desktopIntroText: document.getElementById("desktopIntroText"),
  deskRepo: document.getElementById("deskRepo"),
  deskToken: document.getElementById("deskToken"),
  deskBranch: document.getElementById("deskBranch"),
  deskPath: document.getElementById("deskPath"),
  desktopStatusMsg: document.getElementById("desktopStatusMsg"),
  desktopDisconnectBtn: document.getElementById("desktopDisconnectBtn"),
  desktopPublishBtn: document.getElementById("desktopPublishBtn"),
  quickServerBox: document.getElementById("quickServerBox"),
  quickManualBox: document.getElementById("quickManualBox"),
  serverRepoMeta: document.getElementById("serverRepoMeta"),
  localCommitMsg: document.getElementById("localCommitMsg"),
  localStatusMsg: document.getElementById("localStatusMsg"),
  localSaveOnlyBtn: document.getElementById("localSaveOnlyBtn"),
  localPublishBtn: document.getElementById("localPublishBtn"),
  directSaveFileBtn: document.getElementById("directSaveFileBtn"),
  copyGitCmdBtn: document.getElementById("copyGitCmdBtn"),
  copyServeCmdBtn: document.getElementById("copyServeCmdBtn"),
  addSlotBtn: document.getElementById("addSlotBtn"),
  sortSlotsBtn: document.getElementById("sortSlotsBtn"),
  resetDefaultSlotsBtn: document.getElementById("resetDefaultSlotsBtn"),
  slotEditorList: document.getElementById("slotEditorList"),
  githubPublishForm: document.getElementById("githubPublishForm"),
  ghRepo: document.getElementById("ghRepo"),
  ghBranch: document.getElementById("ghBranch"),
  ghPath: document.getElementById("ghPath"),
  ghMessage: document.getElementById("ghMessage"),
  ghToken: document.getElementById("ghToken"),
  ghRemember: document.getElementById("ghRemember"),
  ghStatusMsg: document.getElementById("ghStatusMsg"),
  ghPushBtn: document.getElementById("ghPushBtn"),
  clearGhCredsBtn: document.getElementById("clearGhCredsBtn"),
  downloadJsonBtn: document.getElementById("downloadJsonBtn"),
  copyJsonBtn: document.getElementById("copyJsonBtn"),
  importJsonInput: document.getElementById("importJsonInput"),
  jsonPreview: document.getElementById("jsonPreview"),
  settingTitle: document.getElementById("settingTitle"),
  settingSubtitle: document.getElementById("settingSubtitle"),
  settingWeekStartGroup: document.getElementById("settingWeekStartGroup"),
  settingThemeGroup: document.getElementById("settingThemeGroup"),
  visibleDaysCheckboxes: document.getElementById("visibleDaysCheckboxes"),
  settingHideEdit: document.getElementById("settingHideEdit"),
  clearAllCellsBtn: document.getElementById("clearAllCellsBtn"),
  toast: document.getElementById("toast")
};

/* ---------- Utilities ---------- */

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function parseMinutes(hhmm) {
  const [h, m] = String(hhmm).split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function formatTime12(hhmm) {
  const mins = parseMinutes(hhmm);
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

function formatHoursDecimal(totalMinutes) {
  const hours = totalMinutes / 60;
  return Number.isInteger(hours) ? `${hours}h` : `${hours.toFixed(1)}h`;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeColor(hex) {
  return /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : "#64748B";
}

function getContrastText(hex) {
  const clean = sanitizeColor(hex).slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? "#18181b" : "#ffffff";
}

function getOrderedVisibleDays() {
  const startKey = state.data.settings?.weekStart || "sun";
  const startIdx = Math.max(0, DAY_META.findIndex((d) => d.key === startKey));
  const visibleSet = new Set(
    state.data.settings?.visibleDays?.length
      ? state.data.settings.visibleDays
      : DAY_META.map((d) => d.key)
  );

  const ordered = [];
  for (let i = 0; i < 7; i++) {
    const day = DAY_META[(startIdx + i) % 7];
    if (visibleSet.has(day.key)) {
      ordered.push(day);
    }
  }
  return ordered.length ? ordered : [DAY_META[0]];
}

function getCurrentWeekDates() {
  const now = new Date();
  const todayIndex = now.getDay(); // 0=Sun..6=Sat
  const startKey = state.data.settings?.weekStart || "sun";
  const startIdx = Math.max(0, DAY_META.findIndex((d) => d.key === startKey));
  const offsetToStart = (todayIndex - startIdx + 7) % 7;

  const weekStartDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offsetToStart);
  const dateByDayKey = {};

  for (let i = 0; i < 7; i++) {
    const d = new Date(weekStartDate.getFullYear(), weekStartDate.getMonth(), weekStartDate.getDate() + i);
    const key = DAY_META[(startIdx + i) % 7].key;
    dateByDayKey[key] = d;
  }

  const weekEndDate = new Date(weekStartDate.getFullYear(), weekStartDate.getMonth(), weekStartDate.getDate() + 6);
  return {
    todayKey: DAY_META[todayIndex].key,
    weekStartDate,
    weekEndDate,
    dateByDayKey
  };
}

function formatWeekRange(startDate, endDate) {
  const sameYear = startDate.getFullYear() === endDate.getFullYear();
  const sameMonth = sameYear && startDate.getMonth() === endDate.getMonth();
  const startMonth = startDate.toLocaleDateString(undefined, { month: "short" });
  const endMonth = endDate.toLocaleDateString(undefined, { month: "short" });

  if (sameMonth) {
    return `${startMonth} ${startDate.getDate()} – ${endDate.getDate()}, ${endDate.getFullYear()}`;
  }
  if (sameYear) {
    return `${startMonth} ${startDate.getDate()} – ${endMonth} ${endDate.getDate()}, ${endDate.getFullYear()}`;
  }
  return `${startMonth} ${startDate.getDate()}, ${startDate.getFullYear()} – ${endMonth} ${endDate.getDate()}, ${endDate.getFullYear()}`;
}

function getStatusById(id) {
  if (!id) return null;
  return state.data.statuses.find((s) => s.id === id) || null;
}

function getCellStatusId(dayKey, slotId) {
  return state.data.grid?.[dayKey]?.[slotId] || null;
}

function setCellStatus(dayKey, slotId, statusId) {
  if (!CAN_EDIT) return;
  if (!state.data.grid) state.data.grid = {};
  if (!state.data.grid[dayKey]) state.data.grid[dayKey] = {};
  if (statusId) {
    state.data.grid[dayKey][slotId] = statusId;
  } else {
    delete state.data.grid[dayKey][slotId];
  }
  markDraftDirty();
}

function getCellNote(dayKey, slotId) {
  return state.data.notes?.[`${dayKey}:${slotId}`] || "";
}

function setCellNote(dayKey, slotId, note) {
  if (!CAN_EDIT) return;
  if (!state.data.notes) state.data.notes = {};
  const key = `${dayKey}:${slotId}`;
  const trimmed = note.trim();
  if (trimmed) {
    state.data.notes[key] = trimmed;
  } else {
    delete state.data.notes[key];
  }
  markDraftDirty();
}

function formatMinutesToHHMM(mins) {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(mins)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function isSlotEnabled(slot) {
  return Boolean(slot) && slot.enabled !== false;
}

function isSlotActiveOnDay(slot, dayKey) {
  if (!isSlotEnabled(slot)) return false;
  if (Array.isArray(slot.days)) {
    return slot.days.includes(dayKey);
  }
  return true;
}

function getVisibleSlotsForDays(visibleDays) {
  const slots = state.data.slots || [];
  return slots.filter((slot) => visibleDays.some((d) => isSlotActiveOnDay(slot, d.key)));
}

function getSlotsForDay(dayKey) {
  const slots = state.data.slots || [];
  return slots.filter((slot) => isSlotActiveOnDay(slot, dayKey));
}

function getLiveSlotInfo() {
  const now = new Date();
  const todayKey = DAY_META[now.getDay()].key;
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const slots = getSlotsForDay(todayKey)
    .slice()
    .sort((a, b) => parseMinutes(a.start) - parseMinutes(b.start));

  for (const slot of slots) {
    const start = parseMinutes(slot.start);
    const end = parseMinutes(slot.end);
    if (nowMins >= start && nowMins < end) {
      return { state: "active", todayKey, slot, todaySlots: slots };
    }
  }

  // Check if between active slots today
  for (let i = 0; i < slots.length - 1; i++) {
    const end = parseMinutes(slots[i].end);
    const nextStart = parseMinutes(slots[i + 1].start);
    if (nowMins >= end && nowMins < nextStart) {
      return { state: "break", todayKey, nextSlot: slots[i + 1], todaySlots: slots };
    }
  }

  return { state: "off", todayKey, slot: null, todaySlots: slots };
}

function computeStatusStats() {
  const visibleDays = getOrderedVisibleDays();
  const counts = {};
  const minutesByStatus = {};
  let totalScheduledMinutes = 0;
  let totalCells = 0;

  for (const status of state.data.statuses) {
    counts[status.id] = 0;
    minutesByStatus[status.id] = 0;
  }

  for (const day of visibleDays) {
    const daySlots = getSlotsForDay(day.key);
    totalCells += daySlots.length;
    for (const slot of daySlots) {
      const sid = getCellStatusId(day.key, slot.id);
      if (sid && counts[sid] !== undefined) {
        const dur = Math.max(0, parseMinutes(slot.end) - parseMinutes(slot.start));
        counts[sid] += 1;
        minutesByStatus[sid] += dur;
        totalScheduledMinutes += dur;
      }
    }
  }

  return { counts, minutesByStatus, totalScheduledMinutes, totalCells };
}

function normalizeData(raw) {
  const base = deepClone(DEFAULT_DATA);
  if (!raw || typeof raw !== "object") return base;

  return {
    profile: { ...base.profile, ...(raw.profile || {}) },
    settings: { ...base.settings, ...(raw.settings || {}) },
    slots: Array.isArray(raw.slots) && raw.slots.length ? raw.slots : base.slots,
    statuses: Array.isArray(raw.statuses) ? raw.statuses : base.statuses,
    grid: raw.grid && typeof raw.grid === "object" ? raw.grid : {},
    notes: raw.notes && typeof raw.notes === "object" ? raw.notes : {},
    updatedAt: raw.updatedAt || base.updatedAt
  };
}

function markDraftDirty() {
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

function clearDraft() {
  state.hasDraft = false;
  try {
    localStorage.removeItem(STORAGE_KEYS.DRAFT);
  } catch {
    // Ignore
  }
  updateDraftUI();
}

function updateDraftUI() {
  dom.draftBadge.hidden = !state.hasDraft;
  dom.discardDraftBtn.hidden = !state.hasDraft;
  if (dom.modalDraftStatus) {
    dom.modalDraftStatus.textContent = state.hasDraft
      ? "Unsaved changes in draft · Ready to publish"
      : "Up to date · All changes apply live";
  }
  if (dom.modalResetDraftBtn) {
    dom.modalResetDraftBtn.disabled = !state.hasDraft;
  }
}

function showToast(message) {
  dom.toast.textContent = message;
  dom.toast.hidden = false;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    dom.toast.hidden = true;
  }, 2800);
}

/* ---------- Theme ---------- */

function setTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  try {
    localStorage.setItem(STORAGE_KEYS.THEME, theme);
  } catch {
    // Ignore
  }
  syncSettingsControls();
}

function initTheme() {
  const saved = localStorage.getItem(STORAGE_KEYS.THEME);
  const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  const theme = saved || (prefersDark ? "dark" : "light");
  document.documentElement.setAttribute("data-theme", theme);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme");
  setTheme(current === "dark" ? "light" : "dark");
}

/* ---------- Rendering ---------- */

function renderAll() {
  renderHeader();
  renderStatusDeck();
  renderSchedule();
  if (!dom.colorGuideDrawer.hidden) {
    renderColorGuideDrawer();
  }
  updateDraftUI();
}

function renderHeader() {
  const { weekStartDate, weekEndDate } = getCurrentWeekDates();

  dom.profileTitle.textContent = state.data.profile.title || "Weekly Availability";
  dom.profileSubtitle.textContent = state.data.profile.subtitle || "";
  document.title = state.data.profile.title || "Weekly Availability";
  dom.weekRangePill.textContent = formatWeekRange(weekStartDate, weekEndDate);

  // Swatch preview cluster inside Color Guide button
  dom.guideSwatchCluster.innerHTML = state.data.statuses.length
    ? state.data.statuses
        .slice(0, 4)
        .map((s) => `<span style="background:${sanitizeColor(s.color)}"></span>`)
        .join("")
    : `<span style="background:var(--border-strong)"></span>`;

  // Edit button visibility (strictly disabled on hosted/GitHub Pages)
  const hideBtn = !CAN_EDIT || (Boolean(state.data.settings?.hideEditButton) && !state.editMode);
  dom.editModeBtn.hidden = hideBtn;
  dom.editModeLabel.textContent = state.editMode ? "Done Editing" : "Update";
  dom.editToolbar.hidden = !CAN_EDIT || !state.editMode;
  document.body.classList.toggle("is-editing", CAN_EDIT && state.editMode);
  document.body.classList.toggle("hide-edit-btn", hideBtn);

  if (dom.footerHint) {
    if (CAN_EDIT && state.editMode) {
      dom.footerHint.innerHTML =
        "Press <kbd>E</kbd> to finish · <kbd>G</kbd> for Color Guide · <kbd>N</kbd> note · <kbd>D</kbd> theme";
    } else if (CAN_EDIT) {
      dom.footerHint.innerHTML = "Press <kbd>E</kbd> to update · <kbd>D</kbd> for theme";
    } else {
      dom.footerHint.innerHTML = "Press <kbd>D</kbd> for theme";
    }
  }

  // Update toolbar buttons based on desktop app vs local publish server (serve.py)
  const hasServer = CAN_EDIT && !IS_DESKTOP_APP && Boolean(state.localServer);
  const canGitPush = hasServer && state.localServer.isGitRepo && Boolean(state.localServer.remoteUrl);
  const deskCreds = IS_DESKTOP_APP ? getSavedGitHubCreds() : null;
  const isDeskConnected = Boolean(deskCreds && deskCreds.repo && deskCreds.token);

  dom.desktopSyncBtn.hidden = !(IS_DESKTOP_APP && isDeskConnected);
  dom.quickSaveBtn.hidden = !hasServer;
  if (!state.isPublishing) {
    if (IS_DESKTOP_APP) {
      dom.publishBtnLabel.textContent = isDeskConnected ? "Publish Live" : "Connect & Publish";
    } else {
      dom.publishBtnLabel.textContent = canGitPush
        ? "Publish Live"
        : hasServer
          ? "Save to Disk"
          : "Save & Publish";
    }
  }

  // Updated timestamp
  if (state.data.updatedAt) {
    const dt = new Date(state.data.updatedAt);
    if (!Number.isNaN(dt.getTime())) {
      dom.updatedAtDisplay.textContent = `Updated ${dt.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric"
      })}, ${dt.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
    }
  }

  renderLiveClockAndStatus();
}

function renderLiveClockAndStatus() {
  const now = new Date();
  dom.clockDisplay.textContent = now.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit"
  });

  const live = getLiveSlotInfo();
  const visibleDays = getOrderedVisibleDays();
  const isTodayVisible = visibleDays.some((d) => d.key === live.todayKey);

  if (live.state === "active" && isTodayVisible) {
    const statusId = getCellStatusId(live.todayKey, live.slot.id);
    const status = getStatusById(statusId);
    const note = getCellNote(live.todayKey, live.slot.id);
    const color = status ? sanitizeColor(status.color) : note ? "#3B82F6" : "#94A3B8";
    dom.liveNowDot.style.background = color;
    dom.liveNowDot.classList.add("pulsing");
    const windowStr = `${formatTime12(live.slot.start)} – ${formatTime12(live.slot.end)}`;
    if (status && note) {
      const shortNote = note.length > 28 ? `${note.slice(0, 27)}…` : note;
      dom.liveNowText.textContent = `Now: ${status.label} · ${shortNote}`;
    } else if (status) {
      dom.liveNowText.textContent = `Now: ${status.label} (${windowStr})`;
    } else if (note) {
      const shortNote = note.length > 34 ? `${note.slice(0, 33)}…` : note;
      dom.liveNowText.textContent = `Now: ${shortNote} (${windowStr})`;
    } else {
      dom.liveNowText.textContent = `Now: Unset (${windowStr})`;
    }
  } else if (live.state === "break" && isTodayVisible) {
    dom.liveNowDot.style.background = "#3B82F6";
    dom.liveNowDot.classList.add("pulsing");
    dom.liveNowText.textContent = `Break · Next window at ${formatTime12(live.nextSlot.start)}`;
  } else {
    dom.liveNowDot.style.background = "#71717A";
    dom.liveNowDot.classList.remove("pulsing");
    const todaySlots = live.todaySlots || [];
    const first = todaySlots[0];
    const last = todaySlots[todaySlots.length - 1];
    dom.liveNowText.textContent =
      isTodayVisible && first && last
        ? `Off-hours · Today ${formatTime12(first.start)} – ${formatTime12(last.end)}`
        : "Off-hours";
  }
}

function renderBalanceBar(containerEl, stats) {
  const segments = state.data.statuses
    .filter((s) => stats.minutesByStatus[s.id] > 0)
    .map((s) => {
      const pct = stats.totalScheduledMinutes
        ? (stats.minutesByStatus[s.id] / stats.totalScheduledMinutes) * 100
        : 0;
      const dimmed = state.spotlightStatusId && state.spotlightStatusId !== s.id ? "opacity:0.25;" : "";
      return `<div class="balance-seg" style="width:${pct.toFixed(2)}%;background:${sanitizeColor(
        s.color
      )};${dimmed}" title="${escapeHtml(s.label)}: ${formatHoursDecimal(stats.minutesByStatus[s.id])}"></div>`;
    })
    .join("");

  containerEl.innerHTML = segments;
}

const NOTE_ICON_SVG = `<svg class="icon-note" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z"></path><path d="M15 3v6h6"></path><path d="M8 13h8"></path><path d="M8 17h5"></path></svg>`;

function renderStatusDeck() {
  const stats = computeStatusStats();
  const isEditing = CAN_EDIT && state.editMode;

  dom.clearFilterBtn.hidden = isEditing || !state.spotlightStatusId;

  const chipsHtml = state.data.statuses
    .map((s) => {
      const count = stats.counts[s.id] || 0;
      const color = sanitizeColor(s.color);
      const isActive = isEditing
        ? state.activeBrushId === s.id
        : state.spotlightStatusId === s.id;
      const isDimmed = !isEditing && state.spotlightStatusId && state.spotlightStatusId !== s.id;
      const viewCountBadge =
        !isEditing && isActive
          ? `<span class="chip-count" style="color:${getContrastText(color)}" aria-label="${count} ${count === 1 ? "slot" : "slots"}">${count}</span>`
          : "";

      return `
        <button
          type="button"
          class="status-chip ${isActive ? "is-active" : ""} ${isDimmed ? "is-dimmed" : ""}"
          style="--chip-color:${color}"
          data-status-id="${escapeHtml(s.id)}"
          aria-pressed="${isActive ? "true" : "false"}"
        >
          <span class="chip-swatch" aria-hidden="true"></span>
          <span>${escapeHtml(s.label)}</span>
          ${viewCountBadge}
        </button>
      `;
    })
    .join("");

  const toolsHtml = isEditing
    ? `
      <button
        type="button"
        class="status-chip note-tool-chip ${state.activeBrushId === "__note__" ? "is-active" : ""}"
        data-status-id="__note__"
        title="Add or edit a note on any time slot without changing its color"
        aria-pressed="${state.activeBrushId === "__note__" ? "true" : "false"}"
      >
        ${NOTE_ICON_SVG}
        <span>Note</span>
        <span class="chip-key">N</span>
      </button>
      <button
        type="button"
        class="status-chip eraser-chip ${state.activeBrushId === "__eraser__" ? "is-active" : ""}"
        data-status-id="__eraser__"
        title="Clear color from clicked or dragged cells (keeps notes)"
        aria-pressed="${state.activeBrushId === "__eraser__" ? "true" : "false"}"
      >
        <span>Clear color</span>
      </button>
    `
    : "";

  const noColorDeckHtml =
    !isEditing && state.data.statuses.length === 0
      ? `<span class="status-chip eraser-chip" aria-disabled="true" style="cursor:default;opacity:0.75;"><span>No color</span></span>`
      : "";

  dom.statusChips.innerHTML = chipsHtml + noColorDeckHtml;
  dom.editToolsGroup.innerHTML = toolsHtml;
  dom.editToolsGroup.hidden = !isEditing;
  renderBalanceBar(dom.weeklyBalanceBar, stats);
  requestAnimationFrame(updateChipsRailOverflow);
}

function updateChipsRailOverflow() {
  if (!dom.statusChips || !dom.chipsRailWrap) return;
  const el = dom.statusChips;
  const canLeft = el.scrollLeft > 4;
  const canRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
  dom.chipsRailWrap.classList.toggle("can-scroll-left", canLeft);
  dom.chipsRailWrap.classList.toggle("can-scroll-right", canRight);
  if (dom.chipsScrollLeft) dom.chipsScrollLeft.hidden = !canLeft;
  if (dom.chipsScrollRight) dom.chipsScrollRight.hidden = !canRight;
}

function renderSchedule() {
  const visibleDays = getOrderedVisibleDays();
  if (!visibleDays.some((d) => d.key === state.selectedDayKey)) {
    state.selectedDayKey = visibleDays[0].key;
  }

  // View toggle visibility
  document.querySelectorAll(".view-tab").forEach((btn) => {
    const active = btn.dataset.view === state.viewMode;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
  });

  if (state.viewMode === "day") {
    dom.scheduleGridWrap.hidden = true;
    dom.dayPickerBar.hidden = false;
    dom.dayFocusView.hidden = false;
    renderDayFocusView(visibleDays);
  } else {
    dom.scheduleGridWrap.hidden = false;
    dom.dayPickerBar.hidden = true;
    dom.dayFocusView.hidden = true;
    renderWeekGrid(visibleDays);
  }
}

function renderWeekGrid(visibleDays) {
  const { todayKey, dateByDayKey } = getCurrentWeekDates();
  const live = getLiveSlotInfo();
  const slots = getVisibleSlotsForDays(visibleDays);

  dom.scheduleGrid.style.setProperty("--day-count", String(visibleDays.length));

  const parts = [];

  // Corner Header
  parts.push(`<div class="grid-corner" role="columnheader" aria-hidden="true"></div>`);

  // Day Headers
  visibleDays.forEach((day) => {
    const d = dateByDayKey[day.key];
    const isToday = day.key === todayKey;
    const dateLabel = d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    parts.push(`
      <div class="day-header ${isToday ? "is-today" : ""}" role="columnheader">
        <div class="day-header-top">
          <span class="day-name">${day.full}</span>
          ${isToday ? `<span class="today-tag">Today</span>` : ""}
        </div>
        <span class="day-date">${dateLabel}</span>
      </div>
    `);
  });

  if (!slots.length) {
    parts.push(`
      <div class="grid-empty-state" style="grid-column: 1 / -1;">
        <p>No time slots are enabled for the selected days.</p>
        ${
          state.editMode
            ? `<button type="button" class="btn btn-primary btn-sm" data-open-slots>Customize Time Slots</button>`
            : ""
        }
      </div>
    `);
    dom.scheduleGrid.innerHTML = parts.join("");
    return;
  }

  // Rows
  slots.forEach((slot, rowIdx) => {
    const isLastRow = rowIdx === slots.length - 1;
    const isCurrentRow = live.state === "active" && live.slot.id === slot.id;

    parts.push(`
      <div class="time-cell ${isCurrentRow ? "is-current-row" : ""} ${isLastRow ? "last-row" : ""}" role="rowheader">
        <div class="time-range">
          <span>${formatTime12(slot.start)}</span>
          <span class="time-end">${formatTime12(slot.end)}</span>
        </div>
      </div>
    `);

    visibleDays.forEach((day, colIdx) => {
      const isLastCol = colIdx === visibleDays.length - 1;
      const isToday = day.key === todayKey;
      const isActive = isSlotActiveOnDay(slot, day.key);

      if (!isActive) {
        parts.push(`
          <div class="slot-cell-wrap ${isToday ? "is-today-col" : ""} ${isLastCol ? "last-col" : ""} ${isLastRow ? "last-row" : ""}" role="gridcell">
            <div class="slot-cell-inactive" aria-label="${escapeHtml(`${day.full} ${formatTime12(slot.start)} to ${formatTime12(slot.end)}: Not scheduled`)}">
              ${
                state.editMode
                  ? `<button type="button" class="inactive-enable-btn" data-enable-slot-day="${escapeHtml(slot.id)}:${day.key}" title="Enable this time slot for ${day.full}">+ ${day.short}</button>`
                  : `<span class="inactive-dash" aria-hidden="true">—</span>`
              }
            </div>
          </div>
        `);
        return;
      }

      const isLiveNow = isToday && isCurrentRow;
      const statusId = getCellStatusId(day.key, slot.id);
      const status = getStatusById(statusId);
      const note = getCellNote(day.key, slot.id);
      const color = status ? sanitizeColor(status.color) : "transparent";

      const isDimmed = !state.editMode && state.spotlightStatusId && statusId !== state.spotlightStatusId;
      const isSpotlight = !state.editMode && state.spotlightStatusId && statusId === state.spotlightStatusId;

      parts.push(`
        <div class="slot-cell-wrap ${isToday ? "is-today-col" : ""} ${isLastCol ? "last-col" : ""} ${isLastRow ? "last-row" : ""}" role="gridcell">
          <div
            class="slot-cell ${status ? "has-status" : ""} ${note ? "has-note" : ""} ${isLiveNow ? "is-live-now" : ""} ${isDimmed ? "is-dimmed" : ""} ${isSpotlight ? "is-spotlight" : ""}"
            style="--cell-color:${color}"
            tabindex="0"
            data-day="${day.key}"
            data-slot="${slot.id}"
            aria-label="${escapeHtml(`${day.full} ${formatTime12(slot.start)} to ${formatTime12(slot.end)}: ${status ? status.label : "No color"}${note ? `, Note: ${note}` : ""}`)}"
          >
            <div class="slot-top">
              <div class="slot-status-row">
                ${
                  status
                    ? `<span class="slot-dot" aria-hidden="true"></span><span class="slot-label">${escapeHtml(status.label)}</span>`
                    : note
                      ? `<span class="slot-note-tag">${NOTE_ICON_SVG}<span>Note</span></span>`
                      : `<span class="slot-empty-label">${state.editMode ? "Click to set" : "Unset"}</span>`
                }
              </div>
              <div style="display:flex;align-items:center;gap:4px;">
                ${isLiveNow ? `<span class="slot-live-tag">NOW</span>` : ""}
                ${
                  state.editMode
                    ? `<button type="button" class="slot-menu-btn ${note ? "has-note" : ""}" data-note-cell="true" aria-label="${note ? "Edit slot note" : "Add slot note"}" title="${note ? "Edit note & color" : "Add note"}">${NOTE_ICON_SVG}</button>`
                    : ""
                }
              </div>
            </div>
            ${note ? `<div class="slot-note">${escapeHtml(note)}</div>` : ""}
          </div>
        </div>
      `);
    });
  });

  dom.scheduleGrid.innerHTML = parts.join("");
}

function renderDayFocusView(visibleDays) {
  const { todayKey, dateByDayKey } = getCurrentWeekDates();
  const live = getLiveSlotInfo();

  dom.dayPickerBar.style.setProperty("--day-count", String(visibleDays.length));
  dom.dayPickerBar.innerHTML = visibleDays
    .map((day) => {
      const d = dateByDayKey[day.key];
      const active = day.key === state.selectedDayKey;
      const isToday = day.key === todayKey;

      // Collect up to 3 distinct status colors present on this day's active slots
      const seenColors = [];
      for (const slot of getSlotsForDay(day.key)) {
        const st = getStatusById(getCellStatusId(day.key, slot.id));
        if (st) {
          const c = sanitizeColor(st.color);
          if (!seenColors.includes(c)) seenColors.push(c);
          if (seenColors.length === 3) break;
        }
      }
      const dotsHtml = seenColors
        .map((c) => `<span class="day-pill-dot" style="background:${c}"></span>`)
        .join("");

      return `
        <button
          type="button"
          class="day-pill ${active ? "active" : ""} ${isToday ? "is-today" : ""}"
          data-select-day="${day.key}"
          aria-label="${day.full}, ${d.toLocaleDateString(undefined, { month: "short", day: "numeric" })}${isToday ? " (Today)" : ""}"
          aria-pressed="${active ? "true" : "false"}"
        >
          ${isToday ? `<span class="day-pill-today-dot" aria-hidden="true"></span>` : ""}
          <span class="day-pill-name">${day.short}</span>
          <span class="day-pill-date">${d.getDate()}</span>
          <span class="day-pill-dots" aria-hidden="true">${dotsHtml}</span>
        </button>
      `;
    })
    .join("");

  const dayKey = state.selectedDayKey;
  const daySlots = getSlotsForDay(dayKey);
  const selectedDayMeta = DAY_META.find((d) => d.key === dayKey);

  if (!daySlots.length) {
    dom.dayFocusView.innerHTML = `
      <div class="grid-empty-state">
        <p>No time slots scheduled for ${selectedDayMeta ? selectedDayMeta.full : "this day"}.</p>
        ${
          state.editMode
            ? `<button type="button" class="btn btn-primary btn-sm" data-open-slots>Customize Time Slots</button>`
            : ""
        }
      </div>
    `;
    return;
  }

  dom.dayFocusView.innerHTML = daySlots
    .map((slot) => {
      const statusId = getCellStatusId(dayKey, slot.id);
      const status = getStatusById(statusId);
      const note = getCellNote(dayKey, slot.id);
      const color = status ? sanitizeColor(status.color) : "transparent";
      const isLiveNow = dayKey === todayKey && live.state === "active" && live.slot.id === slot.id;
      const isDimmed = !state.editMode && state.spotlightStatusId && statusId !== state.spotlightStatusId;

      return `
        <div
          class="day-slot-card ${status ? "has-status" : ""} ${note ? "has-note" : ""} ${isLiveNow ? "is-live-now" : ""} ${isDimmed ? "is-dimmed" : ""}"
          style="--cell-color:${color}"
          tabindex="0"
          data-day="${dayKey}"
          data-slot="${slot.id}"
        >
          <div class="day-card-top">
            <div class="day-card-time-row">
              <span class="day-card-time">${formatTime12(slot.start)} – ${formatTime12(slot.end)}</span>
              ${isLiveNow ? `<span class="slot-live-tag">NOW</span>` : ""}
            </div>
            <div class="day-card-right">
              ${
                status
                  ? `<span class="status-pill-inline">
                      <span class="slot-dot" style="background:${color}"></span>
                      <span>${escapeHtml(status.label)}</span>
                    </span>`
                  : !note
                    ? `<span class="status-pill-inline"><span>Unset</span></span>`
                    : ""
              }
            </div>
          </div>
          ${note ? `<div class="day-card-note">${NOTE_ICON_SVG}<span>${escapeHtml(note)}</span></div>` : ""}
          ${
            !status && !note && state.editMode
              ? `<div class="day-card-meaning">Tap to add a note or choose a color</div>`
              : ""
          }
        </div>
      `;
    })
    .join("");
}

/* ---------- Creative Color Guide Drawer ---------- */

function openColorGuide() {
  dom.drawerBackdrop.hidden = false;
  dom.colorGuideDrawer.hidden = false;
  dom.colorGuideBtn.setAttribute("aria-expanded", "true");
  renderColorGuideDrawer();
}

function closeColorGuide() {
  dom.drawerBackdrop.hidden = true;
  dom.colorGuideDrawer.hidden = true;
  dom.colorGuideBtn.setAttribute("aria-expanded", "false");
}

function renderColorGuideDrawer() {
  const stats = computeStatusStats();
  const isEditing = state.editMode;

  dom.drawerSubtitle.textContent = isEditing
    ? "Customize colors and names — changes update the grid live"
    : "Color legend & weekly hours";
  dom.drawerTotalHours.textContent = `${formatHoursDecimal(stats.totalScheduledMinutes)} scheduled`;
  dom.addStatusBtn.hidden = !isEditing;
  dom.drawerTip.textContent = isEditing
    ? "Changes are saved to your local draft automatically. Click Publish Live when ready."
    : "Tip: Click any color card to spotlight matching windows across the week.";

  renderBalanceBar(dom.drawerBalanceBar, stats);

  dom.drawerStatusList.innerHTML = state.data.statuses
    .map((s) => {
      const color = sanitizeColor(s.color);
      const count = stats.counts[s.id] || 0;
      const hrs = formatHoursDecimal(stats.minutesByStatus[s.id] || 0);
      const isActive = !isEditing && state.spotlightStatusId === s.id;

      if (!isEditing) {
        return `
          <div class="guide-card clickable ${isActive ? "is-active" : ""}" style="--card-color:${color}" data-guide-spotlight="${escapeHtml(s.id)}" tabindex="0" role="button">
            <div class="guide-card-top">
              <div class="guide-card-title-row">
                <span class="guide-swatch-lg" aria-hidden="true"></span>
                <span class="guide-card-name">${escapeHtml(s.label)}</span>
              </div>
              <span class="guide-card-stats">${count} ${count === 1 ? "slot" : "slots"} · ${hrs}</span>
            </div>
          </div>
        `;
      }

      const presetsHtml = COLOR_PRESETS.map(
        (preset) => `
          <button
            type="button"
            class="preset-dot ${preset.toLowerCase() === color.toLowerCase() ? "selected" : ""}"
            style="background:${preset}"
            data-preset-status="${escapeHtml(s.id)}"
            data-preset-color="${preset}"
            aria-label="Set color to ${preset}"
          ></button>
        `
      ).join("");

      return `
        <div class="guide-card" style="--card-color:${color}" data-edit-status="${escapeHtml(s.id)}">
          <div class="guide-edit-row">
            <input
              type="color"
              class="color-picker-btn"
              value="${color}"
              data-field="color"
              data-status-id="${escapeHtml(s.id)}"
              aria-label="Pick custom color for ${escapeHtml(s.label)}"
            />
            <input
              type="text"
              class="input-inline"
              value="${escapeHtml(s.label)}"
              placeholder="Status name"
              data-field="label"
              data-status-id="${escapeHtml(s.id)}"
            />
            <button type="button" class="btn btn-danger-soft btn-xs" data-delete-status="${escapeHtml(s.id)}" title="Remove status">Remove</button>
          </div>
          <div class="preset-swatches">${presetsHtml}</div>
          <div class="guide-card-stats">${count} ${count === 1 ? "slot" : "slots"} · ${hrs} this week</div>
        </div>
      `;
    })
    .join("");

  // Built-in non-removable "No color" entry at the bottom of Color Guide
  const uncoloredCount = Math.max(
    0,
    stats.totalCells - Object.values(stats.counts).reduce((sum, n) => sum + n, 0)
  );
  dom.drawerStatusList.innerHTML += `
    <div class="guide-card" style="--card-color:var(--border-strong);border-style:dashed;">
      <div class="guide-card-top">
        <div class="guide-card-title-row">
          <span class="guide-swatch-lg" style="background:transparent;border:1.5px dashed var(--border-strong);" aria-hidden="true"></span>
          <span class="guide-card-name">No color</span>
        </div>
        <span class="guide-card-stats">${uncoloredCount} ${uncoloredCount === 1 ? "slot" : "slots"} · Default</span>
      </div>
    </div>
  `;
}

/* ---------- Contextual Floating Cell Popover ---------- */

function openCellPopover(dayKey, slotId, anchorEl, focusNote = false) {
  const day = DAY_META.find((d) => d.key === dayKey);
  const slot = state.data.slots.find((s) => s.id === slotId);
  if (!day || !slot) return;

  const { dateByDayKey } = getCurrentWeekDates();
  const dateStr = dateByDayKey[dayKey].toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const statusId = getCellStatusId(dayKey, slotId);
  const status = getStatusById(statusId);
  const note = getCellNote(dayKey, slotId);

  state.popoverCell = { dayKey, slotId, anchorEl };

  if (!state.editMode) {
    const color = status ? sanitizeColor(status.color) : "#64748B";
    const statusBannerHtml =
      status || !note
        ? `
          <div class="popover-status-banner" style="--card-color:${color}">
            <div class="popover-status-title">
              <span class="slot-dot" style="background:${color}"></span>
              <span>${escapeHtml(status ? status.label : "Unset")}</span>
            </div>
          </div>
        `
        : "";

    dom.cellPopover.innerHTML = `
      <div class="popover-head">
        <div>
          <div class="popover-day">${day.full}, ${dateStr}</div>
          <div class="popover-time">${formatTime12(slot.start)} – ${formatTime12(slot.end)}</div>
        </div>
        <button type="button" class="btn btn-icon btn-sm" data-close-popover aria-label="Close">✕</button>
      </div>
      ${
        note
          ? `<div class="popover-note-box"><div class="popover-note-label">${NOTE_ICON_SVG}<span>Slot Note</span></div><div class="popover-note-text">${escapeHtml(note)}</div></div>`
          : ""
      }
      ${statusBannerHtml}
    `;
  } else {
    const swatchesHtml = state.data.statuses
      .map((s) => {
        const color = sanitizeColor(s.color);
        const selected = s.id === statusId;
        return `
          <button
            type="button"
            class="pop-swatch-btn ${selected ? "selected" : ""}"
            style="--chip-color:${color}"
            data-pop-set-status="${escapeHtml(s.id)}"
          >
            <span class="chip-swatch"></span>
            <span>${escapeHtml(s.label)}</span>
          </button>
        `;
      })
      .join("");

    dom.cellPopover.innerHTML = `
      <div class="popover-head">
        <div>
          <div class="popover-day">${day.full}, ${dateStr}</div>
          <div class="popover-time">${formatTime12(slot.start)} – ${formatTime12(slot.end)}</div>
        </div>
        <button type="button" class="btn btn-icon btn-sm" data-close-popover aria-label="Close">✕</button>
      </div>
      <div class="popover-section">
        <div class="popover-section-head">
          <span class="popover-section-label">${NOTE_ICON_SVG}<span>Slot Note</span></span>
          <button type="button" class="btn btn-ghost btn-xs" id="popoverClearNoteBtn" ${note ? "" : "hidden"}>Clear note</button>
        </div>
        <textarea id="popoverNoteInput" class="popover-note-textarea" rows="2" placeholder="Add a note for this time slot (independent of color)…" maxlength="240">${escapeHtml(note)}</textarea>
      </div>
      <div class="popover-section">
        <span class="popover-section-label">Status Color (optional)</span>
        <div class="popover-swatches">
          ${swatchesHtml}
          <button type="button" class="pop-swatch-btn ${!statusId ? "selected" : ""}" data-pop-set-status="">
            <span>No color</span>
          </button>
        </div>
      </div>
    `;
  }

  dom.popoverBackdrop.hidden = false;
  dom.cellPopover.hidden = false;
  positionPopover(anchorEl);

  const noteInput = document.getElementById("popoverNoteInput");
  const clearNoteBtn = document.getElementById("popoverClearNoteBtn");
  if (noteInput) {
    noteInput.addEventListener("input", (e) => {
      const val = e.target.value;
      setCellNote(dayKey, slotId, val);
      if (clearNoteBtn) clearNoteBtn.hidden = !val.trim();
      renderStatusDeck();
      renderSchedule();
      renderLiveClockAndStatus();
    });
    noteInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        closeCellPopover();
      }
    });
    if (focusNote) {
      noteInput.focus();
      noteInput.setSelectionRange(noteInput.value.length, noteInput.value.length);
    }
  }
  if (clearNoteBtn && noteInput) {
    clearNoteBtn.addEventListener("click", () => {
      noteInput.value = "";
      setCellNote(dayKey, slotId, "");
      clearNoteBtn.hidden = true;
      renderStatusDeck();
      renderSchedule();
      renderLiveClockAndStatus();
      noteInput.focus();
    });
  }
}

function positionPopover(anchorEl) {
  if (window.innerWidth <= 720) {
    dom.cellPopover.style.left = "";
    dom.cellPopover.style.top = "";
    return;
  }

  const rect = anchorEl.getBoundingClientRect();
  const popRect = dom.cellPopover.getBoundingClientRect();
  const pad = 12;

  let left = rect.right + 10;
  if (left + popRect.width > window.innerWidth - pad) {
    left = rect.left - popRect.width - 10;
  }
  if (left < pad) {
    left = Math.max(pad, Math.min(rect.left, window.innerWidth - popRect.width - pad));
  }

  let top = rect.top;
  if (top + popRect.height > window.innerHeight - pad) {
    top = window.innerHeight - popRect.height - pad;
  }
  top = Math.max(pad, top);

  dom.cellPopover.style.left = `${left}px`;
  dom.cellPopover.style.top = `${top}px`;
}

function closeCellPopover() {
  dom.popoverBackdrop.hidden = true;
  dom.cellPopover.hidden = true;
  state.popoverCell = null;
}

/* ---------- Modal (Publish, Export/Import, Settings) ---------- */

function openModal(initialTab = "quick") {
  if (!CAN_EDIT) return;
  closeCellPopover();
  dom.modalBackdrop.hidden = false;
  dom.appModal.hidden = false;
  switchModalTab(initialTab);
  populateModalFields();
}

function closeModal() {
  dom.modalBackdrop.hidden = true;
  dom.appModal.hidden = true;
  dom.ghStatusMsg.hidden = true;
  dom.localStatusMsg.hidden = true;
  dom.desktopStatusMsg.hidden = true;
}

function switchModalTab(tabName) {
  const openTokenSection = tabName === "github";
  const resolvedTab = openTokenSection ? "quick" : tabName;

  document.querySelectorAll(".modal-tab").forEach((btn) => {
    const active = btn.dataset.tab === resolvedTab;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
  });

  ["settings", "slots", "quick", "export"].forEach((name) => {
    const panel = document.getElementById(`tab-${name}`);
    if (panel) panel.hidden = name !== resolvedTab;
  });

  if (openTokenSection && dom.ghTokenDetails && !IS_DESKTOP_APP) {
    dom.ghTokenDetails.open = true;
  }
  if (resolvedTab === "slots") {
    renderSlotEditor();
  }
  if (resolvedTab === "export") {
    dom.jsonPreview.value = JSON.stringify(state.data, null, 2);
  }
}

function renderSlotEditor() {
  if (!dom.slotEditorList) return;
  const startKey = state.data.settings?.weekStart || "sun";
  const startIdx = Math.max(0, DAY_META.findIndex((d) => d.key === startKey));
  const allDaysOrdered = Array.from({ length: 7 }, (_, i) => DAY_META[(startIdx + i) % 7]);
  const visibleSet = new Set(
    state.data.settings?.visibleDays?.length
      ? state.data.settings.visibleDays
      : DAY_META.map((d) => d.key)
  );

  if (dom.visibleDaysCheckboxes) {
    dom.visibleDaysCheckboxes.innerHTML = allDaysOrdered
      .map((day) => {
        const active = visibleSet.has(day.key);
        return `
          <button
            type="button"
            class="slot-day-chip ${active ? "is-selected" : ""}"
            data-visible-day="${day.key}"
            aria-pressed="${active ? "true" : "false"}"
          >${day.short}</button>
        `;
      })
      .join("");
  }

  const visibleDays = getOrderedVisibleDays();
  const visibleDayKeys = visibleDays.map((d) => d.key);
  const slots = state.data.slots || [];

  if (!slots.length) {
    dom.slotEditorList.innerHTML = `<div class="grid-empty-state"><p>No time slots yet. Click <strong>+ Add Time Slot</strong> above.</p></div>`;
    return;
  }

  dom.slotEditorList.innerHTML = slots
    .map((slot) => {
      const enabled = isSlotEnabled(slot);
      const selectedDays = Array.isArray(slot.days) ? slot.days : visibleDayKeys;
      const selectedSet = new Set(selectedDays);
      const allVisibleSelected = visibleDayKeys.every((k) => selectedSet.has(k));
      const invalidRange = parseMinutes(slot.end) <= parseMinutes(slot.start);

      const dayPillsHtml = visibleDays
        .map((day) => {
          const active = selectedSet.has(day.key);
          return `
            <button
              type="button"
              class="slot-day-chip ${active ? "is-selected" : ""}"
              data-slot-day="${escapeHtml(slot.id)}:${day.key}"
              aria-pressed="${active ? "true" : "false"}"
            >${day.short}</button>
          `;
        })
        .join("");

      return `
        <div class="slot-editor-row ${enabled ? "" : "is-disabled"} ${invalidRange ? "is-invalid" : ""}" data-editor-slot="${escapeHtml(slot.id)}">
          <div class="slot-editor-top">
            <label class="slot-enable-check" title="Show or hide this time slot">
              <input type="checkbox" data-slot-toggle="${escapeHtml(slot.id)}" ${enabled ? "checked" : ""} />
              <span class="sr-only">Show slot</span>
            </label>
            <div class="slot-time-inputs">
              <input type="time" value="${escapeHtml(slot.start)}" data-slot-field="start" data-slot-id="${escapeHtml(slot.id)}" aria-label="Start time" />
              <span class="time-sep">–</span>
              <input type="time" value="${escapeHtml(slot.end)}" data-slot-field="end" data-slot-id="${escapeHtml(slot.id)}" aria-label="End time" />
            </div>
            <span class="slot-preview-label mono-meta">${formatTime12(slot.start)} – ${formatTime12(slot.end)}</span>
            ${
              slots.length > 1
                ? `<button type="button" class="btn btn-danger-soft btn-xs" data-slot-delete="${escapeHtml(slot.id)}" aria-label="Delete time slot">Remove</button>`
                : ""
            }
          </div>
          ${invalidRange ? `<div class="slot-warn">End time should be after start time.</div>` : ""}
          <div class="slot-days-row">
            <span class="slot-days-label">Days:</span>
            <button
              type="button"
              class="slot-day-chip slot-day-all ${allVisibleSelected ? "is-selected" : ""}"
              data-slot-all-days="${escapeHtml(slot.id)}"
            >All</button>
            ${dayPillsHtml}
          </div>
        </div>
      `;
    })
    .join("");
}

async function detectLocalServer() {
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

function showLocalStatus(text, type, linkUrl = "") {
  dom.localStatusMsg.innerHTML = linkUrl
    ? `${escapeHtml(text)} <a href="${escapeHtml(linkUrl)}" target="_blank" rel="noopener noreferrer" class="inline-link">Open live page ↗</a>`
    : escapeHtml(text);
  dom.localStatusMsg.className = `status-banner ${type}`;
  dom.localStatusMsg.hidden = false;
}

async function saveViaLocalServer() {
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

async function publishViaLocalServer(customMessage = "") {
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

async function saveScheduleToFile() {
  if (!CAN_EDIT) return;
  state.data.updatedAt = new Date().toISOString();
  const payload = JSON.stringify(state.data, null, 2) + "\n";

  // Use native File System Access API when supported (allows overwriting schedule.json in place)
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

  // Fallback: standard browser download
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "schedule.json";
  a.click();
  URL.revokeObjectURL(url);
  showToast("Downloaded schedule.json");
}

function guessGitHubRepoFromLocation() {
  const host = window.location.hostname || "";
  if (host.endsWith(".github.io")) {
    const owner = host.replace(".github.io", "");
    const seg = window.location.pathname.split("/").filter(Boolean)[0];
    return seg ? `${owner}/${seg}` : `${owner}/${owner}.github.io`;
  }
  return "";
}

function getSavedGitHubCreds() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.GITHUB) || "{}");
  } catch {
    return {};
  }
}

function derivePagesUrlFromRepo(repo) {
  const clean = String(repo || "").trim().replace(/^https?:\/\/github\.com\//, "").replace(/\.git$/, "").replace(/\/$/, "");
  const [owner, name] = clean.split("/");
  if (!owner || !name) return "";
  if (name.toLowerCase() === `${owner.toLowerCase()}.github.io`) {
    return `https://${owner.toLowerCase()}.github.io/`;
  }
  return `https://${owner.toLowerCase()}.github.io/${name}/`;
}

function decodeBase64Utf8(b64) {
  const bin = atob(String(b64 || "").replace(/\s+/g, ""));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

async function syncFromGitHub(silent = false) {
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
    if (!state.hasDraft || !silent) {
      state.data = deepClone(state.publishedData);
      clearDraft();
      renderAll();
    }
    if (!silent) showToast("Synced latest live schedule");
    return true;
  } catch {
    if (!silent) showToast("Offline — using local schedule");
    return false;
  }
}

async function pushToGitHubApi({ repo, branch, filePath, token, message }) {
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

function showDesktopStatus(text, type, linkUrl = "") {
  dom.desktopStatusMsg.innerHTML = linkUrl
    ? `${escapeHtml(text)} <a href="${escapeHtml(linkUrl)}" target="_blank" rel="noopener noreferrer" class="inline-link">View Website ↗</a>`
    : escapeHtml(text);
  dom.desktopStatusMsg.className = `status-banner ${type}`;
  dom.desktopStatusMsg.hidden = false;
}

async function publishFromDesktop(overrideCreds = null) {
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

function syncSettingsControls() {
  const weekStart = state.data?.settings?.weekStart || "sun";
  if (dom.settingWeekStartGroup) {
    dom.settingWeekStartGroup.querySelectorAll("[data-week-start]").forEach((btn) => {
      const active = btn.dataset.weekStart === weekStart;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-checked", active ? "true" : "false");
    });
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

function populateModalFields() {
  // Quick Publish tab
  const hasServer = !IS_DESKTOP_APP && Boolean(state.localServer);
  dom.quickDesktopBox.hidden = !IS_DESKTOP_APP;
  dom.quickServerBox.hidden = !hasServer;
  dom.quickManualBox.hidden = IS_DESKTOP_APP || hasServer;
  if (dom.ghTokenDetails) {
    dom.ghTokenDetails.hidden = IS_DESKTOP_APP;
  }

  const savedGh = getSavedGitHubCreds();

  if (IS_DESKTOP_APP) {
    const repo = savedGh.repo || state.desktopConfig.defaultRepo || "";
    const branch = savedGh.branch || state.desktopConfig.defaultBranch || "main";
    const filePath = savedGh.path || state.desktopConfig.defaultPath || "schedule.json";
    const token = savedGh.token || "";
    const connected = Boolean(repo && token);

    dom.deskRepo.value = repo;
    dom.deskToken.value = token;
    dom.deskBranch.value = branch;
    dom.deskPath.value = filePath;

    dom.desktopConnectedBanner.hidden = !connected;
    dom.desktopDisconnectBtn.hidden = !connected;
    dom.desktopIntroText.hidden = connected;
    if (connected) {
      dom.desktopRepoMeta.textContent = repo;
      const pagesUrl = derivePagesUrlFromRepo(repo);
      dom.desktopLiveLink.href = pagesUrl || `https://github.com/${repo}`;
    }
  }

  if (hasServer) {
    const metaParts = [`branch ${state.localServer.branch || "main"}`];
    if (state.localServer.remoteUrl) {
      metaParts.push(state.localServer.remoteUrl.replace(/^https?:\/\/github\.com\//, "").replace(/\.git$/, ""));
    }
    dom.serverRepoMeta.textContent = metaParts.join(" · ");
    dom.localPublishBtn.hidden = !(state.localServer.isGitRepo && state.localServer.remoteUrl);
  }

  dom.ghRepo.value = savedGh.repo || state.desktopConfig.defaultRepo || guessGitHubRepoFromLocation();
  dom.ghBranch.value = savedGh.branch || "main";
  dom.ghPath.value = savedGh.path || "schedule.json";
  dom.ghToken.value = savedGh.token || "";
  dom.jsonPreview.value = JSON.stringify(state.data, null, 2);

  // Time Slots tab
  renderSlotEditor();

  // General Settings tab
  dom.settingTitle.value = state.data.profile.title || "";
  dom.settingSubtitle.value = state.data.profile.subtitle || "";
  dom.settingHideEdit.checked = Boolean(state.data.settings.hideEditButton);
  syncSettingsControls();
  updateDraftUI();
}

function encodeBase64Utf8(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

async function handleGitHubPublish(e) {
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

function showGhStatus(text, type) {
  dom.ghStatusMsg.textContent = text;
  dom.ghStatusMsg.className = `status-banner ${type}`;
  dom.ghStatusMsg.hidden = false;
}

/* ---------- Edit Mode & Interactions ---------- */

function setEditMode(enabled) {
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

function applyBrushToCell(dayKey, slotId) {
  if (!state.editMode || state.activeBrushId === "__note__") return;
  const target = state.activeBrushId === "__eraser__" ? null : state.activeBrushId;
  if (getCellStatusId(dayKey, slotId) === target) return;
  setCellStatus(dayKey, slotId, target);
  renderStatusDeck();
  renderSchedule();
  renderLiveClockAndStatus();
}

function bindEvents() {
  // Header controls
  dom.themeToggleBtn.addEventListener("click", toggleTheme);
  dom.colorGuideBtn.addEventListener("click", () => {
    if (dom.colorGuideDrawer.hidden) openColorGuide();
    else closeColorGuide();
  });
  dom.closeDrawerBtn.addEventListener("click", closeColorGuide);
  dom.drawerBackdrop.addEventListener("click", closeColorGuide);
  dom.popoverBackdrop.addEventListener("click", closeCellPopover);

  dom.editModeBtn.addEventListener("click", () => setEditMode(!state.editMode));
  dom.desktopSyncBtn.addEventListener("click", () => {
    if (state.hasDraft && !confirm("Reload live schedule from your website? Unsaved changes will be replaced.")) {
      return;
    }
    syncFromGitHub(false);
  });
  dom.quickSaveBtn.addEventListener("click", () => saveViaLocalServer());
  dom.publishBtn.addEventListener("click", () => {
    if (IS_DESKTOP_APP) {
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

  // View Switcher (Week / Day)
  document.querySelectorAll(".view-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      state.viewMode = tab.dataset.view;
      closeCellPopover();
      renderSchedule();
    });
  });

  // Clear Spotlight
  dom.clearFilterBtn.addEventListener("click", () => {
    state.spotlightStatusId = null;
    renderStatusDeck();
    renderSchedule();
  });

  // Status Chips & Edit Tools (Spotlight in View Mode, Brush selection in Edit Mode)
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

  // Day Picker Bar
  dom.dayPickerBar.addEventListener("click", (e) => {
    const pill = e.target.closest("[data-select-day]");
    if (!pill) return;
    state.selectedDayKey = pill.dataset.selectDay;
    closeCellPopover();
    renderDayFocusView(getOrderedVisibleDays());
  });

  // Grid Cell Interactions (Click, Drag-to-Paint, Right-click, Note button)
  dom.scheduleGrid.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;

    const openSlotsBtn = e.target.closest("[data-open-slots]");
    if (openSlotsBtn) {
      e.preventDefault();
      openModal("slots");
      return;
    }

    const enableBtn = e.target.closest("[data-enable-slot-day]");
    if (enableBtn && state.editMode) {
      e.preventDefault();
      const [slotId, dayKey] = enableBtn.dataset.enableSlotDay.split(":");
      const slot = state.data.slots.find((s) => s.id === slotId);
      if (slot) {
        if (!Array.isArray(slot.days)) {
          slot.days = getOrderedVisibleDays().map((d) => d.key);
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

    const noteBtn = e.target.closest("[data-note-cell]");
    const cell = e.target.closest(".slot-cell");
    if (!cell) return;

    if (noteBtn) {
      e.stopPropagation();
      openCellPopover(cell.dataset.day, cell.dataset.slot, cell, true);
      return;
    }

    if (state.editMode) {
      e.preventDefault();
      if (state.activeBrushId === "__note__") {
        openCellPopover(cell.dataset.day, cell.dataset.slot, cell, true);
        return;
      }
      closeCellPopover();
      state.isPainting = true;
      applyBrushToCell(cell.dataset.day, cell.dataset.slot);
    } else {
      openCellPopover(cell.dataset.day, cell.dataset.slot, cell);
    }
  });

  dom.scheduleGrid.addEventListener("mouseover", (e) => {
    if (!state.isPainting || !state.editMode || state.activeBrushId === "__note__") return;
    const cell = e.target.closest(".slot-cell");
    if (!cell) return;
    applyBrushToCell(cell.dataset.day, cell.dataset.slot);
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

  // Day Focus View Clicks
  dom.dayFocusView.addEventListener("click", (e) => {
    if (e.target.closest("[data-open-slots]")) {
      openModal("slots");
      return;
    }
    const card = e.target.closest(".day-slot-card");
    if (!card) return;
    openCellPopover(card.dataset.day, card.dataset.slot, card, state.editMode && state.activeBrushId === "__note__");
  });

  // Cell Popover Clicks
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
      // Re-highlight selection inside open popover
      const updatedAnchor =
        document.querySelector(`[data-day="${dayKey}"][data-slot="${slotId}"]`) || anchorEl;
      openCellPopover(dayKey, slotId, updatedAnchor);
    }
  });

  // Close popover when clicking outside
  document.addEventListener("mousedown", (e) => {
    if (dom.cellPopover.hidden) return;
    if (dom.cellPopover.contains(e.target)) return;
    if (e.target.closest(".slot-cell") || e.target.closest(".day-slot-card")) return;
    closeCellPopover();
  });

  // Color Guide Drawer Interactions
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
    // Spotlight in View Mode
    const spotlightCard = e.target.closest("[data-guide-spotlight]");
    if (spotlightCard && !state.editMode) {
      const sid = spotlightCard.dataset.guideSpotlight;
      state.spotlightStatusId = state.spotlightStatusId === sid ? null : sid;
      renderAll();
      return;
    }

    // Preset color swatch in Edit Mode
    const presetBtn = e.target.closest("[data-preset-color]");
    if (presetBtn && state.editMode) {
      const status = getStatusById(presetBtn.dataset.presetStatus);
      if (status) {
        status.color = presetBtn.dataset.presetColor;
        markDraftDirty();
        renderAll();
      }
      return;
    }

    // Delete status in Edit Mode (all custom colors can be removed; only "No color" remains)
    const delBtn = e.target.closest("[data-delete-status]");
    if (delBtn && state.editMode) {
      const sid = delBtn.dataset.deleteStatus;
      state.data.statuses = state.data.statuses.filter((s) => s.id !== sid);
      // Clean references in grid
      for (const dKey of Object.keys(state.data.grid || {})) {
        for (const sKey of Object.keys(state.data.grid[dKey] || {})) {
          if (state.data.grid[dKey][sKey] === sid) {
            delete state.data.grid[dKey][sKey];
          }
        }
      }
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
    const status = getStatusById(sid);
    if (!status) return;

    status[field] = e.target.value;
    markDraftDirty();

    // Update UI without stealing focus from text inputs inside drawer
    renderHeader();
    renderStatusDeck();
    renderSchedule();
    if (field === "color") {
      const card = e.target.closest(".guide-card");
      if (card) card.style.setProperty("--card-color", sanitizeColor(status.color));
      renderBalanceBar(dom.drawerBalanceBar, computeStatusStats());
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

  // Time Slots Editor interactions (Visible Days + Slots)
  dom.visibleDaysCheckboxes.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-visible-day]");
    if (!btn) return;
    const dayKey = btn.dataset.visibleDay;
    const current = new Set(
      state.data.settings?.visibleDays?.length
        ? state.data.settings.visibleDays
        : DAY_META.map((d) => d.key)
    );
    if (current.has(dayKey)) {
      if (current.size <= 1) {
        showToast("Keep at least one day visible");
        return;
      }
      current.delete(dayKey);
    } else {
      current.add(dayKey);
    }
    state.data.settings.visibleDays = DAY_META.map((d) => d.key).filter((k) => current.has(k));
    markDraftDirty();
    renderSlotEditor();
    renderAll();
  });

  dom.addSlotBtn.addEventListener("click", () => {
    const slots = state.data.slots || [];
    const last = slots[slots.length - 1];
    let nextStart = 9 * 60;
    if (last && last.end) {
      nextStart = Math.min(22 * 60 + 30, parseMinutes(last.end) + 10);
    }
    const nextEnd = Math.min(23 * 60 + 50, nextStart + 90);
    const id = `slot_${Date.now().toString(36)}`;
    state.data.slots.push({
      id,
      start: formatMinutesToHHMM(nextStart),
      end: formatMinutesToHHMM(nextEnd),
      enabled: true,
      days: getOrderedVisibleDays().map((d) => d.key)
    });
    markDraftDirty();
    renderSlotEditor();
    renderAll();
    dom.slotEditorList.lastElementChild?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  });

  dom.sortSlotsBtn.addEventListener("click", () => {
    state.data.slots.sort((a, b) => parseMinutes(a.start) - parseMinutes(b.start));
    markDraftDirty();
    renderSlotEditor();
    renderAll();
    showToast("Time slots sorted chronologically");
  });

  dom.resetDefaultSlotsBtn.addEventListener("click", () => {
    if (!confirm("Reset time slots to the 6 default windows (8:00 AM – 5:50 PM)?")) return;
    state.data.slots = deepClone(DEFAULT_DATA.slots);
    markDraftDirty();
    renderSlotEditor();
    renderAll();
    showToast("Restored default time slots");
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
    if (delBtn && state.data.slots.length > 1) {
      const sid = delBtn.dataset.slotDelete;
      state.data.slots = state.data.slots.filter((s) => s.id !== sid);
      // Clean grid & note entries for removed slot
      for (const dKey of Object.keys(state.data.grid || {})) {
        if (state.data.grid[dKey]) delete state.data.grid[dKey][sid];
      }
      for (const nKey of Object.keys(state.data.notes || {})) {
        if (nKey.endsWith(`:${sid}`)) delete state.data.notes[nKey];
      }
      markDraftDirty();
      renderSlotEditor();
      renderAll();
      return;
    }

    const allBtn = e.target.closest("[data-slot-all-days]");
    if (allBtn) {
      const sid = allBtn.dataset.slotAllDays;
      const slot = state.data.slots.find((s) => s.id === sid);
      if (slot) {
        const visibleKeys = getOrderedVisibleDays().map((d) => d.key);
        const current = new Set(Array.isArray(slot.days) ? slot.days : visibleKeys);
        const allSelected = visibleKeys.every((k) => current.has(k));
        slot.days = allSelected ? [] : [...visibleKeys];
        markDraftDirty();
        renderSlotEditor();
        renderAll();
      }
      return;
    }

    const dayBtn = e.target.closest("[data-slot-day]");
    if (dayBtn) {
      const [sid, dayKey] = dayBtn.dataset.slotDay.split(":");
      const slot = state.data.slots.find((s) => s.id === sid);
      if (slot) {
        const visibleKeys = getOrderedVisibleDays().map((d) => d.key);
        const current = new Set(Array.isArray(slot.days) ? slot.days : visibleKeys);
        if (current.has(dayKey)) current.delete(dayKey);
        else current.add(dayKey);
        slot.days = Array.from(current);
        markDraftDirty();
        renderSlotEditor();
        renderAll();
      }
    }
  });

  // Modal controls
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
    dom.deskToken.value = "";
    populateModalFields();
    renderHeader();
    showToast("Disconnected from GitHub");
  });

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

  // Export / Import JSON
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

  // Live General Settings (instant apply — no Save button trap)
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

  // Global Keyboard Shortcuts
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

/* ---------- Bootstrap ---------- */

async function init() {
  initTheme();

  // Default to Day view on narrow mobile screens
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

  // Restore local draft & edit URL param only when running locally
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

  // Live clock & current slot refresh every 15s (only re-render grid when active slot changes)
  const getLiveKey = () => {
    const live = getLiveSlotInfo();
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
