import { dialog } from 'electron';
import type { BrowserWindow } from 'electron';
import type { DesktopSettings } from '../shared/desktop-api.js';
import { MESSAGES } from './language/index.js';

/**
 * Trong Electron, beforeunload của trang (pwa chặn khi có Tab dirty) chỉ huỷ đóng mà không hỏi
 * → Main process hiện hộp thoại xác nhận (GBR-004)
 */
export function registerCloseGuard(win: BrowserWindow, getLanguage: () => DesktopSettings['language']): void {
    win.webContents.on('will-prevent-unload', (event) => {
        const text = MESSAGES[getLanguage()].closeGuard;
        const choice = dialog.showMessageBoxSync(win, {
            type: 'question',
            message: text.message,
            buttons: [text.leave, text.stay],
            defaultId: 1,
            cancelId: 1,
        });
        // preventDefault ở đây = bỏ qua beforeunload, cho đóng
        if (choice === 0) event.preventDefault();
    });
}
