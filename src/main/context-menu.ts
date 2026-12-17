import { clipboard, Menu } from 'electron';
import type { BrowserWindow, ContextMenuParams, MenuItemConstructorOptions, WebContents } from 'electron';
import type { DesktopSettings } from '../shared/desktop-api.js';
import { MESSAGES } from './language/index.js';

export type MenuParams = Pick<ContextMenuParams, 'isEditable' | 'editFlags' | 'selectionText' | 'linkURL' | 'mediaType' | 'x' | 'y'>;

/** Menu theo chỗ chuột phải; pwa đã huỷ contextmenu ở vùng không được phép nên mọi lần gọi đều hiện menu */
export function buildContextMenu(
    params: MenuParams,
    language: DesktopSettings['language'],
    webContents: Pick<WebContents, 'copyImageAt'>,
): MenuItemConstructorOptions[] {
    const text = MESSAGES[language].contextMenu;
    const { editFlags } = params;
    if (params.isEditable) {
        // Undo/Redo/Select All luôn bật: CodeMirror tự giữ lịch sử, editFlags của Chromium không phản ánh đúng
        return [
            { role: 'undo', label: text.undo },
            { role: 'redo', label: text.redo },
            { type: 'separator' },
            { role: 'cut', label: text.cut, enabled: editFlags.canCut },
            { role: 'copy', label: text.copy, enabled: editFlags.canCopy },
            { role: 'paste', label: text.paste, enabled: editFlags.canPaste },
            { role: 'delete', label: text.delete, enabled: editFlags.canDelete },
            { type: 'separator' },
            { role: 'selectAll', label: text.selectAll },
        ];
    }
    const items: MenuItemConstructorOptions[] = [
        { role: 'copy', label: text.copy, enabled: params.selectionText.length > 0 },
    ];
    if (params.linkURL) items.push({ label: text.copyLink, click: () => clipboard.writeText(params.linkURL) });
    if (params.mediaType === 'image') {
        items.push({ label: text.copyImage, click: () => webContents.copyImageAt(params.x, params.y) });
    }
    return items;
}

/** Electron không có menu chuột phải mặc định → dựng menu native cho vùng pwa cho phép */
export function registerContextMenu(win: BrowserWindow, getLanguage: () => DesktopSettings['language']): void {
    win.webContents.on('context-menu', (_event, params) => {
        Menu.buildFromTemplate(buildContextMenu(params, getLanguage(), win.webContents)).popup({ window: win });
    });
}
