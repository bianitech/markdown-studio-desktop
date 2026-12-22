import { existsSync } from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, dialog } from 'electron';
import { APP_ORIGIN, registerAppProtocol, registerAppScheme } from './app-protocol.js';
import { registerCloseGuard } from './close-guard.js';
import { registerContextMenu } from './context-menu.js';
import { filesFromArgv, openFiles, registerFileIpc, resolveImage } from './ipc/file.js';
import { getDesktopSettings, registerSettingsIpc } from './ipc/settings.js';
import { MESSAGES } from './language/index.js';
import { isAppUrl, registerSecurity } from './security.js';
import { createMainWindow } from './window.js';

// Dev đọc ../pwa/dist (tính từ desktop/dist/main), bản đóng gói đọc extraResources
const bundleRoot = app.isPackaged
    ? path.join(process.resourcesPath, 'pwa')
    : path.join(import.meta.dirname, '../../../pwa/dist');

let mainWindow: BrowserWindow | undefined;

function openMainWindow(): void {
    const win = createMainWindow(`${APP_ORIGIN}/`);
    const getLanguage = () => getDesktopSettings().language;
    registerCloseGuard(win, getLanguage);
    registerContextMenu(win, getLanguage);
    mainWindow = win;
    win.on('closed', () => (mainWindow = undefined));
}

/** Mở file từ hệ điều hành vào cửa sổ chính; macOS không còn cửa sổ thì mở lại */
function openFromSystem(files: readonly string[]): void {
    if (!files.length) return;
    void openFiles(files);
    if (!app.isReady()) return;
    if (!mainWindow) openMainWindow();
    else if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow?.focus();
}

// Chỉ một instance (lock theo userData): mở file khi app đang chạy thì file vào cửa sổ đang có.
// exit thay vì quit để instance thứ hai không kịp tới whenReady và mở cửa sổ
if (!app.requestSingleInstanceLock()) app.exit();
app.on('second-instance', (_event, argv, workingDirectory) => openFromSystem(filesFromArgv(argv, workingDirectory)));

// macOS: Open With / double-click gửi open-file, lần mở đầu tới trước ready nên đăng ký ngay
app.on('open-file', (event, file) => {
    event.preventDefault();
    openFromSystem([file]);
});

registerAppScheme();

app.whenReady().then(() => {
    if (!existsSync(path.join(bundleRoot, 'index.html'))) {
        const text = MESSAGES[getDesktopSettings().language].startup;
        dialog.showErrorBox(app.name, app.isPackaged ? text.bundleMissingPackaged : text.bundleMissingDev);
        app.quit();
        return;
    }
    registerAppProtocol(bundleRoot, resolveImage);
    registerSecurity(APP_ORIGIN);
    registerSettingsIpc((url) => isAppUrl(url, APP_ORIGIN));
    registerFileIpc((url) => isAppUrl(url, APP_ORIGIN));
    openMainWindow();
    // Windows/Linux: file truyền qua argv khi mở app bằng file
    void openFiles(filesFromArgv(process.argv, process.cwd()));

    // macOS: bấm icon Dock khi không còn cửa sổ thì mở lại
    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) openMainWindow();
    });
}).catch((error: unknown) => {
    console.error('[main] startup', error);
    app.quit();
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});
