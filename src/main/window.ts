import path from 'node:path';
import { app, BrowserWindow, nativeTheme } from 'electron';

// Khớp --win (nền Main menu) và --text ở pwa/src/theme/{theme}/tokens.css — đổi token thì sửa ở đây
const TITLE_BAR_COLORS = {
    light: { color: '#f3f3f5', symbolColor: '#1d1d1f' },
    dark: { color: '#282b30', symbolColor: '#e4e2e3' },
};
// height của .mainmenu (44px, pwa/src/theme/common/workspace.css) trừ 1px để không che viền dưới của Main menu
const TITLE_BAR_HEIGHT = 43;

// nativeTheme theo theme của pwa (main/ipc/settings.ts đặt themeSource)
const titleBarOverlay = () => ({
    ...TITLE_BAR_COLORS[nativeTheme.shouldUseDarkColors ? 'dark' : 'light'],
    height: TITLE_BAR_HEIGHT,
});

/** Cửa sổ chính nạp Bundle; tiêu đề tự theo <title> của trang */
export function createMainWindow(url: string): BrowserWindow {
    // Windows/Linux: ẩn title bar, Main menu của pwa thay chỗ, nút cửa sổ vẽ đè cùng màu nền. macOS giữ title bar native
    const overlay = process.platform !== 'darwin';
    const win = new BrowserWindow({
        width: 1280,
        height: 800,
        show: false,
        ...(overlay && { titleBarStyle: 'hidden', titleBarOverlay: titleBarOverlay() }),
        // Bản cài lấy icon từ exe / .desktop do electron-builder gắn; dev chạy electron.exe nên phải chỉ định (tính từ dist/main)
        icon: app.isPackaged ? undefined : path.join(import.meta.dirname, '../../build/icon.png'),
        // Khai báo tường minh, không dựa vào mặc định (tech.md Mục 5)
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            webSecurity: true,
            // Tính từ dist/main
            preload: path.join(import.meta.dirname, '../preload/index.cjs'),
        },
    });
    // Ẩn menu native trên Windows/Linux: lệnh đã có trong Main menu của pwa. macOS không đổi — menu ở thanh trên màn hình giữ Cmd+C/V/Q
    win.removeMenu();
    if (overlay) {
        const applyTheme = () => win.setTitleBarOverlay(titleBarOverlay());
        nativeTheme.on('updated', applyTheme);
        win.on('closed', () => nativeTheme.off('updated', applyTheme));
    }
    win.once('ready-to-show', () => win.show());
    win.loadURL(url).catch((error: unknown) => console.error('[window] loadURL', error));
    return win;
}
