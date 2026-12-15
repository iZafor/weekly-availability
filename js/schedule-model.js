import { DAY_META, DEFAULT_DATA } from "./constants.js";

export function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export function parseMinutes(hhmm) {
  const [h, m] = String(hhmm).split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function formatTime12(hhmm) {
  const mins = parseMinutes(hhmm);
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function formatMinutesToHHMM(mins) {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(mins)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function formatHoursDecimal(totalMinutes) {
  const hours = totalMinutes / 60;
  return Number.isInteger(hours) ? `${hours}h` : `${hours.toFixed(1)}h`;
}

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sanitizeColor(hex) {
  return /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : "#64748B";
}

export function getContrastText(hex) {
  const clean = sanitizeColor(hex).slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? "#18181b" : "#ffffff";
}

export function encodeBase64Utf8(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function decodeBase64Utf8(b64) {
  const bin = atob(String(b64 || "").replace(/\s+/g, ""));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function isScheduleEmpty(data) {
  return !Array.isArray(data?.slots) || data.slots.length === 0;
}

export function hasScheduleEntries(data) {
  const hasGrid = Object.values(data?.grid || {}).some(
    (dayMap) => dayMap && Object.values(dayMap).some(Boolean)
  );
  if (hasGrid) return true;
  return Object.values(data?.notes || {}).some((note) => String(note ?? "").trim().length > 0);
}

export function shouldResetScheduleForNewWeek(data, now = new Date()) {
  if (!data?.settings?.resetAtWeekEnd) return false;
  if (!data.updatedAt) return false;
  const updatedDate = new Date(data.updatedAt);
  if (Number.isNaN(updatedDate.getTime())) return false;
  const { weekStartDate } = getCurrentWeekDates(data, now);
  return updatedDate.getTime() < weekStartDate.getTime();
}

export function applyWeeklyResetIfNeeded(data, now = new Date()) {
  if (!shouldResetScheduleForNewWeek(data, now)) return false;
  if (!hasScheduleEntries(data)) return false;
  data.grid = {};
  data.notes = {};
  return true;
}

export function normalizeData(raw) {
  const base = deepClone(DEFAULT_DATA);
  if (!raw || typeof raw !== "object") return base;

  return {
    profile: { ...base.profile, ...(raw.profile || {}) },
    settings: { ...base.settings, ...(raw.settings || {}) },
    slots: Array.isArray(raw.slots) ? raw.slots : base.slots,
    statuses: Array.isArray(raw.statuses) ? raw.statuses : base.statuses,
    grid: raw.grid && typeof raw.grid === "object" ? raw.grid : {},
    notes: raw.notes && typeof raw.notes === "object" ? raw.notes : {},
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : base.updatedAt
  };
}

export function getOrderedAllDays(data) {
  const startKey = data?.settings?.weekStart || "sun";
  const startIdx = Math.max(0, DAY_META.findIndex((d) => d.key === startKey));
  return Array.from({ length: 7 }, (_, i) => DAY_META[(startIdx + i) % 7]);
}

export function getOrderedVisibleDays(data) {
  const visibleSet = new Set(
    data?.settings?.visibleDays?.length
      ? data.settings.visibleDays
      : DAY_META.map((d) => d.key)
  );
  const ordered = getOrderedAllDays(data).filter((day) => visibleSet.has(day.key));
  return ordered.length ? ordered : [DAY_META[0]];
}

export function getCurrentWeekDates(data, now = new Date()) {
  const todayIndex = now.getDay(); // 0=Sun..6=Sat
  const startKey = data?.settings?.weekStart || "sun";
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

export function formatWeekRange(startDate, endDate, locale = undefined) {
  const sameYear = startDate.getFullYear() === endDate.getFullYear();
  const sameMonth = sameYear && startDate.getMonth() === endDate.getMonth();
  const startMonth = startDate.toLocaleDateString(locale, { month: "short" });
  const endMonth = endDate.toLocaleDateString(locale, { month: "short" });

  if (sameMonth) {
    return `${startMonth} ${startDate.getDate()} – ${endDate.getDate()}, ${endDate.getFullYear()}`;
  }
  if (sameYear) {
    return `${startMonth} ${startDate.getDate()} – ${endMonth} ${endDate.getDate()}, ${endDate.getFullYear()}`;
  }
  return `${startMonth} ${startDate.getDate()}, ${startDate.getFullYear()} – ${endMonth} ${endDate.getDate()}, ${endDate.getFullYear()}`;
}

export function getStatusById(data, id) {
  if (!id || !data?.statuses) return null;
  return data.statuses.find((s) => s.id === id) || null;
}

export function getCellStatusId(data, dayKey, slotId) {
  return data?.grid?.[dayKey]?.[slotId] || null;
}

export function setCellStatusInData(data, dayKey, slotId, statusId) {
  if (!data.grid) data.grid = {};
  if (!data.grid[dayKey]) data.grid[dayKey] = {};
  if (statusId) {
    data.grid[dayKey][slotId] = statusId;
  } else {
    delete data.grid[dayKey][slotId];
  }
}

export function getCellNote(data, dayKey, slotId) {
  return data?.notes?.[`${dayKey}:${slotId}`] || "";
}

export function setCellNoteInData(data, dayKey, slotId, note) {
  if (!data.notes) data.notes = {};
  const key = `${dayKey}:${slotId}`;
  const trimmed = String(note ?? "").trim();
  if (trimmed) {
    data.notes[key] = trimmed;
  } else {
    delete data.notes[key];
  }
}

export function isSlotEnabled(slot) {
  return Boolean(slot) && slot.enabled !== false;
}

export function isSlotActiveOnDay(slot, dayKey) {
  if (!isSlotEnabled(slot)) return false;
  if (Array.isArray(slot.days)) {
    return slot.days.includes(dayKey);
  }
  return true;
}

export function getVisibleSlotsForDays(data, visibleDays) {
  const slots = data?.slots || [];
  return slots.filter((slot) => visibleDays.some((d) => isSlotActiveOnDay(slot, d.key)));
}

export function getSlotsForDay(data, dayKey) {
  const slots = data?.slots || [];
  return slots.filter((slot) => isSlotActiveOnDay(slot, dayKey));
}

export function getLiveSlotInfo(data, now = new Date()) {
  const todayKey = DAY_META[now.getDay()].key;
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const slots = getSlotsForDay(data, todayKey)
    .slice()
    .sort((a, b) => parseMinutes(a.start) - parseMinutes(b.start));

  for (const slot of slots) {
    const start = parseMinutes(slot.start);
    const end = parseMinutes(slot.end);
    if (nowMins >= start && nowMins < end) {
      return { state: "active", todayKey, slot, todaySlots: slots };
    }
  }

  for (let i = 0; i < slots.length - 1; i++) {
    const end = parseMinutes(slots[i].end);
    const nextStart = parseMinutes(slots[i + 1].start);
    if (nowMins >= end && nowMins < nextStart) {
      return { state: "break", todayKey, nextSlot: slots[i + 1], todaySlots: slots };
    }
  }

  return { state: "off", todayKey, slot: null, todaySlots: slots };
}

export function computeStatusStats(data) {
  const visibleDays = getOrderedVisibleDays(data);
  const counts = {};
  const minutesByStatus = {};
  let totalScheduledMinutes = 0;
  let totalCells = 0;

  for (const status of data.statuses || []) {
    counts[status.id] = 0;
    minutesByStatus[status.id] = 0;
  }

  for (const day of visibleDays) {
    const daySlots = getSlotsForDay(data, day.key);
    totalCells += daySlots.length;
    for (const slot of daySlots) {
      const sid = getCellStatusId(data, day.key, slot.id);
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

export function removeStatusFromData(data, statusId) {
  data.statuses = (data.statuses || []).filter((s) => s.id !== statusId);
  for (const dKey of Object.keys(data.grid || {})) {
    for (const sKey of Object.keys(data.grid[dKey] || {})) {
      if (data.grid[dKey][sKey] === statusId) {
        delete data.grid[dKey][sKey];
      }
    }
  }
}

export function removeSlotFromData(data, slotId) {
  const slots = data.slots || [];
  const nextSlots = slots.filter((s) => s.id !== slotId);
  if (nextSlots.length === slots.length) return false;
  data.slots = nextSlots;
  for (const dKey of Object.keys(data.grid || {})) {
    if (data.grid[dKey]) delete data.grid[dKey][slotId];
  }
  for (const nKey of Object.keys(data.notes || {})) {
    if (nKey.endsWith(`:${slotId}`)) delete data.notes[nKey];
  }
  return true;
}

export function toggleVisibleDayInData(data, dayKey) {
  const current = new Set(
    data.settings?.visibleDays?.length
      ? data.settings.visibleDays
      : DAY_META.map((d) => d.key)
  );
  if (current.has(dayKey)) {
    if (current.size <= 1) return false;
    current.delete(dayKey);
  } else {
    current.add(dayKey);
  }
  data.settings.visibleDays = DAY_META.map((d) => d.key).filter((k) => current.has(k));
  return true;
}

export function toggleSlotAllDaysInData(data, slotId, visibleDayKeys) {
  const slot = (data.slots || []).find((s) => s.id === slotId);
  if (!slot) return false;
  const current = new Set(Array.isArray(slot.days) ? slot.days : visibleDayKeys);
  const allSelected = visibleDayKeys.every((k) => current.has(k));
  slot.days = allSelected ? [] : [...visibleDayKeys];
  return true;
}

export function toggleSlotDayInData(data, slotId, dayKey, visibleDayKeys) {
  const slot = (data.slots || []).find((s) => s.id === slotId);
  if (!slot) return false;
  const current = new Set(Array.isArray(slot.days) ? slot.days : visibleDayKeys);
  if (current.has(dayKey)) current.delete(dayKey);
  else current.add(dayKey);
  slot.days = Array.from(current);
  return true;
}

export function createNextSlot(data, id = `slot_${Date.now().toString(36)}`) {
  const slots = data.slots || [];
  const last = slots[slots.length - 1];
  let nextStart = 9 * 60;
  if (last && last.end) {
    nextStart = Math.min(22 * 60 + 30, parseMinutes(last.end) + 10);
  }
  const nextEnd = Math.min(23 * 60 + 50, nextStart + 90);
  return {
    id,
    start: formatMinutesToHHMM(nextStart),
    end: formatMinutesToHHMM(nextEnd),
    enabled: true,
    days: getOrderedVisibleDays(data).map((d) => d.key)
  };
}

export function sortSlotsByTime(data) {
  (data.slots || []).sort((a, b) => parseMinutes(a.start) - parseMinutes(b.start));
}
