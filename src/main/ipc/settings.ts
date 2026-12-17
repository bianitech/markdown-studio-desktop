import { app, ipcMain, nativeTheme } from 'electron';
import type { DesktopSettings } from '../../shared/desktop-api.js';
import type { IpcChannel } from '../../shared/ipc.js';

const LANGUAGES: readonly string[] = ['vi', 'en'];
const THEMES: readonly string[] = ['light', 'dark', 'auto'];
const CHANNEL: IpcChannel = 'settings:sync';

let settings: DesktopSettings | undefined;

/** Settings mới nhất pwa gửi sang; trước lần gửi đầu: ngôn ngữ và sáng/tối theo hệ điều hành */
export function getDesktopSettings(): DesktopSettings {
    settings ??= { language: app.getLocale().startsWith('vi') ? 'vi' : 'en', theme: 'auto' };
    return settings;
}

/** Ghép payload (không tin cậy) vào current theo từng field: field sai kiểu / giá trị giữ giá trị cũ */
export function mergeSettings(current: DesktopSettings, payload: unknown): DesktopSettings {
    if (typeof payload !== 'object' || payload === null) return current;
    const { language, theme } = payload as Record<string, unknown>;
    return {
        language: typeof language === 'string' && LANGUAGES.includes(language) ? (language as DesktopSettings['language']) : current.language,
        theme: typeof theme === 'string' && THEMES.includes(theme) ? (theme as DesktopSettings['theme']) : current.theme,
    };
}

/** Gọi sau app.ready: nhận Settings từ trang thuộc App protocol, áp theme cho phần native */
export function registerSettingsIpc(isTrustedUrl: (url: string) => boolean): void {
    ipcMain.handle(CHANNEL, (event, payload: unknown) => {
        if (!event.senderFrame || !isTrustedUrl(event.senderFrame.url)) return;
        settings = mergeSettings(getDesktopSettings(), payload);
        nativeTheme.themeSource = settings.theme === 'auto' ? 'system' : settings.theme;
    });
}
