import { expect, test } from '@playwright/test';
import type { ElectronApplication } from '@playwright/test';
import { launchApp, openFakeFile } from './helpers.js';

let app: ElectronApplication;

test.afterEach(async () => {
    await app?.close();
});

/** Thay Menu.prototype.popup trong Main process bằng stub đếm số lần gọi (menu native không tự động hoá được) */
async function stubPopup(electronApp: ElectronApplication): Promise<() => Promise<number>> {
    await electronApp.evaluate(({ Menu }) => {
        const g = globalThis as { popupCalls?: number };
        g.popupCalls = 0;
        Menu.prototype.popup = function popup() {
            g.popupCalls = (g.popupCalls ?? 0) + 1;
        };
    });
    return () => electronApp.evaluate(() => (globalThis as { popupCalls?: number }).popupCalls ?? 0);
}

test('chuột phải ở view panel, editor, ô nhập → có menu; ở Main menu → không có menu', async () => {
    const launched = await launchApp();
    app = launched.app;
    const { page } = launched;
    await openFakeFile(app, page, '# Tiêu đề\n\nĐoạn văn.\n');
    const popupCalls = await stubPopup(app);

    // Vùng không được phép: pwa huỷ contextmenu → Main process không nhận sự kiện
    await page.locator('.mainmenu').getByRole('button', { name: 'Mở tệp…' }).click({ button: 'right' });
    await page.locator('.doc').getByText('Đoạn văn.').click({ button: 'right' });
    await expect.poll(popupCalls).toBe(1);

    await page.getByRole('group', { name: 'Chế độ' }).getByRole('button', { name: 'Sửa mã' }).click();
    await page.locator('.editor-host .cm-content').first().click({ button: 'right' });
    await expect.poll(popupCalls).toBe(2);

    await page.locator('.editor-host .cm-content').first().click();
    await page.keyboard.press('Control+f');
    await page.getByRole('searchbox', { name: 'Tìm' }).click({ button: 'right' });
    await expect.poll(popupCalls).toBe(3);
});
