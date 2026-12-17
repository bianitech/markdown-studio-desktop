import path from 'node:path';
import { app, BrowserWindow, nativeTheme, type TitleBarOverlay } from 'electron';

// Khớp --win (nền Main menu) và --text ở pwa/src/theme/{theme}/tokens.css — đổi token thì sửa ở đây
const TITLE_BAR_COLORS = {
    light: { color: '#f3f3f5', symbolColor: '#1d1d1f' },
    dark: { color: '#282b30', symbolColor: '#e4e2e3' },
};
// Khớp height của .mainmenu (44px, pwa/src/theme/common/workspace.css). Windows/Linux vẽ hộp nền đặc nên trừ 1px để không che viền dưới
const MAIN_MENU_HEIGHT = 44;
const WIN_LINUX_OVERLAY_HEIGHT = MAIN_MENU_HEIGHT - 1;

/** Cấu hình Window Controls Overlay theo hệ điều hành và theme (nativeTheme theo theme của pwa qua main/ipc/settings.ts) */
export function titleBarOverlay(platform: NodeJS.Platform, dark: boolean): TitleBarOverlay {
    // macOS vẽ cụm đèn giao thông trong suốt trên nền .mainmenu nên chỉ cần height để căn giữa dọc và bật env(titlebar-area-*)
    if (platform === 'darwin') return { height: MAIN_MENU_HEIGHT };
    return {
        ...TITLE_BAR_COLORS[dark ? 'dark' : 'light'],
        height: WIN_LINUX_OVERLAY_HEIGHT,
    };
}

/** Cửa sổ chính nạp Bundle; tiêu đề tự theo <title> của trang */
export function createMainWindow(url: string): BrowserWindow {
    const win = new BrowserWindow({
        width: 1280,
        height: 800,
        show: false,
        // Ẩn title bar native trên mọi hệ điều hành: Main menu 44px của pwa thay chỗ, nút cửa sổ nằm trong thanh
        titleBarStyle: 'hidden',
        titleBarOverlay: titleBarOverlay(process.platform, nativeTheme.shouldUseDarkColors),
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
    // setTitleBarOverlay chỉ có trên Windows/Linux; trên macOS nền thanh tiêu đề là CSS --win của .mainmenu nên tự đổi theo theme
    if (process.platform !== 'darwin') {
        const applyTheme = () => win.setTitleBarOverlay(titleBarOverlay(process.platform, nativeTheme.shouldUseDarkColors));
        nativeTheme.on('updated', applyTheme);
        win.on('closed', () => nativeTheme.off('updated', applyTheme));
    }
    win.once('ready-to-show', () => win.show());
    win.loadURL(url).catch((error: unknown) => console.error('[window] loadURL', error));
    return win;
}
