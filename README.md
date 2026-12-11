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

## Three Easy Ways to Update Your Status

### Option 1: Publish Directly from the Web App (Recommended)
1. Open your live GitHub Pages site and click **Update** (or press `E` / append `?edit=1`).
2. Click or drag to paint cells, customize colors/meanings in **Color Guide**, and add optional cell notes.
3. Click **Save & Publish → Push to GitHub**.
4. Enter `owner/repo`, branch (`main`), and a **Fine-grained GitHub Personal Access Token** scoped only to that repository with **Contents: Read and write** permission.
5. Click **Commit & Publish Live**. The app updates `schedule.json` via the GitHub API and GitHub Pages redeploys automatically in ~30 seconds.

### Option 2: Download & Replace `schedule.json`
1. Edit visually inside the app, then click **Save & Publish → Export / Import JSON → Download schedule.json**.
2. Commit the downloaded `schedule.json` to your repository.

### Option 3: Edit `schedule.json` Directly on GitHub
Open `schedule.json` on GitHub.com, click the pencil icon, adjust the `grid`, `statuses`, or `notes` entries, and commit directly to `main`.

> **Tip for a clean visitor-only UI:** In **Settings**, check *"Hide the 'Update' button for visitors"*. Visitors will see a clean read-only board, while you can still edit anytime by pressing `E` or visiting `https://your-site/?edit=1`.

## Local Preview

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`.
