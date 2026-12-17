import { describe, expect, it, vi } from 'vitest';
import type { MenuParams } from '../../../src/main/context-menu.js';
import { buildContextMenu } from '../../../src/main/context-menu.js';

const writeText = vi.fn();
vi.mock('electron', () => ({ clipboard: { writeText: (text: string) => writeText(text) }, Menu: {} }));

const FLAGS = {
    canUndo: false, canRedo: false, canCut: false, canCopy: false, canPaste: true,
    canDelete: false, canSelectAll: true, canEditRichly: false,
};

function params(overrides: Partial<MenuParams> = {}): MenuParams {
    return { isEditable: false, editFlags: FLAGS, selectionText: '', linkURL: '', mediaType: 'none', x: 10, y: 20, ...overrides };
}

const webContents = { copyImageAt: vi.fn() };

describe('buildContextMenu', () => {
    it('vùng soạn được → Undo, Redo | Cut, Copy, Paste, Delete | Select All, enabled theo editFlags', () => {
        const items = buildContextMenu(params({ isEditable: true }), 'vi', webContents);
        expect(items.map((i) => i.role ?? i.type)).toEqual([
            'undo', 'redo', 'separator', 'cut', 'copy', 'paste', 'delete', 'separator', 'selectAll',
        ]);
        const enabled = Object.fromEntries(items.filter((i) => i.role).map((i) => [i.role, i.enabled ?? true]));
        expect(enabled).toEqual({ undo: true, redo: true, cut: false, copy: false, paste: true, delete: false, selectAll: true });
    });

    it('view panel không chọn gì → chỉ Copy bị tắt', () => {
        const items = buildContextMenu(params(), 'vi', webContents);
        expect(items).toHaveLength(1);
        expect(items[0]).toMatchObject({ role: 'copy', enabled: false });
    });

    it('view panel có vùng chọn → Copy bật', () => {
        expect(buildContextMenu(params({ selectionText: 'abc' }), 'vi', webContents)[0]?.enabled).toBe(true);
    });

    it('chuột phải lên link → thêm Copy link, bấm thì ghi URL vào clipboard', () => {
        const items = buildContextMenu(params({ linkURL: 'https://example.com/' }), 'en', webContents);
        expect(items[1]?.label).toBe('Copy Link');
        items[1]?.click?.({} as never, undefined, {} as never);
        expect(writeText).toHaveBeenCalledWith('https://example.com/');
    });

    it('chuột phải lên ảnh → thêm Copy image tại đúng toạ độ', () => {
        const items = buildContextMenu(params({ mediaType: 'image' }), 'en', webContents);
        expect(items[1]?.label).toBe('Copy Image');
        items[1]?.click?.({} as never, undefined, {} as never);
        expect(webContents.copyImageAt).toHaveBeenCalledWith(10, 20);
    });

    it('nhãn theo ngôn ngữ', () => {
        expect(buildContextMenu(params(), 'vi', webContents)[0]?.label).toBe('Sao chép');
        expect(buildContextMenu(params(), 'en', webContents)[0]?.label).toBe('Copy');
    });
});
