import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { DEFAULT_DATA, PRESET_SLOTS } from "../js/constants.js";
import {
  applyWeeklyResetIfNeeded,
  computeStatusStats,
  createNextSlot,
  decodeBase64Utf8,
  deepClone,
  encodeBase64Utf8,
  escapeHtml,
  formatHoursDecimal,
  formatMinutesToHHMM,
  formatTime12,
  formatWeekRange,
  getCellNote,
  getCellStatusId,
  getContrastText,
  getCurrentWeekDates,
  getLiveSlotInfo,
  getOrderedAllDays,
  getOrderedVisibleDays,
  getSlotsForDay,
  getStatusById,
  getVisibleSlotsForDays,
  hasScheduleEntries,
  isScheduleEmpty,
  isSlotActiveOnDay,
  isSlotEnabled,
  normalizeData,
  parseMinutes,
  removeSlotFromData,
  removeStatusFromData,
  sanitizeColor,
  setCellNoteInData,
  setCellStatusInData,
  shouldResetScheduleForNewWeek,
  sortSlotsByTime,
  toggleSlotAllDaysInData,
  toggleSlotDayInData,
  toggleVisibleDayInData
} from "../js/schedule-model.js";

describe("Formatting & encoding utilities", () => {
  it("parses HH:MM and formats 12-hour and 24-hour times", () => {
    assert.equal(parseMinutes("00:00"), 0);
    assert.equal(parseMinutes("08:00"), 480);
    assert.equal(parseMinutes("17:50"), 1070);

    assert.equal(formatTime12("00:00"), "12:00 AM");
    assert.equal(formatTime12("08:00"), "8:00 AM");
    assert.equal(formatTime12("12:50"), "12:50 PM");
    assert.equal(formatTime12("13:00"), "1:00 PM");
    assert.equal(formatTime12("17:50"), "5:50 PM");

    assert.equal(formatMinutesToHHMM(0), "00:00");
    assert.equal(formatMinutesToHHMM(570), "09:30");
    assert.equal(formatMinutesToHHMM(9999), "23:59");
    assert.equal(formatMinutesToHHMM(-50), "00:00");
  });

  it("formats hours cleanly", () => {
    assert.equal(formatHoursDecimal(0), "0h");
    assert.equal(formatHoursDecimal(90), "1.5h");
    assert.equal(formatHoursDecimal(180), "3h");
  });

  it("escapes HTML safely", () => {
    assert.equal(escapeHtml(`<script>"&'</script>`), "&lt;script&gt;&quot;&amp;&#39;&lt;/script&gt;");
    assert.equal(escapeHtml(null), "");
  });

  it("sanitizes hex colors and picks readable contrast foregrounds", () => {
    assert.equal(sanitizeColor("#10B981"), "#10B981");
    assert.equal(sanitizeColor("javascript:alert(1)"), "#64748B");
    assert.equal(sanitizeColor("#fff"), "#64748B");

    assert.equal(getContrastText("#000000"), "#ffffff");
    assert.equal(getContrastText("#10B981"), "#ffffff");
    assert.equal(getContrastText("#FFFFFF"), "#18181b");
    assert.equal(getContrastText("#FACC15"), "#18181b");
  });

  it("round-trips UTF-8 text through base64", () => {
    const sample = "Schedule 8:00 AM – 5:50 PM · বাংলা · 📅";
    assert.equal(decodeBase64Utf8(encodeBase64Utf8(sample)), sample);
  });
});

describe("Data normalization & calendar helpers", () => {
  it("uses an empty default schedule and preserves empty slots [] and statuses []", () => {
    assert.deepEqual(DEFAULT_DATA.slots, []);
    assert.deepEqual(DEFAULT_DATA.statuses, []);
    assert.deepEqual(DEFAULT_DATA.grid, {});
    assert.deepEqual(DEFAULT_DATA.notes, {});
    assert.equal(DEFAULT_DATA.profile.subtitle, "");
    assert.equal(isScheduleEmpty(DEFAULT_DATA), true);

    const emptyPayload = normalizeData({ slots: [], statuses: [] });
    assert.deepEqual(emptyPayload.slots, []);
    assert.deepEqual(emptyPayload.statuses, []);
    assert.equal(isScheduleEmpty(emptyPayload), true);

    const invalid = normalizeData(null);
    assert.equal(invalid.profile.title, DEFAULT_DATA.profile.title);
    assert.deepEqual(invalid.slots, []);
    assert.deepEqual(invalid.statuses, []);
  });

  it("orders days according to weekStart and filters visibleDays", () => {
    const data = deepClone(DEFAULT_DATA);
    data.settings.weekStart = "mon";
    data.settings.visibleDays = ["sun", "mon", "wed", "fri"];

    assert.deepEqual(
      getOrderedAllDays(data).map((d) => d.key),
      ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
    );
    assert.deepEqual(
      getOrderedVisibleDays(data).map((d) => d.key),
      ["mon", "wed", "fri", "sun"]
    );
  });

  it("computes current week dates accurately across month & year boundaries", () => {
    const data = deepClone(DEFAULT_DATA);
    data.settings.weekStart = "sun";

    // Tuesday, Dec 15, 2026 -> week is Sun Dec 13 – Sat Dec 19, 2026
    const res = getCurrentWeekDates(data, new Date(2026, 11, 15, 10, 0));
    assert.equal(res.todayKey, "tue");
    assert.equal(res.weekStartDate.getDate(), 13);
    assert.equal(res.weekEndDate.getDate(), 19);
    assert.equal(res.dateByDayKey.tue.getDate(), 15);

    // Cross-year: Thu Dec 31, 2026 (weekStart mon -> Mon Dec 28, 2026 – Sun Jan 3, 2027)
    data.settings.weekStart = "mon";
    const crossYear = getCurrentWeekDates(data, new Date(2026, 11, 31, 9, 0));
    assert.equal(crossYear.weekStartDate.getFullYear(), 2026);
    assert.equal(crossYear.weekEndDate.getFullYear(), 2027);
    assert.equal(formatWeekRange(crossYear.weekStartDate, crossYear.weekEndDate, "en-US"), "Dec 28, 2026 – Jan 3, 2027");

    // Cross-month same year: Nov 29 – Dec 5, 2026
    assert.equal(formatWeekRange(new Date(2026, 10, 29), new Date(2026, 11, 5), "en-US"), "Nov 29 – Dec 5, 2026");
  });
});

describe("Time slots, live status, and statistics", () => {
  it("handles enabled flag and per-day slot filtering", () => {
    const data = deepClone(DEFAULT_DATA);
    data.slots = [
      { id: "a", start: "08:00", end: "09:30", enabled: false },
      { id: "b", start: "10:00", end: "11:30", enabled: true, days: ["mon", "wed"] },
      { id: "c", start: "13:00", end: "14:00" }
    ];

    assert.equal(isSlotEnabled(data.slots[0]), false);
    assert.equal(isSlotEnabled(data.slots[2]), true);
    assert.equal(isSlotActiveOnDay(data.slots[1], "mon"), true);
    assert.equal(isSlotActiveOnDay(data.slots[1], "tue"), false);
    assert.equal(isSlotActiveOnDay(data.slots[2], "tue"), true);

    assert.deepEqual(
      getSlotsForDay(data, "mon").map((s) => s.id),
      ["b", "c"]
    );
    assert.deepEqual(
      getSlotsForDay(data, "tue").map((s) => s.id),
      ["c"]
    );

    const onlyTue = getOrderedVisibleDays({ settings: { weekStart: "sun", visibleDays: ["tue"] } });
    assert.deepEqual(
      getVisibleSlotsForDays(data, onlyTue).map((s) => s.id),
      ["c"]
    );
  });

  it("detects active slot, break window, and off-hours for today", () => {
    const data = deepClone(DEFAULT_DATA);
    data.slots = deepClone(PRESET_SLOTS);
    assert.equal(isScheduleEmpty(data), false);
    // Tue Dec 15, 2026 at 08:30 -> active s1
    const active = getLiveSlotInfo(data, new Date(2026, 11, 15, 8, 30));
    assert.equal(active.state, "active");
    assert.equal(active.slot.id, "s1");

    // 09:35 -> 10-min break before s2
    const brk = getLiveSlotInfo(data, new Date(2026, 11, 15, 9, 35));
    assert.equal(brk.state, "break");
    assert.equal(brk.nextSlot.id, "s2");

    // 19:00 -> off-hours
    const off = getLiveSlotInfo(data, new Date(2026, 11, 15, 19, 0));
    assert.equal(off.state, "off");
    assert.equal(off.slot, null);
  });

  it("computes status stats only across active visible cells", () => {
    const data = {
      settings: { weekStart: "sun", visibleDays: ["sun", "mon"] },
      slots: [
        { id: "s1", start: "08:00", end: "09:30", days: ["sun"] },
        { id: "s2", start: "10:00", end: "11:00", enabled: false }
      ],
      statuses: [{ id: "avail", label: "Available", color: "#10B981" }],
      grid: {
        sun: { s1: "avail", s2: "avail" },
        mon: { s1: "avail" } // inactive on mon!
      },
      notes: {}
    };

    const stats = computeStatusStats(data);
    assert.equal(stats.totalCells, 1);
    assert.equal(stats.counts.avail, 1);
    assert.equal(stats.minutesByStatus.avail, 90);
    assert.equal(stats.totalScheduledMinutes, 90);
  });
});

describe("Schedule mutations & color/note independence", () => {
  it("keeps notes independent from setting or clearing colors", () => {
    const data = deepClone(DEFAULT_DATA);
    data.slots = deepClone(PRESET_SLOTS);
    data.statuses = [
      { id: "available", label: "Available", color: "#10B981" },
      { id: "busy", label: "Busy", color: "#EF4444" }
    ];
    data.grid = {};
    data.notes = {};

    setCellNoteInData(data, "sun", "s1", "  Room 402  ");
    assert.equal(getCellNote(data, "sun", "s1"), "Room 402");
    assert.equal(getCellStatusId(data, "sun", "s1"), null);

    setCellStatusInData(data, "sun", "s1", "available");
    assert.equal(getStatusById(data, getCellStatusId(data, "sun", "s1")).label, "Available");
    assert.equal(getCellNote(data, "sun", "s1"), "Room 402");

    // Clearing color preserves note
    setCellStatusInData(data, "sun", "s1", null);
    assert.equal(getCellStatusId(data, "sun", "s1"), null);
    assert.equal(getCellNote(data, "sun", "s1"), "Room 402");

    // Clearing note preserves color
    setCellStatusInData(data, "sun", "s1", "busy");
    setCellNoteInData(data, "sun", "s1", "   ");
    assert.equal(getCellNote(data, "sun", "s1"), "");
    assert.equal(getCellStatusId(data, "sun", "s1"), "busy");
  });

  it("allows removing all custom statuses and cleans grid references", () => {
    const data = deepClone(DEFAULT_DATA);
    data.statuses = [{ id: "only", label: "Only", color: "#10B981" }];
    data.grid = { sun: { s1: "only" } };
    data.notes = { "sun:s1": "Keep me" };

    removeStatusFromData(data, "only");
    assert.deepEqual(data.statuses, []);
    assert.equal(getCellStatusId(data, "sun", "s1"), null);
    assert.equal(getCellNote(data, "sun", "s1"), "Keep me");
  });

  it("manages visible days and custom time slots cleanly", () => {
    const data = deepClone(DEFAULT_DATA);
    data.settings.visibleDays = ["sun", "mon"];

    assert.equal(toggleVisibleDayInData(data, "mon"), true);
    assert.deepEqual(data.settings.visibleDays, ["sun"]);
    // Cannot remove the last remaining visible day
    assert.equal(toggleVisibleDayInData(data, "sun"), false);
    assert.deepEqual(data.settings.visibleDays, ["sun"]);

    // First slot created on an empty schedule starts at 09:00–10:30
    const first = createNextSlot(data, "first_1");
    assert.equal(first.start, "09:00");
    assert.equal(first.end, "10:30");

    // Add after preset slots, toggle days, sort, and remove slots including the last slot
    data.slots = deepClone(PRESET_SLOTS);
    const added = createNextSlot(data, "custom_1");
    assert.equal(added.start, "18:00");
    assert.equal(added.end, "19:30");
    data.slots.push(added);

    toggleSlotAllDaysInData(data, "custom_1", ["sun"]);
    assert.deepEqual(added.days, []);
    toggleSlotDayInData(data, "custom_1", "sun", ["sun"]);
    assert.deepEqual(added.days, ["sun"]);

    data.slots.unshift({ id: "late", start: "21:00", end: "22:00" });
    sortSlotsByTime(data);
    assert.equal(data.slots[data.slots.length - 1].id, "late");

    setCellStatusInData(data, "sun", "late", "busy");
    setCellNoteInData(data, "sun", "late", "Late note");
    assert.equal(removeSlotFromData(data, "late"), true);
    assert.equal(getCellStatusId(data, "sun", "late"), null);
    assert.equal(getCellNote(data, "sun", "late"), "");

    // Can remove every remaining slot to return to an empty schedule
    for (const slot of [...data.slots]) {
      assert.equal(removeSlotFromData(data, slot.id), true);
    }
    assert.equal(isScheduleEmpty(data), true);
    assert.equal(removeSlotFromData(data, "missing"), false);
  });

  it("resets grid and notes at the end of the week only when enabled and a new week begins", () => {
    const makeSample = (weekStart, resetAtWeekEnd, updatedAt) => ({
      profile: { title: "Weekly Availability", subtitle: "", timezone: "auto" },
      settings: {
        weekStart,
        visibleDays: ["sun", "mon", "tue", "wed", "thu", "fri", "sat"],
        hideEditButton: false,
        resetAtWeekEnd
      },
      slots: deepClone(PRESET_SLOTS),
      statuses: [{ id: "avail", label: "Available", color: "#10B981" }],
      grid: { tue: { s1: "avail" } },
      notes: { "tue:s1": "Standup" },
      updatedAt
    });

    // Disabled -> never resets even in a later week
    const disabled = makeSample("sun", false, new Date(2026, 11, 15, 10, 0).toISOString());
    assert.equal(shouldResetScheduleForNewWeek(disabled, new Date(2026, 11, 21, 9, 0)), false);
    assert.equal(applyWeeklyResetIfNeeded(disabled, new Date(2026, 11, 21, 9, 0)), false);
    assert.equal(hasScheduleEntries(disabled), true);

    // Same week (Sat Dec 19, 23:59 with weekStart sun) -> does not reset
    const sameWeek = makeSample("sun", true, new Date(2026, 11, 15, 10, 0).toISOString());
    assert.equal(applyWeeklyResetIfNeeded(sameWeek, new Date(2026, 11, 19, 23, 59)), false);
    assert.equal(hasScheduleEntries(sameWeek), true);

    // Next week starts (Sun Dec 20, 00:00 with weekStart sun) -> clears grid & notes, keeps slots & statuses
    assert.equal(applyWeeklyResetIfNeeded(sameWeek, new Date(2026, 11, 20, 0, 0)), true);
    assert.deepEqual(sameWeek.grid, {});
    assert.deepEqual(sameWeek.notes, {});
    assert.equal(sameWeek.slots.length, PRESET_SLOTS.length);
    assert.equal(sameWeek.statuses.length, 1);

    // Already empty -> returns false
    assert.equal(applyWeeklyResetIfNeeded(sameWeek, new Date(2026, 11, 20, 0, 5)), false);

    // Respects Monday week start: Sun Dec 20 is still same week as Tue Dec 15; Mon Dec 21 resets
    const monStart = makeSample("mon", true, new Date(2026, 11, 15, 10, 0).toISOString());
    assert.equal(applyWeeklyResetIfNeeded(monStart, new Date(2026, 11, 20, 23, 59)), false);
    assert.equal(applyWeeklyResetIfNeeded(monStart, new Date(2026, 11, 21, 0, 0)), true);
    assert.deepEqual(monStart.grid, {});
    assert.deepEqual(monStart.notes, {});

    // Missing or invalid updatedAt -> does not reset
    const noTimestamp = makeSample("sun", true, "");
    assert.equal(applyWeeklyResetIfNeeded(noTimestamp, new Date(2026, 11, 20, 9, 0)), false);
  });
});
