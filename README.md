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

Editing and publishing tools are **automatically disabled on GitHub Pages** (and any public domain) so the hosted site stays strictly read-only for visitors. Run the app locally to update your schedule:

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000`, click **Update** (or press `E`), paint cells, customize colors/meanings in **Color Guide**, and publish using any of these options:

### Option 1: Push Directly to GitHub from the Local App
1. Click **Save & Publish → Push to GitHub**.
2. Enter `owner/repo`, branch (`main`), and a **Fine-grained GitHub Personal Access Token** scoped only to that repository with **Contents: Read and write** permission.
3. Click **Commit & Publish Live** — the app commits `schedule.json` via the GitHub API and GitHub Pages redeploys automatically in ~30 seconds.

### Option 2: Download `schedule.json` & Push via Git
1. Click **Save & Publish → Export / Import JSON → Download schedule.json**.
2. Replace `schedule.json` in your local repo, commit, and `git push`.

### Option 3: Edit `schedule.json` Directly
Edit `schedule.json` locally (or on GitHub.com) and push to `main`.
