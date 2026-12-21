import { COLOR_PRESETS, DAY_META, NOTE_ICON_SVG } from "./constants.js";
import {
  CAN_EDIT,
  IS_CLOUD_EDITOR,
  IS_PWA_EDITOR,
  derivePagesUrlFromRepo,
  guessGitHubRepoFromLocation,
  isIosDevice,
  isStandalonePwa,
  normalizeGitHubRepo
} from "./env.js";
import {
  computeStatusStats,
  escapeHtml,
  formatHoursDecimal,
  formatTime12,
  getCellNote,
  getCellStatusId,
  getCurrentWeekDates,
  getOrderedAllDays,
  getOrderedVisibleDays,
  getStatusById,
  isSlotEnabled,
  parseMinutes,
  sanitizeColor
} from "./schedule-model.js";
import { dom, getSavedGitHubCreds, setCellNote, state, syncSettingsControls, updateDraftUI } from "./state.js";
import {
  renderBalanceBar,
  renderHeader,
  renderLiveClockAndStatus,
  renderSchedule,
  renderStatusDeck
} from "./render.js";

export function renderAll() {
  renderHeader();
  renderStatusDeck();
  renderSchedule();
  if (!dom.colorGuideDrawer.hidden) {
    renderColorGuideDrawer();
  }
  updateDraftUI();
}

/* ---------- Creative Color Guide Drawer ---------- */

export function openColorGuide() {
  dom.drawerBackdrop.hidden = false;
  dom.colorGuideDrawer.hidden = false;
  dom.colorGuideBtn.setAttribute("aria-expanded", "true");
  renderColorGuideDrawer();
}

export function closeColorGuide() {
  dom.drawerBackdrop.hidden = true;
  dom.colorGuideDrawer.hidden = true;
  dom.colorGuideBtn.setAttribute("aria-expanded", "false");
}

export function renderColorGuideDrawer() {
  const stats = computeStatusStats(state.data);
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

export function positionPopover(anchorEl) {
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

export function closeCellPopover() {
  dom.popoverBackdrop.hidden = true;
  dom.cellPopover.hidden = true;
  state.popoverCell = null;
}

export function openCellPopover(dayKey, slotId, anchorEl, focusNote = false) {
  const day = DAY_META.find((d) => d.key === dayKey);
  const slot = state.data.slots.find((s) => s.id === slotId);
  if (!day || !slot) return;

  const { dateByDayKey } = getCurrentWeekDates(state.data);
  const dateStr = dateByDayKey[dayKey].toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const statusId = getCellStatusId(state.data, dayKey, slotId);
  const status = getStatusById(state.data, statusId);
  const note = getCellNote(state.data, dayKey, slotId);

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

/* ---------- Modal (Settings, Time Slots, Publish, JSON) ---------- */

export function openModal(initialTab = "quick") {
  if (!CAN_EDIT) return;
  closeCellPopover();
  dom.modalBackdrop.hidden = false;
  dom.appModal.hidden = false;
  switchModalTab(initialTab);
  populateModalFields();
}

export function closeModal() {
  dom.modalBackdrop.hidden = true;
  dom.appModal.hidden = true;
  dom.ghStatusMsg.hidden = true;
  dom.localStatusMsg.hidden = true;
  dom.desktopStatusMsg.hidden = true;
}

export function switchModalTab(tabName) {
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

  if (openTokenSection && dom.ghTokenDetails && !IS_CLOUD_EDITOR) {
    dom.ghTokenDetails.open = true;
  }
  if (resolvedTab === "slots") {
    renderSlotEditor();
  }
  if (resolvedTab === "export") {
    dom.jsonPreview.value = JSON.stringify(state.data, null, 2);
  }
}

export function renderSlotEditor() {
  if (!dom.slotEditorList) return;
  const allDaysOrdered = getOrderedAllDays(state.data);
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

  const visibleDays = getOrderedVisibleDays(state.data);
  const visibleDayKeys = visibleDays.map((d) => d.key);
  const slots = state.data.slots || [];

  if (!slots.length) {
    dom.slotEditorList.innerHTML = `<div class="grid-empty-state"><p>No time slots yet. Click <strong>+ Add Time Slot</strong> or <strong>Presets</strong> above.</p></div>`;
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
            <button type="button" class="btn btn-danger-soft btn-xs" data-slot-delete="${escapeHtml(slot.id)}" aria-label="Delete time slot">Remove</button>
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

export function populateModalFields() {
  const hasServer = !IS_CLOUD_EDITOR && Boolean(state.localServer);
  dom.quickDesktopBox.hidden = !IS_CLOUD_EDITOR;
  dom.quickServerBox.hidden = !hasServer;
  dom.quickManualBox.hidden = IS_CLOUD_EDITOR || hasServer;
  if (dom.ghTokenDetails) {
    dom.ghTokenDetails.hidden = IS_CLOUD_EDITOR;
  }

  const savedGh = getSavedGitHubCreds();

  if (IS_CLOUD_EDITOR) {
    const savedRepo = normalizeGitHubRepo(savedGh.repo || "");
    const guessedRepo = IS_PWA_EDITOR ? normalizeGitHubRepo(guessGitHubRepoFromLocation()) : "";
    const repo = savedRepo || normalizeGitHubRepo(state.desktopConfig.defaultRepo || "") || guessedRepo;
    const branch = savedGh.branch || state.desktopConfig.defaultBranch || "main";
    const filePath = savedGh.path || state.desktopConfig.defaultPath || "schedule.json";
    const token = savedGh.token || "";
    const connected = Boolean(savedRepo && token);

    dom.deskRepo.value = repo;
    dom.deskToken.value = token;
    dom.deskBranch.value = branch;
    dom.deskPath.value = filePath;

    dom.desktopConnectedBanner.hidden = !connected;
    dom.desktopDisconnectBtn.hidden = !connected;
    dom.desktopIntroText.hidden = connected;
    if (connected) {
      dom.desktopRepoMeta.textContent = `${savedRepo} · ${branch}`;
      const pagesUrl = derivePagesUrlFromRepo(savedRepo);
      dom.desktopLiveLink.href = pagesUrl || `https://github.com/${savedRepo}`;
    }

    if (dom.pwaInstallCard) {
      const showInstallCard = IS_PWA_EDITOR && !isStandalonePwa();
      dom.pwaInstallCard.hidden = !showInstallCard;
      if (showInstallCard) {
        const canPrompt = Boolean(state.installPromptEvent);
        if (dom.pwaInstallModalBtn) dom.pwaInstallModalBtn.hidden = !canPrompt;
        if (dom.pwaInstallHint) {
          if (canPrompt) {
            dom.pwaInstallHint.textContent =
              "Install this editor on your home screen for full-screen mobile access and offline drafts.";
          } else if (isIosDevice()) {
            dom.pwaInstallHint.textContent =
              "In Safari, tap Share → Add to Home Screen to install this editor as an app.";
          } else {
            dom.pwaInstallHint.textContent =
              "Use your browser menu (Install app / Add to Home Screen) for 1-tap mobile access.";
          }
        }
      }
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

  renderSlotEditor();

  dom.settingTitle.value = state.data.profile.title || "";
  dom.settingSubtitle.value = state.data.profile.subtitle || "";
  dom.settingHideEdit.checked = Boolean(state.data.settings.hideEditButton);
  dom.settingResetAtWeekEnd.checked = Boolean(state.data.settings.resetAtWeekEnd);
  syncSettingsControls();
  updateDraftUI();
}
