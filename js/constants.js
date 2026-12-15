export const DAY_META = [
  { key: "sun", short: "Sun", full: "Sunday", index: 0 },
  { key: "mon", short: "Mon", full: "Monday", index: 1 },
  { key: "tue", short: "Tue", full: "Tuesday", index: 2 },
  { key: "wed", short: "Wed", full: "Wednesday", index: 3 },
  { key: "thu", short: "Thu", full: "Thursday", index: 4 },
  { key: "fri", short: "Fri", full: "Friday", index: 5 },
  { key: "sat", short: "Sat", full: "Saturday", index: 6 }
];

export const COLOR_PRESETS = [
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

export const STORAGE_KEYS = {
  DRAFT: "weekly_availability_draft_v1",
  THEME: "weekly_availability_theme_v1",
  GITHUB: "weekly_availability_gh_v1"
};

export const NOTE_ICON_SVG = `<svg class="icon-note" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z"></path><path d="M15 3v6h6"></path><path d="M8 13h8"></path><path d="M8 17h5"></path></svg>`;

export const PRESET_SLOTS = [
  { id: "s1", start: "08:00", end: "09:30" },
  { id: "s2", start: "09:40", end: "11:10" },
  { id: "s3", start: "11:20", end: "12:50" },
  { id: "s4", start: "13:00", end: "14:30" },
  { id: "s5", start: "14:40", end: "16:10" },
  { id: "s6", start: "16:20", end: "17:50" }
];

export const DEFAULT_DATA = {
  profile: {
    title: "Weekly Availability",
    subtitle: "",
    timezone: "auto"
  },
  settings: {
    weekStart: "sun",
    visibleDays: ["sun", "mon", "tue", "wed", "thu", "fri", "sat"],
    hideEditButton: false,
    resetAtWeekEnd: false
  },
  slots: [],
  statuses: [],
  grid: {},
  notes: {},
  updatedAt: ""
};
