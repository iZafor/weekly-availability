# Weekly Availability

A lightweight, zero-build static web app showing your current week's availability across six **1h 30m** windows from **8:00 AM to 5:50 PM**, designed for effortless **GitHub Pages** deployment and instant status updates.

## Time Windows

| Slot | Window | Duration |
| :--- | :--- | :--- |
| `s1` | 8:00 AM – 9:30 AM | 1h 30m |
| `s2` | 9:40 AM – 11:10 AM | 1h 30m |
| `s3` | 11:20 AM – 12:50 PM | 1h 30m |
| `s4` | 1:00 PM – 2:30 PM | 1h 30m |
| `s5` | 2:40 PM – 4:10 PM | 1h 30m |
| `s6` | 4:20 PM – 5:50 PM | 1h 30m |

## Features

- **Current Week Awareness**: Automatically displays the current week's dates, highlights **Today**, and pulses a live **NOW** indicator on the active time window (with a real-time status badge in the header).
- **Interactive Color Deck & Slide-Over Color Guide**:
  - Hover status chips to read what each color means, or click one to **spotlight** matching windows across the week.
  - Open the **Color Guide** (`G`) for a full visual breakdown of weekly hours per color, detailed explanations, and live color/label/meaning customization in Edit Mode.
  - Click any cell for a contextual details popover (or right-click / click `•••` in Edit Mode for an inline swatch picker + optional cell note).
- **Fast Visual Editing**: Press `E` (or click **Update** / open `?edit=1`) to paint cells by clicking or **click-and-dragging** across the grid using number keys `1`–`9` (and `0` to clear).
- **Week & Day Views + Dark Mode**: Responsive grid with a mobile-friendly Day view and light/dark theme toggle (`D`).

## Deploy to GitHub Pages (1 Minute)

1. Push this folder to a new GitHub repository (on branch `main`).
2. In your repository on GitHub, open **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. Push to `main` (or trigger the included workflow `.github/workflows/pages.yml`). Your site goes live automatically — no build step required.

## Updating Your Status (Local-Only Editing)

Editing and publishing tools are **automatically disabled on GitHub Pages** so the hosted site stays strictly read-only for visitors.

### Option 1: 1-Click Publish with `serve.py` (Recommended)
Run the included zero-dependency local server:

```bash
python3 serve.py
```

It automatically opens the app in Edit Mode (`http://127.0.0.1:8000/?edit=1`):
1. Click or drag cells to paint statuses (and customize colors in **Color Guide**).
2. Click **Publish Live** (1 click) — saves `schedule.json`, commits, and pushes using your existing local `git` credentials (no GitHub tokens to create or paste).
   - Or click **Save** (`Ctrl+S` / `Cmd+S`) to save `schedule.json` to disk without pushing yet.

### Option 2: Plain Static Server (`http.server`)
If you run `python3 -m http.server 8000`:
- Click **Save & Publish → Save schedule.json** to overwrite `schedule.json` directly on disk (uses the File System Access API in Chromium/Edge, or downloads otherwise), then click **Copy git push command** — or use the **GitHub Token** tab to push via `api.github.com`.

### Option 3: Edit `schedule.json` Directly
Edit `schedule.json` locally (or on GitHub.com) and push to `main`.
