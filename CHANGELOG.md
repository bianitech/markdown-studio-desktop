# Changelog

All notable changes to the desktop app are documented here, newest first. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [SemVer](https://semver.org/).

## [2.11.6] - 2026-12-25

### Fixed

- The "file changed by another program" dialog no longer closes when clicking outside it; choose Reload or Ignore.

## [2.11.5] - 2026-12-22

### Fixed

- Images with a path relative to the opened Markdown file are shown in every mode and included in exported files.
- In the live editor, images written as `![](<path with spaces.png>)` are shown.

## [2.11.4] - 2026-12-18

### Fixed

- On Linux, the open app window is grouped with the app's launcher entry, so the dock and taskbar show the right icon and name.

### Changed

- Installer file names no longer contain the version (for example `Biani-Markdown-Studio-Setup.exe`), so a download link to the latest release always points to the newest installer.

## [2.11.3] - 2026-12-18

### Fixed

- The Linux `.deb` installer can be built again; its package information now links to the project homepage.

## [2.11.2] - 2026-12-18

### Changed

- Installers for Windows, macOS and Linux are now built on GitHub Actions and attached to the GitHub release of each version.

## [2.11.1] - 2026-12-17

### Fixed

- While a menu is open, pressing and holding on an empty part of the top menu bar moves the window again (the menu no longer closes instead).

## [2.11.0] - 2026-12-17

### Changed

- The desktop source is now published to its own repository (`bianitech/markdown-studio-desktop`) with `task desktop:push`.
- The desktop app version now matches the web app version (jumps from 0.7.x to 2.11.0).

## [0.8.0] - 2026-12-16

### Added

- On macOS the separate native window title bar is now merged into the app's 44px top menu, placing the traffic-light window buttons inline on the left so the top bar matches the light/dark theme and can be dragged to move the window.

## [0.7.0] - 2026-12-14

### Added

- On Windows and Linux the window title bar now matches the app's top menu color and follows the light/dark theme; drag the top menu to move the window.

## [0.6.0] - 2026-12-10

### Added

- Clicking a relative link to another Markdown file on the computer (for example `./setup.md`) in view mode or Preview opens that file in a new tab, or switches to its tab if it is already open. A missing file shows "File not found".
- The Open dialog, Save As and drag and drop now go through the desktop app, so every file opened or saved on the computer can follow its relative links and is saved back to the same file.

## [0.5.1] - 2026-12-10

### Changed

- Opening the same file again from the operating system (double-click, Open With) switches to its existing tab instead of opening a duplicate tab.

## [0.5.0] - 2026-12-10

### Added

- Files opened from the operating system (double-click, Open With) are also checked for outside changes when you return to the app, so they can be reloaded like files opened from the app.

## [0.4.1] - 2026-12-08

### Fixed

- Opening a Markdown file with the app from another Electron-based program (for example VS Code's "Open with default application") now opens the app window instead of doing nothing.

### Changed

- The installed app can no longer be used to run arbitrary Node.js code (via `ELECTRON_RUN_AS_NODE`, `NODE_OPTIONS` or `--inspect`), and only loads its code from the packaged archive.

## [0.4.0] - 2026-12-07

### Added

- Markdown files (`.md`, `.markdown`, `.mdown`) can be opened with the app by double-click, "Open With" or dropping them on the Dock icon, and the app can be set as the default app for them. On macOS the app now appears in the recommended list of "Open With".
- Each opened file becomes a Tab; saving writes back to the original file.
- Only one copy of the app runs: opening a file while the app is running adds it to the existing window.

### Changed

- The app icon has a black rounded background.

## [0.3.0] - 2026-12-06

### Added

- Right-click in the editor (live edit, raw edit) and input fields shows a menu with Undo, Redo, Cut, Copy, Paste, Delete and Select All.
- Right-click in the document view (including Preview) and error messages shows a Copy menu; on a link it also offers Copy Link, on an image Copy Image.
- Other areas (Main menu, Tab, Toolbar, Status bar) show no right-click menu. Menu labels follow the language chosen in the app's Settings.

### Changed

- The error shown when the app cannot start (missing installation files) follows the operating system language (Vietnamese or English) instead of always being Vietnamese.

## [0.2.0] - 2026-12-06

### Added

- The Windows installer shows a welcome page, lets you install for yourself only or for all users on the machine, and lets you choose the install folder; the welcome and finish pages show the app logo.
- The app shortcut is placed in a "Biani Markdown Studio" folder in the Start Menu.

## [0.1.1] - 2026-12-06

### Changed

- The installer packaging command is renamed from `task desktop:dist` to `task desktop:release`.

## [0.1.0] - 2026-12-06

### Added

- Desktop app for Windows, macOS and Linux that runs the PWA interface in its own window and works offline.
- Open/save `.md` files through the operating system's dialogs; Export saves through the Save dialog.
- Asks for confirmation before closing the window while documents have unsaved changes; the dialog follows the language chosen in the app's Settings.
- The title bar and native dialogs follow the light/dark theme chosen in the app's Settings.
- External links open in the default browser; the app window never navigates to external pages.
- The window shows no native menu bar (File, Edit, View, Window…) on Windows and Linux; every command is available from the app's Main menu.
