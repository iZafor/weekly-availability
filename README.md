# Weekly Availability

A lightweight, zero-build static web app for sharing your weekly availability on **GitHub Pages**, with local-only visual editing, a cross-platform **Tauri** desktop app, and 1-click publishing.

## Features

- **Empty-by-Default & Customizable Time Slots**: Starts with a clean empty-state schedule until you add your own time slots. Configure custom start/end times, per-day slot availability, visible days, or load the 6 built-in **1h 30m** preset windows (8:00 AM – 5:50 PM) in one click.
- **Current Week Awareness**: Automatically displays the current week's dates (configurable to start on Sat, Sun, or Mon), highlights **Today**, and pulses a live **NOW** indicator on the active time window with a real-time header status pill.
- **Interactive Color Deck & Color Guide**:
  - In View Mode, click any status chip to **spotlight** matching slots across the week with a live slot count badge.
  - Open **Color Guide** (`G` in Edit Mode) for a visual breakdown of weekly hours per status, live color/name editing, or remove all custom colors while keeping the built-in **No color** default.
- **Independent Per-Slot Notes**: Add notes to any time slot independently of its color using the **Note** tool (`N`), clicking a cell's note icon, or right-clicking a cell in Edit Mode.
- **Fast Visual Editing**: Press `E` (or click **Update** / open `?edit=1`) locally to click or click-and-drag across cells to paint statuses, or use **Clear color** without erasing notes.
- **Automatic End-of-Week Reset**: Optional setting under **Settings → General** to automatically clear assigned colors and notes when a new week begins (while keeping your time slots and color palette intact).
- **Week & Day Views + Mobile PWA & Dark Mode**: Responsive weekly grid with a touch-friendly Day view, installable iOS/Android PWA support, and light/dark theme toggle (`D`).

## Preset Time Windows

When setting up your schedule, you can create custom windows or click **Load Preset Slots** / **Presets** for six 1h 30m windows:

| Slot | Window | Duration |
| :--- | :--- | :--- |
| `s1` | 8:00 AM – 9:30 AM | 1h 30m |
| `s2` | 9:40 AM – 11:10 AM | 1h 30m |
| `s3` | 11:20 AM – 12:50 PM | 1h 30m |
| `s4` | 1:00 PM – 2:30 PM | 1h 30m |
| `s5` | 2:40 PM – 4:10 PM | 1h 30m |
| `s6` | 4:20 PM – 5:50 PM | 1h 30m |

## Deploy to GitHub Pages (1 Minute)

1. Push this folder to a new GitHub repository (on branch `main`).
2. In your repository on GitHub, open **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. Push to `main` (or trigger the included workflow `.github/workflows/pages.yml`). Your site goes live automatically — no build step required.

## Updating Your Status (Desktop, Mobile PWA & Local Editing)

Your public GitHub Pages root (`index.html`) stays **strictly read-only** for visitors (even with `?edit=1`). To update your schedule, use any of the options below:

### Option 1: Mobile & Web Editor (Installable PWA for iOS & Android)
Update and publish your schedule directly from your phone — no app store required.

1. Open your site's editor URL on your phone: `https://<username>.github.io/<repo>/editor.html`.
2. **Install to your Home Screen**:
   - **iOS (Safari)**: Tap **Share → Add to Home Screen**.
   - **Android (Chrome/Edge)**: Tap **Install App** in the toolbar (or **⋮ → Add to Home Screen**).
3. First time only: tap **Connect & Publish** — your GitHub repository is pre-filled automatically on GitHub Pages — and paste a GitHub fine-grained access key (**Contents: Read and write** on your repo).
4. Anytime after: tap a color brush, tap any time slot in **Day** or **Week** view to paint (or tap the note icon for slot notes), and tap **Publish Live** (1 tap). Your token stays only in your phone's local storage.

### Option 2: Lightweight Desktop App (Best for Desktop Users)
A tiny (~5–10 MB) standalone **Tauri** app for **Windows, macOS, and Linux** — no Python, Git, or terminal needed.

1. **Build installers automatically via GitHub Actions**:
   - Open the **Actions** tab → **Build Desktop App (Cross-Platform)** → **Run workflow** (or push a tag like `git tag v1.0.0 && git push --tags`).
   - Download the installer for Windows (`.msi`/`.exe`), macOS (`.dmg`), or Linux (`.AppImage`/`.deb`) from your repo's **Releases** page.
2. **Use the app (works with any GitHub repo — even a brand-new empty one)**:
   - Double-click **Weekly Availability** — it opens straight into Edit Mode.
   - First time only: click **Connect & Publish**, enter your own GitHub repository (`owner/repo`, GitHub URL, or GitHub Pages URL), and paste a GitHub fine-grained access key (**Contents: Read and write** on your repo).
   - If your repository is empty (missing `index.html`), the first publish automatically uploads the full static website along with `schedule.json` — then just enable GitHub Pages (**Settings → Pages → Deploy from a branch → `main`**). Subsequent publishes update `schedule.json` only.
   - Anytime after: update your schedule and click **Publish Live** (1 click), or click **Sync Live** to pull the latest schedule from your repo.

### Option 3: 1-Click Publish with `serve.py` (Local Dev)
Run the included zero-dependency local server:

```bash
python3 serve.py
```

It automatically opens the app in Edit Mode (`http://127.0.0.1:8000/?edit=1`):
1. Add time slots (or load presets), customize colors in **Color Guide**, and click or drag cells to paint statuses or add notes.
2. Click **Publish Live** (1 click) — saves `schedule.json`, commits, and pushes using your existing local `git` credentials (no GitHub tokens to create or paste).
   - Or click **Save** (`Ctrl+S` / `Cmd+S`) to save `schedule.json` to disk without pushing yet.

### Option 4: Plain Static Server or Direct Edit
- Run `python3 -m http.server 8000` and click **Save & Publish → Save schedule.json** (overwrites `schedule.json` via File System Access API), or edit `schedule.json` directly and push to `main`.

## Testing

```bash
# JavaScript unit tests (Node 20+)
node --test tests/*.test.mjs

# Local server unit tests
python3 -m unittest tests/test_serve.py -v

# Playwright E2E tests (requires playwright + chromium)
python3 -m unittest tests/test_e2e.py -v
```
