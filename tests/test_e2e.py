import http.server
import json
import os
import pathlib
import socketserver
import threading
import unittest

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
MIME = {
    ".html": "text/html",
    ".css": "text/css",
    ".js": "application/javascript",
    ".json": "application/json",
    ".webmanifest": "application/manifest+json",
    ".svg": "image/svg+xml",
    ".png": "image/png",
}


FIXTURE_SCHEDULE = {
    "profile": {"title": "Weekly Availability", "subtitle": "Test schedule", "timezone": "auto"},
    "settings": {
        "weekStart": "sun",
        "visibleDays": ["sun", "mon", "tue", "wed", "thu", "fri", "sat"],
        "hideEditButton": False,
    },
    "slots": [
        {"id": "s1", "start": "08:00", "end": "09:30"},
        {"id": "s2", "start": "09:40", "end": "11:10"},
        {"id": "s3", "start": "11:20", "end": "12:50"},
    ],
    "statuses": [
        {"id": "available", "label": "Available", "color": "#10B981"},
        {"id": "busy", "label": "Busy", "color": "#EF4444"},
    ],
    "grid": {
        "sun": {"s1": "available", "s2": "busy"},
        "mon": {"s1": "busy"},
    },
    "notes": {"sun:s2": "Team sync"},
    "updatedAt": "2026-12-15T00:00:00Z",
}


EMPTY_SCHEDULE = {
    "profile": {"title": "Weekly Availability", "subtitle": "", "timezone": "auto"},
    "settings": {
        "weekStart": "sun",
        "visibleDays": ["sun", "mon", "tue", "wed", "thu", "fri", "sat"],
        "hideEditButton": False,
        "resetAtWeekEnd": False,
    },
    "slots": [],
    "statuses": [],
    "grid": {},
    "notes": {},
    "updatedAt": "",
}


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, format, *args):
        pass


class TestWeeklyAvailabilityE2E(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.httpd = socketserver.TCPServer(("127.0.0.1", 0), QuietHandler)
        cls.port = cls.httpd.server_address[1]
        cls.server_thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.server_thread.start()
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch()

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()
        cls.httpd.shutdown()
        cls.httpd.server_close()

    def _new_page(self, width=1280, height=900, mobile=False):
        page = self.browser.new_page(
            viewport={"width": width, "height": height},
            is_mobile=mobile,
            has_touch=mobile,
        )
        errors = []
        page.on("pageerror", lambda err: errors.append(f"PAGEERROR: {err}"))
        page.on(
            "console",
            lambda msg: errors.append(f"CONSOLE {msg.type}: {msg.text}")
            if msg.type == "error"
            and "ERR_FAILED" not in msg.text
            and "404" not in msg.text
            else None,
        )
        def handle_route(route):
            url = route.request.url
            if "127.0.0.1" not in url:
                route.abort()
                return
            if url.split("?")[0].endswith("/schedule.json"):
                route.fulfill(
                    status=200,
                    content_type="application/json",
                    body=json.dumps(FIXTURE_SCHEDULE),
                )
                return
            route.continue_()

        page.route("**/*", handle_route)
        return page, errors

    def test_view_mode_spotlight_corner_badge_and_shortcuts_gated(self):
        page, errors = self._new_page()
        try:
            page.goto(f"http://127.0.0.1:{self.port}/", wait_until="domcontentloaded")
            page.wait_for_selector(".slot-cell")

            # No shortcuts visible or active in view mode
            self.assertEqual(page.locator(".chip-key").count(), 0)
            self.assertEqual(page.locator(".chip-count").count(), 0)
            page.keyboard.press("g")
            self.assertFalse(page.locator("#colorGuideDrawer").is_visible())

            # Clicking a color chip spotlights and shows floating top-right corner badge
            first_chip = page.locator("#statusChips .status-chip").first
            first_chip.click()
            self.assertEqual(page.locator(".chip-count").count(), 1)
            chip_box = first_chip.bounding_box()
            badge_box = page.locator(".chip-count").bounding_box()
            self.assertLess(badge_box["y"], chip_box["y"])

            # Clicking again clears spotlight and badge
            first_chip.click()
            self.assertEqual(page.locator(".chip-count").count(), 0)

            self.assertEqual(errors, [], f"Runtime errors: {errors}")
        finally:
            page.close()

    def test_edit_mode_independent_notes_and_remove_all_colors(self):
        page, errors = self._new_page()
        try:
            page.goto(f"http://127.0.0.1:{self.port}/?edit=1", wait_until="domcontentloaded")
            page.wait_for_selector(".slot-cell")

            # G opens Color Guide in edit mode
            page.keyboard.press("g")
            self.assertTrue(page.locator("#colorGuideDrawer").is_visible())
            page.keyboard.press("g")
            self.assertFalse(page.locator("#colorGuideDrawer").is_visible())

            # N activates Note tool; add note to an uncolored slot
            page.keyboard.press("n")
            self.assertTrue(
                page.locator('.status-chip[data-status-id="__note__"]').evaluate(
                    "el => el.classList.contains('is-active')"
                )
            )
            sun_s1 = page.locator('.slot-cell[data-day="sun"][data-slot="s1"]')
            sun_s1.click()
            page.locator('[data-pop-set-status=""]').click()
            page.locator("#popoverNoteInput").fill("Independent slot note")
            page.keyboard.press("Enter")
            self.assertIn("Independent slot note", sun_s1.inner_text())

            # Painting color preserves note
            page.locator("#statusChips .status-chip").first.click()
            sun_s1.click()
            self.assertTrue(sun_s1.evaluate("el => el.classList.contains('has-status') && el.classList.contains('has-note')"))
            self.assertIn("Independent slot note", sun_s1.inner_text())

            # Clearing color preserves note
            page.locator('.status-chip[data-status-id="__eraser__"]').click()
            sun_s1.click()
            self.assertTrue(sun_s1.evaluate("el => !el.classList.contains('has-status') && el.classList.contains('has-note')"))
            self.assertIn("Independent slot note", sun_s1.inner_text())

            # Removing ALL custom colors leaves only non-removable "No color" and persists across reload
            page.locator("#colorGuideBtn").click()
            while page.locator("[data-delete-status]").count() > 0:
                page.locator("[data-delete-status]").first.click()
            self.assertEqual(page.locator("[data-edit-status]").count(), 0)
            self.assertIn("No color", page.locator("#drawerStatusList").inner_text())

            page.reload(wait_until="domcontentloaded")
            page.wait_for_selector(".slot-cell")
            page.locator("#colorGuideBtn").click()
            self.assertEqual(page.locator("[data-edit-status]").count(), 0)

            self.assertEqual(errors, [], f"Runtime errors: {errors}")
        finally:
            page.close()

    def test_custom_time_slots_visible_days_and_live_settings(self):
        page, errors = self._new_page()
        try:
            page.goto(f"http://127.0.0.1:{self.port}/?edit=1", wait_until="domcontentloaded")
            page.wait_for_selector(".slot-cell")

            # Open Settings modal -> General live settings
            page.locator("#settingsBtn").click()
            self.assertTrue(page.locator("#tab-settings").is_visible())
            page.locator("#settingTitle").fill("Office Hours")
            self.assertEqual(page.locator("#profileTitle").inner_text(), "Office Hours")

            # Reset at end of week toggle & dynamic week-start hint
            self.assertIn("Sunday", page.locator("#settingResetWeekHint").inner_text())
            page.locator('[data-week-start="mon"]').click()
            self.assertIn("Monday", page.locator("#settingResetWeekHint").inner_text())
            page.locator('[data-week-start="sun"]').click()
            self.assertFalse(page.locator("#settingResetAtWeekEnd").is_checked())
            page.locator("#settingResetAtWeekEnd").check(force=True)
            self.assertTrue(page.locator("#settingResetAtWeekEnd").is_checked())

            # Switch to Time Slots tab -> toggle Visible Days live + add per-day custom slot
            page.locator('.modal-tab[data-tab="slots"]').click()
            self.assertTrue(page.locator("#tab-slots #visibleDaysCheckboxes").is_visible())
            page.locator('[data-visible-day="fri"]').click()
            page.locator('[data-visible-day="sat"]').click()
            self.assertEqual(page.locator(".day-header").count(), 5)

            page.locator("#addSlotBtn").click()
            new_row = page.locator(".slot-editor-row").last
            new_id = new_row.get_attribute("data-editor-slot")
            page.locator(f'[data-slot-id="{new_id}"][data-slot-field="start"]').fill("19:00")
            page.locator(f'[data-slot-id="{new_id}"][data-slot-field="end"]').fill("20:30")
            page.locator(f'[data-slot-all-days="{new_id}"]').click()
            page.locator(f'[data-slot-day="{new_id}:tue"]').click()
            page.locator("#doneModalBtn").click()

            self.assertEqual(page.locator(f'.slot-cell[data-slot="{new_id}"]').count(), 1)
            self.assertEqual(page.locator(".slot-cell-inactive").count(), 4)

            # Inline enable on Mon
            page.locator(f'[data-enable-slot-day="{new_id}:mon"]').click()
            self.assertEqual(page.locator(f'.slot-cell[data-slot="{new_id}"]').count(), 2)

            # Day view respects per-day slots
            page.locator('.view-tab[data-view="day"]').click()
            page.locator('[data-select-day="tue"]').click()
            self.assertIn("7:00 PM – 8:30 PM", page.locator("#dayFocusView").inner_text())
            page.locator('[data-select-day="thu"]').click()
            self.assertNotIn("7:00 PM – 8:30 PM", page.locator("#dayFocusView").inner_text())

            self.assertEqual(errors, [], f"Runtime errors: {errors}")
        finally:
            page.close()

    def test_mobile_day_view_and_week_view_no_autoscroll(self):
        page, errors = self._new_page(width=390, height=844, mobile=True)
        try:
            page.goto(f"http://127.0.0.1:{self.port}/", wait_until="domcontentloaded")
            page.wait_for_selector(".day-slot-card")
            self.assertTrue(page.locator("#dayFocusView").is_visible())

            page.locator('.view-tab[data-view="week"]').click()
            page.wait_for_timeout(150)
            scroll_left = page.locator("#scheduleGridWrap").evaluate("el => el.scrollLeft")
            self.assertEqual(scroll_left, 0)

            self.assertEqual(errors, [], f"Runtime errors: {errors}")
        finally:
            page.close()

    def test_github_pages_strictly_readonly(self):
        page = self.browser.new_page(viewport={"width": 1280, "height": 900})
        errors = []
        page.on("pageerror", lambda err: errors.append(f"PAGEERROR: {err}"))

        def serve_gh(route):
            url = route.request.url
            if url.startswith("https://izafor.github.io/weekly-availability"):
                rel = url.split("/weekly-availability", 1)[1].split("?")[0].lstrip("/") or "index.html"
                if rel == "schedule.json":
                    route.fulfill(
                        status=200,
                        content_type="application/json",
                        body=json.dumps(EMPTY_SCHEDULE),
                    )
                    return
                fp = ROOT / rel
                if fp.exists():
                    route.fulfill(
                        status=200,
                        content_type=MIME.get(fp.suffix, "application/octet-stream"),
                        body=fp.read_bytes(),
                    )
                    return
            route.abort()

        try:
            page.route("**/*", serve_gh)
            page.goto("https://izafor.github.io/weekly-availability/?edit=1&desktop=1", wait_until="domcontentloaded")
            page.wait_for_selector(".grid-empty-state.is-schedule-empty")

            # Empty default schedule shows read-only message with no edit buttons
            self.assertIn("No schedule yet", page.locator("#scheduleGrid").inner_text())
            self.assertEqual(page.locator("#liveNowText").inner_text(), "No schedule set")
            self.assertEqual(page.locator("[data-start-editing]").count(), 0)
            self.assertEqual(page.locator("[data-open-slots]").count(), 0)
            self.assertEqual(page.locator("[data-load-preset-slots]").count(), 0)

            self.assertFalse(page.locator("#editModeBtn").is_visible())
            self.assertFalse(page.locator("#editToolbar").is_visible())
            page.keyboard.press("e")
            self.assertFalse(page.locator("#editToolbar").is_visible())
            page.keyboard.press("g")
            self.assertFalse(page.locator("#colorGuideDrawer").is_visible())
            self.assertEqual(errors, [], f"Runtime errors: {errors}")
        finally:
            page.close()

    def test_empty_default_schedule_ui_and_setup_flow(self):
        page = self.browser.new_page(viewport={"width": 1280, "height": 900})
        errors = []
        page.on("pageerror", lambda err: errors.append(f"PAGEERROR: {err}"))

        def allow_local(route):
            url = route.request.url
            if "127.0.0.1" not in url:
                route.abort()
                return
            if url.split("?")[0].endswith("/schedule.json"):
                route.fulfill(
                    status=200,
                    content_type="application/json",
                    body=json.dumps(EMPTY_SCHEDULE),
                )
                return
            route.continue_()

        try:
            page.route("**/*", allow_local)
            page.goto(f"http://127.0.0.1:{self.port}/", wait_until="domcontentloaded")
            page.wait_for_selector(".grid-empty-state.is-schedule-empty")

            # Local view mode shows empty schedule message and setup CTA
            self.assertIn("No schedule yet", page.locator("#scheduleGrid").inner_text())
            self.assertEqual(page.locator("#liveNowText").inner_text(), "No schedule set")
            self.assertEqual(page.locator("#updatedAtDisplay").inner_text(), "Not updated yet")
            self.assertTrue(page.locator("#scheduleGrid [data-start-editing]").is_visible())

            # Day view also shows the empty schedule message
            page.locator('.view-tab[data-view="day"]').click()
            self.assertIn("No schedule yet", page.locator("#dayFocusView").inner_text())
            page.locator('.view-tab[data-view="week"]').click()

            # Clicking "Set Up Schedule" enters Edit Mode and opens Time Slots tab
            page.locator("#scheduleGrid [data-start-editing]").click()
            self.assertTrue(page.locator("#editToolbar").is_visible())
            self.assertTrue(page.locator("#tab-slots").is_visible())
            page.locator("#doneModalBtn").click()

            # Edit mode empty state offers both manual slot setup and preset loading
            self.assertTrue(page.locator("#scheduleGrid [data-open-slots]").is_visible())
            self.assertTrue(page.locator("#scheduleGrid [data-load-preset-slots]").is_visible())
            page.locator("#scheduleGrid [data-load-preset-slots]").click()
            page.wait_for_selector(".slot-cell")
            self.assertEqual(page.locator(".time-cell").count(), 6)

            # Removing all slots returns cleanly to the empty schedule message
            page.locator("#settingsBtn").click()
            page.locator('.modal-tab[data-tab="slots"]').click()
            while page.locator("[data-slot-delete]").count() > 0:
                page.locator("[data-slot-delete]").first.click()
            page.locator("#doneModalBtn").click()
            page.wait_for_selector("#scheduleGrid .grid-empty-state.is-schedule-empty")
            self.assertIn("No schedule yet", page.locator("#scheduleGrid").inner_text())

            self.assertEqual(errors, [], f"Runtime errors: {errors}")
        finally:
            page.close()

    def test_desktop_app_mode_one_click_publish(self):
        page = self.browser.new_page(viewport={"width": 1200, "height": 820})
        errors = []
        page.on("pageerror", lambda err: errors.append(f"PAGEERROR: {err}"))
        put_calls = []
        unwanted_fetches = []

        def mock_routes(route):
            url = route.request.url
            if "api.github.com/repos/" in url and "/contents/" in url:
                repo_part = url.split("api.github.com/repos/", 1)[1].split("/contents/", 1)[0]
                if route.request.method == "GET":
                    route.fulfill(status=200, content_type="application/json", body=json.dumps({"sha": "abc123"}))
                    return
                if route.request.method == "PUT":
                    put_calls.append({"repo": repo_part, "body": json.loads(route.request.post_data)})
                    route.fulfill(status=200, content_type="application/json", body=json.dumps({"commit": {"sha": "def456"}}))
                    return
            if "raw.githubusercontent.com/" in url:
                unwanted_fetches.append(url)
                route.abort()
                return
            if url.endswith("/desktop-config.json"):
                route.fulfill(
                    status=200,
                    content_type="application/json",
                    body=json.dumps({"defaultRepo": "", "defaultBranch": "main", "defaultPath": "schedule.json"}),
                )
                return
            if "127.0.0.1" in url:
                if url.split("?")[0].endswith("/schedule.json"):
                    route.fulfill(
                        status=200,
                        content_type="application/json",
                        body=json.dumps(EMPTY_SCHEDULE),
                    )
                    return
                route.continue_()
                return
            route.abort()

        try:
            page.route("**/*", mock_routes)
            page.goto(f"http://127.0.0.1:{self.port}/?desktop=1", wait_until="domcontentloaded")
            page.wait_for_selector(".grid-empty-state.is-schedule-empty")

            # Repo-agnostic startup: does not pre-fill or pull another user's repository
            self.assertEqual(unwanted_fetches, [])
            self.assertTrue(page.locator("#editToolbar").is_visible())
            self.assertEqual(page.locator("#publishBtnLabel").inner_text(), "Connect & Publish")

            # First user connects with a full GitHub repo URL
            page.locator("#publishBtn").click()
            self.assertEqual(page.locator("#deskRepo").input_value(), "")
            page.locator("#deskRepo").fill("invalid-repo")
            page.locator("#deskToken").fill("github_pat_alice")
            page.locator("#desktopPublishBtn").click()
            self.assertTrue(page.locator("#desktopStatusMsg").is_visible())
            self.assertEqual(len(put_calls), 0)

            page.locator("#deskRepo").fill("https://github.com/alice/my-availability/")
            page.locator("#desktopPublishBtn").click()
            page.wait_for_timeout(200)
            self.assertEqual(len(put_calls), 1)
            self.assertEqual(put_calls[0]["repo"], "alice/my-availability")
            self.assertEqual(page.locator("#desktopLiveLink").get_attribute("href"), "https://alice.github.io/my-availability/")
            page.locator("#doneModalBtn").click()

            # 1-click re-publish targets alice's repo directly
            self.assertEqual(page.locator("#publishBtnLabel").inner_text(), "Publish Live")
            page.locator("#publishBtn").click()
            page.wait_for_timeout(200)
            self.assertEqual(len(put_calls), 2)
            self.assertEqual(put_calls[1]["repo"], "alice/my-availability")
            self.assertFalse(page.locator("#appModal").is_visible())

            # Disconnecting allows switching to a completely different user's repo (via GitHub Pages URL)
            page.locator("#settingsBtn").click()
            page.locator('.modal-tab[data-tab="quick"]').click()
            page.locator("#desktopDisconnectBtn").click()
            self.assertEqual(page.locator("#deskRepo").input_value(), "")
            self.assertEqual(page.locator("#publishBtnLabel").inner_text(), "Connect & Publish")

            page.locator("#deskRepo").fill("https://bob.github.io/office-hours/")
            page.locator("#deskToken").fill("github_pat_bob")
            page.locator("#desktopPublishBtn").click()
            page.wait_for_timeout(200)
            self.assertEqual(len(put_calls), 3)
            self.assertEqual(put_calls[2]["repo"], "bob/office-hours")
            self.assertEqual(page.locator("#desktopLiveLink").get_attribute("href"), "https://bob.github.io/office-hours/")
            self.assertEqual(errors, [], f"Runtime errors: {errors}")
        finally:
            page.close()

    def test_desktop_app_bootstraps_full_website_on_empty_repo(self):
        page = self.browser.new_page(viewport={"width": 1200, "height": 820})
        errors = []
        page.on("pageerror", lambda err: errors.append(f"PAGEERROR: {err}"))

        repo_state = {
            "initialized": False,
            "bootstrapped": False,
            "workflow_exists": False,
            "pages_configured": False,
            "schedule_exists": False,
        }
        call_order = []
        init_puts = []
        blob_posts = []
        tree_payloads = []
        workflow_puts = []
        pages_posts = []
        schedule_puts = []
        dispatch_posts = []

        def mock_empty_repo(route):
            url = route.request.url
            method = route.request.method
            if url.startswith("https://api.github.com/repos/carol/brand-new-schedule/"):
                path = url.split("https://api.github.com/repos/carol/brand-new-schedule/", 1)[1].split("?")[0]
                if path == "contents/index.html" and method == "GET":
                    if repo_state["bootstrapped"]:
                        route.fulfill(status=200, content_type="application/json", body=json.dumps({"sha": "idx_sha"}))
                    else:
                        route.fulfill(status=404, content_type="application/json", body=json.dumps({"message": "Not Found"}))
                    return
                if path == "git/ref/heads/main" and method == "GET":
                    if not repo_state["initialized"]:
                        route.fulfill(status=409, content_type="application/json", body=json.dumps({"message": "Git Repository is empty."}))
                    else:
                        route.fulfill(status=200, content_type="application/json", body=json.dumps({"object": {"sha": "head_sha_1"}}))
                    return
                if path == "contents/.nojekyll" and method == "PUT":
                    repo_state["initialized"] = True
                    call_order.append("PUT .nojekyll")
                    init_puts.append(json.loads(route.request.post_data))
                    route.fulfill(
                        status=201,
                        content_type="application/json",
                        body=json.dumps({"commit": {"sha": "head_sha_1", "tree": {"sha": "tree_sha_0"}}}),
                    )
                    return
                if path == "git/blobs" and method == "POST":
                    blob_posts.append(json.loads(route.request.post_data))
                    blob_sha = f"blob_sha_{len(blob_posts)}"
                    route.fulfill(status=201, content_type="application/json", body=json.dumps({"sha": blob_sha}))
                    return
                if path == "git/trees" and method == "POST":
                    tree_payloads.append(json.loads(route.request.post_data))
                    route.fulfill(status=201, content_type="application/json", body=json.dumps({"sha": "tree_sha_1"}))
                    return
                if path == "git/commits" and method == "POST":
                    route.fulfill(status=201, content_type="application/json", body=json.dumps({"sha": "commit_sha_2"}))
                    return
                if path == "git/refs/heads/main" and method == "PATCH":
                    repo_state["bootstrapped"] = True
                    call_order.append("PATCH ref")
                    route.fulfill(status=200, content_type="application/json", body=json.dumps({"object": {"sha": "commit_sha_2"}}))
                    return
                if path == "contents/.github/workflows" and method == "GET":
                    if repo_state["workflow_exists"]:
                        route.fulfill(
                            status=200,
                            content_type="application/json",
                            body=json.dumps([{"name": "pages.yml", "path": ".github/workflows/pages.yml"}]),
                        )
                    else:
                        route.fulfill(status=404, content_type="application/json", body=json.dumps({"message": "Not Found"}))
                    return
                if path == "contents/.github/workflows/pages.yml" and method == "PUT":
                    repo_state["workflow_exists"] = True
                    call_order.append("PUT pages.yml")
                    workflow_puts.append(json.loads(route.request.post_data))
                    route.fulfill(status=201, content_type="application/json", body=json.dumps({"commit": {"sha": "commit_wf_1"}}))
                    return
                if path == "pages" and method == "GET":
                    if repo_state["pages_configured"]:
                        route.fulfill(status=200, content_type="application/json", body=json.dumps({"build_type": "workflow"}))
                    else:
                        route.fulfill(status=404, content_type="application/json", body=json.dumps({"message": "Not Found"}))
                    return
                if path == "pages" and method == "POST":
                    repo_state["pages_configured"] = True
                    call_order.append("POST pages")
                    pages_posts.append(json.loads(route.request.post_data))
                    route.fulfill(status=201, content_type="application/json", body=json.dumps({"build_type": "workflow"}))
                    return
                if path == "contents/schedule.json" and method == "GET":
                    if repo_state["schedule_exists"]:
                        route.fulfill(status=200, content_type="application/json", body=json.dumps({"sha": "sched_sha_1"}))
                    else:
                        route.fulfill(status=404, content_type="application/json", body=json.dumps({"message": "Not Found"}))
                    return
                if path == "contents/schedule.json" and method == "PUT":
                    repo_state["schedule_exists"] = True
                    call_order.append("PUT schedule.json")
                    schedule_puts.append(json.loads(route.request.post_data))
                    route.fulfill(status=200, content_type="application/json", body=json.dumps({"commit": {"sha": "commit_sha_3"}}))
                    return
                if path == "actions/workflows/pages.yml/dispatches" and method == "POST":
                    call_order.append("POST dispatch")
                    dispatch_posts.append(json.loads(route.request.post_data))
                    route.fulfill(status=204, body="")
                    return
            if url.endswith("/desktop-config.json"):
                route.fulfill(
                    status=200,
                    content_type="application/json",
                    body=json.dumps({"defaultRepo": "", "defaultBranch": "main", "defaultPath": "schedule.json"}),
                )
                return
            if "127.0.0.1" in url:
                if url.split("?")[0].endswith("/schedule.json"):
                    route.fulfill(status=200, content_type="application/json", body=json.dumps(EMPTY_SCHEDULE))
                    return
                route.continue_()
                return
            route.abort()

        try:
            page.route("**/*", mock_empty_repo)
            page.goto(f"http://127.0.0.1:{self.port}/?desktop=1", wait_until="domcontentloaded")
            page.wait_for_selector(".grid-empty-state.is-schedule-empty")

            # First publish to totally empty repo bootstraps the entire static website, Pages workflow, and schedule.json
            page.locator("#publishBtn").click()
            page.locator("#deskRepo").fill("carol/brand-new-schedule")
            page.locator("#deskToken").fill("github_pat_carol")
            page.locator("#desktopPublishBtn").click()
            page.wait_for_timeout(450)

            self.assertEqual(len(init_puts), 1)
            self.assertEqual(len(blob_posts), 4)
            self.assertTrue(all(b.get("encoding") == "base64" for b in blob_posts))
            self.assertEqual(len(tree_payloads), 1)
            uploaded_paths = {entry["path"] for entry in tree_payloads[0]["tree"]}
            for required in (
                "index.html",
                "editor.html",
                "styles.css",
                "app.js",
                "favicon.svg",
                "manifest.webmanifest",
                "editor.webmanifest",
                "sw.js",
                ".nojekyll",
                "js/constants.js",
                "js/env.js",
                "js/events.js",
                "js/overlays.js",
                "js/publish.js",
                "js/render.js",
                "js/schedule-model.js",
                "js/state.js",
                "icons/icon-180.png",
                "icons/icon-192.png",
                "icons/icon-512.png",
                "icons/icon-maskable-512.png",
            ):
                self.assertIn(required, uploaded_paths, f"Missing {required} in bootstrap tree")

            # Workflow file is created and schedule.json is committed via Contents API PUT AFTER it so Actions push triggers
            self.assertEqual(len(workflow_puts), 1)
            self.assertEqual(len(pages_posts), 1)
            self.assertEqual(pages_posts[0], {"build_type": "workflow"})
            self.assertEqual(len(schedule_puts), 1)
            self.assertEqual(len(dispatch_posts), 1)
            self.assertEqual(dispatch_posts[0], {"ref": "main"})
            self.assertEqual(
                call_order,
                ["PUT .nojekyll", "PATCH ref", "PUT pages.yml", "POST pages", "PUT schedule.json", "POST dispatch"],
            )

            # Status banner points to Actions & live website
            status_html = page.locator("#desktopStatusMsg").inner_html()
            self.assertIn("https://github.com/carol/brand-new-schedule/actions", status_html)
            self.assertIn("https://carol.github.io/brand-new-schedule/", status_html)
            page.locator("#doneModalBtn").click()

            # Second publish sees index.html and .github/workflows exist and updates ONLY schedule.json
            page.locator("#publishBtn").click()
            page.wait_for_timeout(250)
            self.assertEqual(len(tree_payloads), 1)
            self.assertEqual(len(workflow_puts), 1)
            self.assertEqual(len(pages_posts), 1)
            self.assertEqual(len(schedule_puts), 2)
            self.assertEqual(len(dispatch_posts), 1)
            self.assertEqual(errors, [], f"Runtime errors: {errors}")
        finally:
            page.close()

    def test_empty_repo_recovers_pages_workflow_after_enabling_workflow_permission(self):
        page = self.browser.new_page(viewport={"width": 1200, "height": 820})
        errors = []
        page.on("pageerror", lambda err: errors.append(f"PAGEERROR: {err}"))

        repo_state = {
            "initialized": False,
            "bootstrapped": False,
            "workflow_permission": False,
            "workflow_exists": False,
            "schedule_exists": False,
        }
        workflow_puts = []
        schedule_puts = []
        dispatch_posts = []

        def mock_repo(route):
            url = route.request.url
            method = route.request.method
            if url.startswith("https://api.github.com/repos/dave/new-board/"):
                path = url.split("https://api.github.com/repos/dave/new-board/", 1)[1].split("?")[0]
                if path == "contents/index.html" and method == "GET":
                    if repo_state["bootstrapped"]:
                        route.fulfill(status=200, content_type="application/json", body=json.dumps({"sha": "idx_sha"}))
                    else:
                        route.fulfill(status=404, content_type="application/json", body=json.dumps({"message": "Not Found"}))
                    return
                if path == "git/ref/heads/main" and method == "GET":
                    if not repo_state["initialized"]:
                        route.fulfill(status=409, content_type="application/json", body=json.dumps({"message": "Git Repository is empty."}))
                    else:
                        route.fulfill(status=200, content_type="application/json", body=json.dumps({"object": {"sha": "head_sha_1"}}))
                    return
                if path == "contents/.nojekyll" and method == "PUT":
                    repo_state["initialized"] = True
                    route.fulfill(
                        status=201,
                        content_type="application/json",
                        body=json.dumps({"commit": {"sha": "head_sha_1", "tree": {"sha": "tree_sha_0"}}}),
                    )
                    return
                if path == "git/blobs" and method == "POST":
                    route.fulfill(status=201, content_type="application/json", body=json.dumps({"sha": "blob_sha"}))
                    return
                if path == "git/trees" and method == "POST":
                    route.fulfill(status=201, content_type="application/json", body=json.dumps({"sha": "tree_sha_1"}))
                    return
                if path == "git/commits" and method == "POST":
                    route.fulfill(status=201, content_type="application/json", body=json.dumps({"sha": "commit_sha_2"}))
                    return
                if path == "git/refs/heads/main" and method == "PATCH":
                    repo_state["bootstrapped"] = True
                    route.fulfill(status=200, content_type="application/json", body=json.dumps({"object": {"sha": "commit_sha_2"}}))
                    return
                if path == "contents/.github/workflows" and method == "GET":
                    if repo_state["workflow_exists"]:
                        route.fulfill(
                            status=200,
                            content_type="application/json",
                            body=json.dumps([{"name": "pages.yml"}]),
                        )
                    else:
                        route.fulfill(status=404, content_type="application/json", body=json.dumps({"message": "Not Found"}))
                    return
                if path == "contents/.github/workflows/pages.yml" and method == "PUT":
                    workflow_puts.append(json.loads(route.request.post_data))
                    if not repo_state["workflow_permission"]:
                        route.fulfill(
                            status=403,
                            content_type="application/json",
                            body=json.dumps({"message": "Resource not accessible by personal access token"}),
                        )
                        return
                    repo_state["workflow_exists"] = True
                    route.fulfill(status=201, content_type="application/json", body=json.dumps({"commit": {"sha": "wf_sha"}}))
                    return
                if path == "pages" and method in ("GET", "POST"):
                    route.fulfill(status=403, content_type="application/json", body=json.dumps({"message": "Forbidden"}))
                    return
                if path == "contents/schedule.json" and method == "GET":
                    if repo_state["schedule_exists"]:
                        route.fulfill(status=200, content_type="application/json", body=json.dumps({"sha": "sched_sha"}))
                    else:
                        route.fulfill(status=404, content_type="application/json", body=json.dumps({"message": "Not Found"}))
                    return
                if path == "contents/schedule.json" and method == "PUT":
                    repo_state["schedule_exists"] = True
                    schedule_puts.append(json.loads(route.request.post_data))
                    route.fulfill(status=200, content_type="application/json", body=json.dumps({"commit": {"sha": "sched_commit"}}))
                    return
                if path == "actions/workflows/pages.yml/dispatches" and method == "POST":
                    dispatch_posts.append(json.loads(route.request.post_data))
                    route.fulfill(status=403, content_type="application/json", body=json.dumps({"message": "Forbidden"}))
                    return
            if url.endswith("/desktop-config.json"):
                route.fulfill(
                    status=200,
                    content_type="application/json",
                    body=json.dumps({"defaultRepo": "", "defaultBranch": "main", "defaultPath": "schedule.json"}),
                )
                return
            if "127.0.0.1" in url:
                if url.split("?")[0].endswith("/schedule.json"):
                    route.fulfill(status=200, content_type="application/json", body=json.dumps(EMPTY_SCHEDULE))
                    return
                route.continue_()
                return
            route.abort()

        try:
            page.route("**/*", mock_repo)
            page.goto(f"http://127.0.0.1:{self.port}/?desktop=1", wait_until="domcontentloaded")
            page.wait_for_selector(".grid-empty-state.is-schedule-empty")

            # First publish without Workflows: Read and write still publishes site + schedule and guides user
            page.locator("#publishBtn").click()
            page.locator("#deskRepo").fill("dave/new-board")
            page.locator("#deskToken").fill("github_pat_dave")
            page.locator("#desktopPublishBtn").click()
            page.wait_for_timeout(450)

            self.assertEqual(len(workflow_puts), 1)
            self.assertFalse(repo_state["workflow_exists"])
            self.assertEqual(len(schedule_puts), 1)
            self.assertEqual(len(dispatch_posts), 0)
            status_text = page.locator("#desktopStatusMsg").inner_text()
            self.assertIn("Workflows: Read and write", status_text)
            self.assertIn("https://github.com/dave/new-board/settings/pages", page.locator("#desktopStatusMsg").inner_html())

            # User turns on Workflows: Read and write and publishes again -> workflow is now added and schedule PUT runs after it
            repo_state["workflow_permission"] = True
            page.locator("#desktopPublishBtn").click()
            page.wait_for_timeout(350)

            self.assertEqual(len(workflow_puts), 2)
            self.assertTrue(repo_state["workflow_exists"])
            self.assertEqual(len(schedule_puts), 2)
            self.assertEqual(len(dispatch_posts), 1)
            status_html = page.locator("#desktopStatusMsg").inner_html()
            self.assertIn("added the GitHub Pages workflow", status_html)
            self.assertIn("https://github.com/dave/new-board/settings/pages", status_html)
            self.assertIn("https://github.com/dave/new-board/actions", status_html)
            self.assertEqual(errors, [], f"Runtime errors: {errors}")
        finally:
            page.close()

    def test_auto_reset_at_week_end_clears_stale_week_on_load(self):
        stale_schedule = json.loads(json.dumps(FIXTURE_SCHEDULE))
        stale_schedule["settings"]["resetAtWeekEnd"] = True
        # Timestamp well before the current week
        stale_schedule["updatedAt"] = "2020-01-01T12:00:00.000Z"

        page = self.browser.new_page(viewport={"width": 1280, "height": 900})
        errors = []
        page.on("pageerror", lambda err: errors.append(f"PAGEERROR: {err}"))

        def serve_stale(route):
            url = route.request.url
            if "127.0.0.1" not in url:
                route.abort()
                return
            if url.split("?")[0].endswith("/schedule.json"):
                route.fulfill(
                    status=200,
                    content_type="application/json",
                    body=json.dumps(stale_schedule),
                )
                return
            route.continue_()

        try:
            page.route("**/*", serve_stale)
            page.goto(f"http://127.0.0.1:{self.port}/?edit=1", wait_until="domcontentloaded")
            page.wait_for_selector(".slot-cell")

            # Time slots and status colors are preserved, while last week's cell colors and notes are cleared
            self.assertEqual(page.locator(".time-cell").count(), 3)
            self.assertEqual(page.locator(".slot-cell.has-status").count(), 0)
            self.assertEqual(page.locator(".slot-cell.has-note").count(), 0)
            self.assertTrue(page.locator("#draftBadge").is_visible())
            self.assertIn("New week started", page.locator("#toast").inner_text())

            # Toggle reflects enabled state in Settings
            page.locator("#settingsBtn").click()
            self.assertTrue(page.locator("#settingResetAtWeekEnd").is_checked())
            self.assertEqual(errors, [], f"Runtime errors: {errors}")
        finally:
            page.close()

    def test_mobile_pwa_editor_touch_painting_notes_and_publish(self):
        page = self.browser.new_page(
            viewport={"width": 390, "height": 844},
            is_mobile=True,
            has_touch=True,
        )
        errors = []
        page.on("pageerror", lambda err: errors.append(f"PAGEERROR: {err}"))
        put_calls = []

        def serve_pwa(route):
            url = route.request.url
            if "api.github.com/repos/" in url and "/contents/" in url:
                repo_part = url.split("api.github.com/repos/", 1)[1].split("/contents/", 1)[0]
                if route.request.method == "GET":
                    route.fulfill(status=200, content_type="application/json", body=json.dumps({"sha": "pwa_sha_1"}))
                    return
                if route.request.method == "PUT":
                    put_calls.append({"repo": repo_part, "body": json.loads(route.request.post_data)})
                    route.fulfill(status=200, content_type="application/json", body=json.dumps({"commit": {"sha": "pwa_commit_1"}}))
                    return
            if url.startswith("https://izafor.github.io/weekly-availability"):
                rel = url.split("/weekly-availability", 1)[1].split("?")[0].lstrip("/") or "index.html"
                if rel == "schedule.json":
                    route.fulfill(
                        status=200,
                        content_type="application/json",
                        body=json.dumps(FIXTURE_SCHEDULE),
                    )
                    return
                fp = ROOT / rel
                if fp.exists():
                    route.fulfill(
                        status=200,
                        content_type=MIME.get(fp.suffix, "application/octet-stream"),
                        body=fp.read_bytes(),
                    )
                    return
            route.abort()

        try:
            page.route("**/*", serve_pwa)
            page.goto("https://izafor.github.io/weekly-availability/editor.html", wait_until="domcontentloaded")
            page.wait_for_selector(".day-slot-card")

            # Dedicated editor manifest & auto edit mode in Day View on mobile
            self.assertEqual(page.locator('link[rel="manifest"]').get_attribute("href"), "./editor.webmanifest")
            self.assertTrue(page.locator("#editToolbar").is_visible())
            self.assertTrue(page.locator("#dayFocusView").is_visible())

            # Select Sunday explicitly, pick Busy brush, and 1-tap paint slot s1 without opening popover
            page.locator('[data-select-day="sun"]').tap()
            page.locator('#statusChips .status-chip[data-status-id="busy"]').tap()
            sun_s1_card = page.locator('.day-slot-card[data-day="sun"][data-slot="s1"]')
            sun_s1_card.tap()
            self.assertIn("Busy", sun_s1_card.inner_text())
            self.assertFalse(page.locator("#cellPopover").is_visible())

            # Tap the Day View note icon to add a note cleanly
            sun_s1_card.locator('[data-note-cell="true"]').tap()
            self.assertTrue(page.locator("#cellPopover").is_visible())
            page.locator("#popoverNoteInput").fill("Mobile check-in")
            page.locator("[data-close-popover]").tap()
            self.assertIn("Mobile check-in", sun_s1_card.inner_text())

            # Week View tap paints cleanly and keeps scroll at 0
            page.locator('.view-tab[data-view="week"]').tap()
            page.wait_for_selector(".slot-cell")
            self.assertEqual(page.locator("#scheduleGridWrap").evaluate("el => el.scrollLeft"), 0)
            page.locator('#statusChips .status-chip[data-status-id="available"]').tap()
            page.locator('.slot-cell[data-day="sun"][data-slot="s1"]').tap()
            self.assertIn("Available", page.locator('.slot-cell[data-day="sun"][data-slot="s1"]').inner_text())

            # Publish modal auto-prefills GitHub Pages repo and shows PWA install tip
            page.locator("#publishBtn").tap()
            self.assertEqual(page.locator("#deskRepo").input_value(), "izafor/weekly-availability")
            self.assertTrue(page.locator("#pwaInstallCard").is_visible())
            page.locator("#deskToken").fill("github_pat_mobile")
            page.locator("#desktopPublishBtn").tap()
            page.wait_for_timeout(250)

            self.assertEqual(len(put_calls), 1)
            self.assertEqual(put_calls[0]["repo"], "izafor/weekly-availability")
            page.locator("#doneModalBtn").tap()

            # 1-tap re-publish works directly from toolbar
            self.assertEqual(page.locator("#publishBtnLabel").inner_text(), "Publish Live")
            page.locator("#publishBtn").tap()
            page.wait_for_timeout(250)
            self.assertEqual(len(put_calls), 2)
            self.assertEqual(errors, [], f"Runtime errors: {errors}")
        finally:
            page.close()


if __name__ == "__main__":
    unittest.main()
