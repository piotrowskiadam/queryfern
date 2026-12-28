# Desktop app

Queryfern includes an optional Electron shell for Linux, Windows, and macOS. It runs the local Express server in-process and opens the UI in its own window. Prebuilt packages attach to [GitHub Releases](https://github.com/piotrowskiadam/queryfern/releases). For setup and release automation see [DEVELOPMENT.md](DEVELOPMENT.md#packaging-and-releases).

## Downloads and installation

| Platform | Release assets | Install |
| --- | --- | --- |
| Linux x64 | `queryfern_…_amd64.deb`, `queryfern-…-1.x86_64.rpm`, `queryfern-…-x86_64.AppImage`, `queryfern-…-linux-x64.tar.gz` | `sudo apt install ./queryfern_…_amd64.deb`, `sudo dnf install ./queryfern-…-1.x86_64.rpm`, or `chmod +x` and run the AppImage. The deb and rpm packages add a `queryfern` command and an app-grid entry. |
| Windows x64 | `Queryfern-Setup-….exe`, `queryfern-…-windows-x64.zip` | Run the installer or extract the portable zip and run `Queryfern.exe`. The installer creates Start Menu and Desktop shortcuts for the current user. |
| macOS (Apple Silicon & Intel) | `Queryfern-…-macos-arm64.dmg`, `Queryfern-…-macos-x64.dmg`, and matching `.zip` builds | Open the DMG and drag **Queryfern** to Applications. |

Windows and macOS builds are **unsigned** to keep the releases free and open. macOS builds are ad-hoc signed:

- **Windows.** SmartScreen may show "Windows protected your PC". Choose **More info → Run anyway**.
- **macOS.** On first launch, right-click **Queryfern.app → Open**, or run `xattr -dr com.apple.quarantine /Applications/Queryfern.app` if macOS says the app is damaged.

Connect your DataForSEO key in **Settings** on first launch. Cache, lists, and settings are stored in the platform's per-user app data folder, or pass `QUERYFERN_DATA_DIR` and `QUERYFERN_ENV_FILE` to share a specific `.data` and `.env`. Every release also includes a source snapshot and a self-contained web and API server archive, `queryfern-…-web.tar.gz`, which needs only Node.js 22+ and starts with `node server.cjs`.

## Build and install locally on Linux

To build and install the desktop app for the current Linux user:

```bash
npm run desktop:install
```

This builds the frontend, bundles the server with esbuild, packages an unpacked app into `release/Queryfern-linux-x64` with `@electron/packager`, and installs it under `~/.local/share/queryfern-app`:

| Item | Default path |
|---|---|
| Installed app | `~/.local/share/queryfern-app/queryfern` |
| App-grid launcher | `~/.local/share/applications/queryfern.desktop` |
| Desktop shortcut | `~/Desktop/queryfern.desktop` |
| Icon | `~/.local/share/icons/hicolor/512x512/apps/queryfern.png` |
| Shared data | `<project>/.data` |
| Shared credentials | `<project>/.env` |

Launch it from **GNOME Activities** by searching for Queryfern, or double-click the **Queryfern** icon on the Desktop.

## What the desktop wrapper does

- Runs an Electron window at 1440×940 with a minimum size of 1024×700. It uses the Queryfern icon, a minimal native menu with File, Edit, View, and Help plus the standard macOS app menu, and single-instance behavior. Launching it again focuses the existing window.
- Starts the bundled Express server in-process on `127.0.0.1:8787`, or the next free port when 8787 is in use. It waits for `/api/status` before showing the UI.
- Serves the production frontend from the app bundle. No browser tab or external URL loads inside the shell. External links open in your default browser.
- Shares the project `.data` folder and `.env` credentials through `QUERYFERN_DATA_DIR` and `QUERYFERN_ENV_FILE` in the Linux launcher, so keyword lists, cache, settings, and API credentials stay in sync with the web version. Without those variables it falls back to Electron's per-user data directory.
- On Linux it passes `--no-sandbox`, disables GPU and software rasterization, and sets `--disable-dev-shm-usage` for stability on VMs and machines without working GPU acceleration. All traffic stays on the local loopback interface.

## Desktop commands

```bash
npm run desktop:prepare       # build frontend + bundle desktop/server.cjs only
npm run desktop:start         # run the Electron shell from the project (development)
npm run desktop:package       # prepare + package Linux x64 into release/Queryfern-linux-x64
npm run desktop:package:win   # prepare + package Windows x64
npm run desktop:package:mac   # prepare + package macOS arm64 and x64
```

## Notes

- The packaged app is an unpacked Electron 45 x64 build and lives outside git in `release/`. `~/.local/share/queryfern-app` is a copy of it.
- If you move the project directory, re-run `npm run desktop:install` so the launcher points at the new `.data` and `.env` paths.
- `desktop:install` is optional. The web app works on Linux, macOS, and Windows with Node.js 22+.
