import { DAY_META, NOTE_ICON_SVG } from "./constants.js";
import { CAN_EDIT, IS_CLOUD_EDITOR, IS_PWA_EDITOR, isStandalonePwa } from "./env.js";
import {
  computeStatusStats,
  escapeHtml,
  formatHoursDecimal,
  formatTime12,
  formatWeekRange,
  getCellNote,
  getCellStatusId,
  getContrastText,
  getCurrentWeekDates,
  getLiveSlotInfo,
  getOrderedVisibleDays,
  getSlotsForDay,
  getStatusById,
  getVisibleSlotsForDays,
  isScheduleEmpty,
  isSlotActiveOnDay,
  sanitizeColor
} from "./schedule-model.js";
import { dom, getSavedGitHubCreds, state } from "./state.js";

const EMPTY_CALENDAR_SVG = `<svg class="empty-state-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line><line x1="9" y1="16" x2="15" y2="16"></line></svg>`;

function renderEmptyScheduleMarkup() {
  const isEditing = CAN_EDIT && state.editMode;
  let description = "No availability or time slots have been published yet. Check back later.";
  let actionsHtml = "";

  if (isEditing) {
    description = "This schedule is currently empty. Add time slots or load the preset windows to get started.";
    actionsHtml = `
      <div class="empty-state-actions">
        <button type="button" class="btn btn-primary btn-sm" data-open-slots>+ Add Time Slots</button>
        <button type="button" class="btn btn-secondary btn-sm" data-load-preset-slots>Load Preset Slots</button>
      </div>
    `;
  } else if (CAN_EDIT) {
    description = "This schedule is currently empty. Switch to Edit Mode to add time slots and set your availability.";
    actionsHtml = `
      <div class="empty-state-actions">
        <button type="button" class="btn btn-primary btn-sm" data-start-editing>Set Up Schedule</button>
      </div>
    `;
  }

  return `
    <div class="grid-empty-state is-schedule-empty" role="status">
      <div class="empty-state-icon" aria-hidden="true">${EMPTY_CALENDAR_SVG}</div>
      <h2 class="empty-state-title">No schedule yet</h2>
      <p class="empty-state-desc">${description}</p>
      ${actionsHtml}
    </div>
  `;
}

export function renderHeader() {
  const { weekStartDate, weekEndDate } = getCurrentWeekDates(state.data);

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

  // Update toolbar buttons based on cloud editor (desktop / mobile PWA) vs local publish server (serve.py)
  const hasServer = CAN_EDIT && !IS_CLOUD_EDITOR && Boolean(state.localServer);
  const canGitPush = hasServer && state.localServer.isGitRepo && Boolean(state.localServer.remoteUrl);
  const deskCreds = IS_CLOUD_EDITOR ? getSavedGitHubCreds() : null;
  const isDeskConnected = Boolean(deskCreds && deskCreds.repo && deskCreds.token);

  if (dom.installPwaBtn) {
    dom.installPwaBtn.hidden = !(IS_PWA_EDITOR && !isStandalonePwa() && Boolean(state.installPromptEvent));
  }
  dom.desktopSyncBtn.hidden = !(IS_CLOUD_EDITOR && isDeskConnected);
  dom.quickSaveBtn.hidden = !hasServer;
  if (!state.isPublishing) {
    if (IS_CLOUD_EDITOR) {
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
  } else {
    dom.updatedAtDisplay.textContent = "Not updated yet";
  }

  renderLiveClockAndStatus();
}

export function renderLiveClockAndStatus() {
  const now = new Date();
  dom.clockDisplay.textContent = now.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit"
  });

  if (isScheduleEmpty(state.data)) {
    dom.liveNowDot.style.background = "#71717A";
    dom.liveNowDot.classList.remove("pulsing");
    dom.liveNowText.textContent = "No schedule set";
    return;
  }

  const live = getLiveSlotInfo(state.data, now);
  const visibleDays = getOrderedVisibleDays(state.data);
  const isTodayVisible = visibleDays.some((d) => d.key === live.todayKey);

  if (live.state === "active" && isTodayVisible) {
    const statusId = getCellStatusId(state.data, live.todayKey, live.slot.id);
    const status = getStatusById(state.data, statusId);
    const note = getCellNote(state.data, live.todayKey, live.slot.id);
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

export function renderBalanceBar(containerEl, stats) {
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

export function updateChipsRailOverflow() {
  if (!dom.statusChips || !dom.chipsRailWrap) return;
  const el = dom.statusChips;
  const canLeft = el.scrollLeft > 4;
  const canRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
  dom.chipsRailWrap.classList.toggle("can-scroll-left", canLeft);
  dom.chipsRailWrap.classList.toggle("can-scroll-right", canRight);
  if (dom.chipsScrollLeft) dom.chipsScrollLeft.hidden = !canLeft;
  if (dom.chipsScrollRight) dom.chipsScrollRight.hidden = !canRight;
}

export function renderStatusDeck() {
  const stats = computeStatusStats(state.data);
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
      ? isScheduleEmpty(state.data)
        ? `<span class="deck-empty-hint">No schedule set</span>`
        : `<span class="status-chip eraser-chip" aria-disabled="true" style="cursor:default;opacity:0.75;"><span>No color</span></span>`
      : "";

  dom.statusChips.innerHTML = chipsHtml + noColorDeckHtml;
  dom.editToolsGroup.innerHTML = toolsHtml;
  dom.editToolsGroup.hidden = !isEditing;
  renderBalanceBar(dom.weeklyBalanceBar, stats);
  requestAnimationFrame(updateChipsRailOverflow);
}

export function renderSchedule() {
  const visibleDays = getOrderedVisibleDays(state.data);
  if (!visibleDays.some((d) => d.key === state.selectedDayKey)) {
    state.selectedDayKey = visibleDays[0].key;
  }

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

export function renderWeekGrid(visibleDays) {
  if (isScheduleEmpty(state.data)) {
    dom.scheduleGrid.classList.add("is-empty-schedule");
    dom.scheduleGrid.innerHTML = renderEmptyScheduleMarkup();
    return;
  }

  dom.scheduleGrid.classList.remove("is-empty-schedule");

  const { todayKey, dateByDayKey } = getCurrentWeekDates(state.data);
  const live = getLiveSlotInfo(state.data);
  const slots = getVisibleSlotsForDays(state.data, visibleDays);

  dom.scheduleGrid.style.setProperty("--day-count", String(visibleDays.length));

  const parts = [];
  parts.push(`<div class="grid-corner" role="columnheader" aria-hidden="true"></div>`);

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
      const statusId = getCellStatusId(state.data, day.key, slot.id);
      const status = getStatusById(state.data, statusId);
      const note = getCellNote(state.data, day.key, slot.id);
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

export function renderDayFocusView(visibleDays) {
  const { todayKey, dateByDayKey } = getCurrentWeekDates(state.data);
  const live = getLiveSlotInfo(state.data);

  dom.dayPickerBar.style.setProperty("--day-count", String(visibleDays.length));
  dom.dayPickerBar.innerHTML = visibleDays
    .map((day) => {
      const d = dateByDayKey[day.key];
      const active = day.key === state.selectedDayKey;
      const isToday = day.key === todayKey;

      const seenColors = [];
      for (const slot of getSlotsForDay(state.data, day.key)) {
        const st = getStatusById(state.data, getCellStatusId(state.data, day.key, slot.id));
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
  if (isScheduleEmpty(state.data)) {
    dom.dayFocusView.innerHTML = renderEmptyScheduleMarkup();
    return;
  }

  const daySlots = getSlotsForDay(state.data, dayKey);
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
      const statusId = getCellStatusId(state.data, dayKey, slot.id);
      const status = getStatusById(state.data, statusId);
      const note = getCellNote(state.data, dayKey, slot.id);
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
              ${
                state.editMode
                  ? `<button type="button" class="slot-menu-btn day-note-btn ${note ? "has-note" : ""}" data-note-cell="true" aria-label="${note ? "Edit slot note" : "Add slot note"}" title="${note ? "Edit note & color" : "Add note"}">${NOTE_ICON_SVG}</button>`
                  : ""
              }
            </div>
          </div>
          ${note ? `<div class="day-card-note">${NOTE_ICON_SVG}<span>${escapeHtml(note)}</span></div>` : ""}
          ${
            !status && !note && state.editMode
              ? `<div class="day-card-meaning">${
                  state.activeBrushId === "__note__" || state.data.statuses.length === 0
                    ? "Tap to add a note or choose a color"
                    : state.activeBrushId === "__eraser__"
                      ? "Tap to clear color · Tap note icon for notes"
                      : "Tap to paint · Tap note icon for notes"
                }</div>`
              : ""
          }
        </div>
      `;
    })
    .join("");
}
