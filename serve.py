#!/usr/bin/env python3
"""
Local editor & 1-click GitHub Pages publisher for Weekly Availability.

Usage:
  python3 serve.py [--port 8000] [--no-open]

Serves the app on 127.0.0.1 and enables 1-click Save (writes schedule.json)
and 1-click Publish Live (writes schedule.json, commits, and pushes to GitHub)
using your existing local git credentials — no tokens to copy or paste.
"""

from __future__ import annotations

import argparse
import http.server
import json
import os
import re
import socketserver
import subprocess
import sys
import threading
import webbrowser
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent
SCHEDULE_PATH = ROOT / "schedule.json"
MAX_BODY_BYTES = 256 * 1024


def run_git(*args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["git", "-c", f"safe.directory={ROOT}", *args],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        check=False,
    )


def derive_pages_url(remote_url: str) -> str:
    remote_url = remote_url.strip()
    m = re.search(r"github\.com[:/]([^/]+)/([^/.]+?)(?:\.git)?$", remote_url)
    if not m:
        return ""
    owner, repo = m.group(1), m.group(2)
    if repo.lower() == f"{owner.lower()}.github.io":
        return f"https://{owner.lower()}.github.io/"
    return f"https://{owner.lower()}.github.io/{repo}/"


def get_git_status() -> dict[str, Any]:
    branch_res = run_git("rev-parse", "--abbrev-ref", "HEAD")
    branch = branch_res.stdout.strip() if branch_res.returncode == 0 else ""

    remote_res = run_git("remote", "get-url", "origin")
    remote_url = remote_res.stdout.strip() if remote_res.returncode == 0 else ""

    ahead_res = run_git("rev-list", "--count", "@{u}..HEAD")
    ahead = int(ahead_res.stdout.strip()) if ahead_res.returncode == 0 and ahead_res.stdout.strip().isdigit() else 0

    return {
        "ok": True,
        "mode": "local-server",
        "isGitRepo": branch_res.returncode == 0,
        "branch": branch or "main",
        "remoteUrl": remote_url,
        "pagesUrl": derive_pages_url(remote_url),
        "unpushedCommits": ahead,
    }


def validate_schedule(data: Any) -> tuple[bool, str]:
    if not isinstance(data, dict):
        return False, "Schedule payload must be a JSON object."
    if not isinstance(data.get("slots"), list) or not data["slots"]:
        return False, "Schedule must contain a non-empty 'slots' list."
    if not isinstance(data.get("statuses"), list) or not data["statuses"]:
        return False, "Schedule must contain a non-empty 'statuses' list."
    if not isinstance(data.get("grid"), dict):
        return False, "Schedule must contain a 'grid' object."
    return True, ""


def write_schedule_atomic(data: dict[str, Any]) -> None:
    tmp_path = ROOT / ".schedule.json.tmp"
    text = json.dumps(data, indent=2, ensure_ascii=False) + "\n"
    tmp_path.write_text(text, encoding="utf-8")
    os.replace(tmp_path, SCHEDULE_PATH)


class LocalAvailabilityHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, format: str, *args: Any) -> None:
        # Keep terminal output concise
        path = getattr(self, "path", "")
        if path.startswith("/__api/"):
            sys.stdout.write(f"[api] {self.command} {path}\n")
            sys.stdout.flush()

    def _send_json(self, status: int, payload: dict[str, Any]) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self) -> tuple[dict[str, Any] | None, str]:
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return None, "Invalid Content-Length."
        if length <= 0 or length > MAX_BODY_BYTES:
            return None, f"Payload must be between 1 and {MAX_BODY_BYTES} bytes."
        raw = self.rfile.read(length)
        try:
            parsed = json.loads(raw.decode("utf-8"))
        except Exception as exc:
            return None, f"Invalid JSON: {exc}"
        if not isinstance(parsed, dict):
            return None, "Request body must be a JSON object."
        return parsed, ""

    def do_GET(self) -> None:
        if self.path.split("?", 1)[0] == "/__api/status":
            self._send_json(200, get_git_status())
            return
        super().do_GET()

    def do_POST(self) -> None:
        route = self.path.split("?", 1)[0]
        if route not in ("/__api/save", "/__api/publish"):
            self._send_json(404, {"ok": False, "error": "Unknown API endpoint."})
            return

        body, err = self._read_json_body()
        if err or body is None:
            self._send_json(400, {"ok": False, "error": err})
            return

        schedule = body.get("schedule")
        valid, verr = validate_schedule(schedule)
        if not valid:
            self._send_json(400, {"ok": False, "error": verr})
            return

        try:
            write_schedule_atomic(schedule)
        except OSError as exc:
            self._send_json(500, {"ok": False, "error": f"Failed to write schedule.json: {exc}"})
            return

        if route == "/__api/save":
            self._send_json(200, {"ok": True, "saved": True, **get_git_status()})
            return

        # /__api/publish -> git add schedule.json, commit if changed, and git push
        status = get_git_status()
        if not status["isGitRepo"]:
            self._send_json(400, {"ok": False, "error": "Saved schedule.json, but this folder is not a git repository."})
            return
        if not status["remoteUrl"]:
            self._send_json(400, {"ok": False, "error": "Saved schedule.json, but no 'origin' git remote is configured."})
            return

        message = str(body.get("message") or "Update weekly availability").strip() or "Update weekly availability"

        add_res = run_git("add", "schedule.json")
        if add_res.returncode != 0:
            self._send_json(500, {"ok": False, "error": add_res.stderr.strip() or "git add failed."})
            return

        committed = False
        commit_hash = ""
        diff_res = run_git("diff", "--cached", "--quiet", "--", "schedule.json")
        if diff_res.returncode != 0:
            commit_res = run_git("commit", "-m", message, "--", "schedule.json")
            if commit_res.returncode != 0:
                self._send_json(500, {"ok": False, "error": commit_res.stderr.strip() or commit_res.stdout.strip() or "git commit failed."})
                return
            committed = True
            hash_res = run_git("rev-parse", "--short", "HEAD")
            commit_hash = hash_res.stdout.strip()

        push_res = run_git("push", "origin", status["branch"])
        if push_res.returncode != 0:
            err_msg = push_res.stderr.strip() or push_res.stdout.strip() or "git push failed."
            self._send_json(
                500,
                {
                    "ok": False,
                    "saved": True,
                    "committed": committed,
                    "error": f"Saved locally, but git push failed: {err_msg}",
                },
            )
            return

        self._send_json(
            200,
            {
                "ok": True,
                "saved": True,
                "committed": committed,
                "pushed": True,
                "commitHash": commit_hash,
                "pagesUrl": status["pagesUrl"],
                **get_git_status(),
            },
        )


class ReusableTCPServer(socketserver.TCPServer):
    allow_reuse_address = True


def main() -> None:
    parser = argparse.ArgumentParser(description="Run local Weekly Availability editor & 1-click publisher.")
    parser.add_argument("--port", type=int, default=8000, help="Port to bind on 127.0.0.1 (default: 8000)")
    parser.add_argument("--no-open", action="store_true", help="Do not open the browser automatically")
    args = parser.parse_args()

    httpd = None
    port = args.port
    for candidate in range(args.port, args.port + 20):
        try:
            httpd = ReusableTCPServer(("127.0.0.1", candidate), LocalAvailabilityHandler)
            port = candidate
            break
        except OSError:
            continue

    if httpd is None:
        print(f"Could not bind to any port in {args.port}..{args.port + 19}", file=sys.stderr)
        sys.exit(1)

    url = f"http://127.0.0.1:{port}/?edit=1"
    status = get_git_status()
    print(f"Weekly Availability editor running at {url}")
    if status["isGitRepo"] and status["remoteUrl"]:
        print(f"1-click Git publish ready -> {status['branch']} ({status['remoteUrl']})")
    print("Press Ctrl+C to stop.")

    if not args.no_open:
        threading.Timer(0.4, lambda: webbrowser.open(url)).start()

    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
