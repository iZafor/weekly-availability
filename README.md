<div align="center">

<img src="favicon.svg" alt="Weekly Availability icon" width="72" height="72" />

# Weekly Availability

**A lightweight, zero-build weekly availability board for GitHub Pages — with a cross-platform desktop app, installable mobile PWA editor, and 1-click publishing.**

[![CI Tests](https://github.com/iZafor/weekly-availability/actions/workflows/ci.yml/badge.svg)](https://github.com/iZafor/weekly-availability/actions/workflows/ci.yml)
[![Deploy to GitHub Pages](https://github.com/iZafor/weekly-availability/actions/workflows/pages.yml/badge.svg)](https://github.com/iZafor/weekly-availability/actions/workflows/pages.yml)
[![Latest Release](https://img.shields.io/github/v/release/iZafor/weekly-availability?label=desktop%20app)](https://github.com/iZafor/weekly-availability/releases)
[![Platforms](https://img.shields.io/badge/platforms-Web%20%C2%B7%20iOS%2FAndroid%20PWA%20%C2%B7%20Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-2563eb)](#editing--publishing)

[Live Site](https://izafor.github.io/weekly-availability/) · [Mobile PWA Editor](https://izafor.github.io/weekly-availability/editor.html) · [Desktop Releases](https://github.com/iZafor/weekly-availability/releases) · [Self-Host in 1 Minute](#deploy-to-github-pages-1-minute)

<br />

<img src="docs/screenshots/desktop-light.png" alt="Weekly Availability — Desktop View Mode (Light Theme)" width="100%" />

</div>

---

## Why Weekly Availability?

Share when you're free, in deep focus, in meetings, or unavailable — without accounts, backends, or subscriptions. Visitors get a fast, strictly read-only weekly schedule hosted for free on **GitHub Pages**, while you update it in seconds from your **iPhone/Android phone**, **Windows/macOS/Linux desktop app**, or **local terminal**.

### Highlights

- **Live Week & Time Awareness** — Automatically renders the current week's dates (starting Sat, Sun, or Mon), highlights **Today**, and pulses a live **NOW** badge on the active time slot with a real-time header status pill.
- **Customizable Time Slots & Visible Days** — Starts cleanly empty until configured. Add arbitrary start/end windows, toggle slots per day, hide unused days, or load 6 built-in **1h 30m** presets in one click.
- **Interactive Color Deck & Color Guide** — Visitors click any status chip to spotlight matching slots across the week with live slot counts. In Edit Mode, open **Color Guide** (`G`) for a weekly hours breakdown and live palette customization.
- **Fast Visual Editing & Independent Notes** — Click or click-and-drag on desktop (or 1-tap paint on mobile) to assign statuses, clear colors without losing notes, and attach per-slot notes independently of colors.
- **Automatic End-of-Week Reset** — Optional toggle under **Settings → General** that clears assigned colors and notes automatically when a new week begins, keeping your time slots and status palette intact.
- **Light & Dark Mode** — Defaults to crisp light paper mode with instant dark ink switching (`D`) and synced mobile PWA status-bar theming.
- **Strictly Read-Only Public Site** — The public root (`index.html`) never exposes editing controls to visitors. Publishing happens via your own fine-grained GitHub token stored only on your device, or via local `git`.

---

## Screenshots

### Dark Mode & Color Guide Studio
Live palette editing, weekly hours breakdown, and drag-to-paint controls in the desktop and web editor:

<p align="center">
  <img src="docs/screenshots/desktop-dark-editor.png" alt="Weekly Availability — Dark Mode with Color Guide Drawer" width="100%" />
</p>

### Mobile PWA Editor (iOS & Android)
Touch-first Day view, 1-tap status painting, per-slot note buttons, and a native-style Settings sheet:

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/mobile-editor.png" alt="Mobile PWA Editor — Day View" width="320" />
      <br />
      <sub><strong>Mobile Editor</strong> — 1-tap painting, live NOW card &amp; quick publish</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/mobile-settings.png" alt="Mobile Settings — Time Slots & Visible Days" width="320" />
      <br />
      <sub><strong>Mobile Settings</strong> — Visible days, custom time slots &amp; publish studio</sub>
    </td>
  </tr>
</table>

---

## Deploy to GitHub Pages (1 Minute)

1. Push (or fork) this repository to GitHub on branch `main`.
2. Open **Settings → Pages** in your repository.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. Push to `main` (or trigger `.github/workflows/pages.yml` manually). Your schedule goes live automatically — zero build tools required.

> [!TIP]
> Starting from a completely empty GitHub repository? Use the **Desktop App** below — on your very first publish, it automatically uploads the entire static website, `.github/workflows/pages.yml` (when **Workflows: Read and write** is enabled on your token), and `schedule.json`, and triggers deployment.

---

## Editing & Publishing

Choose whichever workflow fits your device — all four sync to the same `schedule.json`:

| Method | Platforms | Requirements | Best For |
| :--- | :--- | :--- | :--- |
| **Mobile & Web PWA** (`/editor.html`) | iOS, Android, Any Browser | GitHub fine-grained token | Updating on the go from your phone |
| **Desktop App** (Tauri) | Windows, macOS, Linux | GitHub fine-grained token | Standalone 1-click desktop editing |
| **Local Server** (`serve.py`) | Windows, macOS, Linux | Python 3 + local `git` | Developers (no GitHub token needed) |
| **Static / Direct JSON** | Any | Static server or editor | Manual `schedule.json` editing |

### 1. Mobile & Web Editor (Installable PWA for iOS & Android)
Update and publish directly from your phone — no app store needed:

1. Open your site's editor URL on your phone:
   ```text
   https://<username>.github.io/<repo>/editor.html
   ```
2. **Add to Home Screen** for full-screen standalone app mode and offline drafts:
   - **iOS (Safari)**: Tap **Share → Add to Home Screen**.
   - **Android (Chrome / Edge)**: Tap **Install App** in the toolbar (or **⋮ → Add to Home Screen**).
3. **First-time setup**: Tap **Connect & Publish** — your GitHub repository is pre-filled automatically on GitHub Pages — and paste a [GitHub fine-grained personal access token](https://github.com/settings/personal-access-tokens/new) scoped to your repo with **Repository permissions → Contents: Read and write**.
4. **Daily updates**: Pick a status chip, tap any slot card in **Day** or **Week** view to paint (or tap the note icon for slot notes), then tap **Publish Live**.

### 2. Cross-Platform Desktop App (Tauri)
A tiny (~5–10 MB) native desktop app for **Windows, macOS, and Linux** — no Python, Git, or terminal needed:

1. Download the latest installer from [**Releases**](https://github.com/iZafor/weekly-availability/releases) (`.msi` / `-setup.exe` for Windows, `.dmg` for Apple Silicon & Intel macOS, `.AppImage` / `.deb` for Linux), or build your own via **Actions → Build Desktop App (Cross-Platform)**.
2. Launch **Weekly Availability** — it opens straight into Edit Mode.
3. First time only: click **Connect & Publish**, enter any GitHub repository (`owner/repo`, GitHub URL, or GitHub Pages URL — even a brand-new empty repo), and paste your fine-grained access key (**Contents: Read and write**, plus **Workflows: Read and write** for new empty repos using GitHub Actions Pages).
4. If the repo is empty, the first publish automatically bootstraps the full website, `.github/workflows/pages.yml`, and `schedule.json`, and triggers the Pages workflow. Enable **Settings → Pages → Source → GitHub Actions** once (or **Deploy from a branch → `main`** if you didn't grant Workflows permission), then use **Publish Live** (1 click) and **Sync Live** anytime.

### 3. Local 1-Click Publish with `serve.py`
Run the zero-dependency local server using your existing local `git` credentials (no tokens required):

```bash
python3 serve.py
```

It opens `http://127.0.0.1:8000/?edit=1` directly in Edit Mode:
- Click **Publish Live** to save `schedule.json`, commit, and push to `origin` in one click.
- Click **Save** (`Ctrl+S` / `Cmd+S`) to write `schedule.json` locally without pushing yet.

### 4. Plain Static Server or Direct JSON
- Run `python3 -m http.server 8000` and use **Save & Publish → Save schedule.json** (File System Access API), or edit `schedule.json` directly and push to `main`.

---

## Keyboard Shortcuts

| Key | Action | Scope |
| :--- | :--- | :--- |
| `E` | Toggle Edit Mode | Local / App Editor |
| `G` | Toggle **Color Guide** drawer | Edit Mode |
| `N` | Select **Note** tool | Edit Mode |
| `Ctrl+S` / `Cmd+S` | Save `schedule.json` locally | Edit Mode |
| `D` | Toggle Light / Dark theme | Anywhere |
| `Esc` | Close popover, drawer, modal, or clear spotlight | Anywhere |

---

## Built-in Preset Time Windows

You can create any custom time slots or click **Load Preset Slots** / **Presets** for six 1h 30m windows:

| Slot | Window | Duration |
| :--- | :--- | :--- |
| `s1` | 8:00 AM – 9:30 AM | 1h 30m |
| `s2` | 9:40 AM – 11:10 AM | 1h 30m |
| `s3` | 11:20 AM – 12:50 PM | 1h 30m |
| `s4` | 1:00 PM – 2:30 PM | 1h 30m |
| `s5` | 2:40 PM – 4:10 PM | 1h 30m |
| `s6` | 4:20 PM – 5:50 PM | 1h 30m |

---

## Architecture & Privacy

- **Zero build step for the web app** — Pure HTML, CSS, and native ES modules (`app.js`, `js/*`) served directly as static files.
- **No backend or third-party servers** — Schedule data lives in your own GitHub repository (`schedule.json`).
- **On-device credentials** — GitHub fine-grained access tokens are stored exclusively in your device's local storage (`localStorage`) and sent only to `api.github.com` when you publish or sync.

```text
weekly-availability/
├── index.html              # Public read-only schedule (GitHub Pages root)
├── editor.html             # Installable mobile & web PWA editor
├── app.js & js/            # Modular ES frontend (model, render, overlays, events, publish)
├── styles.css              # Light/dark paper design system & mobile bottom sheets
├── manifest.webmanifest    # Read-only viewer PWA manifest
├── editor.webmanifest      # Standalone editor PWA manifest
├── sw.js                   # Offline-capable service worker
├── schedule.json           # Your published weekly schedule data
├── serve.py                # Zero-dependency local dev & 1-click git publisher
├── desktop/                # Cross-platform Tauri v2 desktop wrapper
└── tests/                  # Node unit tests, Python server tests & Playwright E2E suite
```

---

## Development & Testing

```bash
# JavaScript unit tests (Node 20+)
node --test tests/*.test.mjs

# Local server unit tests
python3 -m unittest tests/test_serve.py -v

# Playwright E2E tests (requires playwright + chromium)
python3 -m unittest tests/test_e2e.py -v

# Prepare desktop web bundle / run Tauri desktop app locally
cd desktop && npm install && npm run dev
```
