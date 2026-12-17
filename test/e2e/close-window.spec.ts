import { expect, test } from '@playwright/test';
import type { ElectronApplication, Page } from '@playwright/test';
import { launchApp, openFakeFile, stubMessageBox } from './helpers.js';

let app: ElectronApplication;

test.afterEach(async () => {
    await app?.close();
});

/** Mở file rồi gõ ở raw edit → Tab dirty; gõ phím cũng tạo user activation mà Chromium cần để tôn trọng beforeunload */
async function makeDirtyTab(page: Page): Promise<void> {
    await openFakeFile(app, page, '# A\n');
    await page.getByRole('group', { name: 'Chế độ' }).getByRole('button', { name: 'Sửa mã' }).click();
    await page.locator('.editor-host .cm-content').first().click();
    await page.keyboard.type('more');
    await expect(page.getByRole('tab', { name: /test\.md/ }).getByRole('img', { name: 'Chưa lưu' })).toBeVisible();
}

const closeWindow = (electronApp: ElectronApplication) =>
    electronApp.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());

test('Tab dirty, đóng cửa sổ, chọn Huỷ → hỏi xác nhận, cửa sổ vẫn mở (GBR-004)', async () => {
    const launched = await launchApp();
    app = launched.app;
    await makeDirtyTab(launched.page);
    const messageBoxCalls = await stubMessageBox(app, 1);

    await closeWindow(app);

    await expect.poll(messageBoxCalls).toBe(1);
    expect(launched.page.isClosed()).toBe(false);
    // Cho afterEach đóng được app (Tab vẫn dirty)
    await stubMessageBox(app, 0);
});

test('Settings English + Dark trong app → hộp thoại đóng cửa sổ tiếng Anh, nativeTheme tối', async () => {
    const launched = await launchApp();
    app = launched.app;
    const { page } = launched;
    // Settings do zustand persist lưu ở localStorage key 'settings'; openFakeFile reload → bootstrap áp và gửi sang Main
    await page.evaluate(() => localStorage.setItem('settings', JSON.stringify({ state: { language: 'en', theme: 'dark' }, version: 0 })));
    await openFakeFile(app, page, '# A\n', 'Open file…');
    await expect.poll(() => app.evaluate(({ nativeTheme }) => nativeTheme.themeSource)).toBe('dark');

    await page.getByRole('group', { name: 'Mode' }).getByRole('button', { name: 'Raw edit' }).click();
    await page.locator('.editor-host .cm-content').first().click();
    await page.keyboard.type('more');
    const messageBoxCalls = await stubMessageBox(app, 1);

    await closeWindow(app);

    await expect.poll(messageBoxCalls).toBe(1);
    expect(await app.evaluate(() => (globalThis as { lastMessageBox?: string }).lastMessageBox)).toBe(
        'Some documents have unsaved changes. Close and discard them?',
    );
    await stubMessageBox(app, 0);
});

test('Tab dirty, đóng cửa sổ, chọn Đóng không lưu → cửa sổ đóng (GBR-004)', async () => {
    const launched = await launchApp();
    app = launched.app;
    await makeDirtyTab(launched.page);
    // Không đếm số lần gọi: app thoát theo cửa sổ. Không có hộp thoại thì beforeunload giữ cửa sổ → test hết giờ
    await stubMessageBox(app, 0);
    const closed = launched.page.waitForEvent('close');

    await closeWindow(app);

    await closed;
});

test('Main menu là vùng kéo cửa sổ; Window Controls Overlay chừa chỗ cho nút cửa sổ; mọi nút nằm trong vùng no-drag', async () => {
    const launched = await launchApp();
    app = launched.app;
    const { page } = launched;

    const result = await page.locator('.mainmenu').evaluate((menu) => {
        const wco = (
            navigator as Navigator & {
                windowControlsOverlay?: { visible: boolean; getTitlebarAreaRect(): DOMRect };
            }
        ).windowControlsOverlay;
        const rect = wco?.getTitlebarAreaRect();
        const buttons = Array.from(menu.querySelectorAll('button'));
        const menuRegion = getComputedStyle(menu).getPropertyValue('app-region').trim();
        const uncovered = buttons
            .filter((btn) => {
                for (let el: Element | null = btn; el && el !== menu; el = el.parentElement) {
                    if (getComputedStyle(el).getPropertyValue('app-region').trim() === 'no-drag') return false;
                }
                return true;
            })
            .map((btn) => btn.getAttribute('aria-label') || btn.className);
        const overlapping = rect
            ? buttons
                  .filter((btn) => {
                      const box = btn.getBoundingClientRect();
                      return box.width > 0 && (box.left < rect.x || box.right > rect.x + rect.width);
                  })
                  .map((btn) => btn.getAttribute('aria-label') || btn.className)
            : ['missing-titlebar-rect'];
        return {
            menuRegion,
            uncovered,
            overlayVisible: wco?.visible ?? false,
            overlayRect: rect ? { x: rect.x, width: rect.width, height: rect.height } : null,
            innerWidth: window.innerWidth,
            overlapping,
        };
    });

    expect(result.menuRegion).toBe('drag');
    expect(result.uncovered).toEqual([]);
    expect(result.overlayVisible).toBe(true);
    expect(result.overlayRect).not.toBeNull();
    expect(result.overlayRect!.width).toBeGreaterThan(0);
    expect(result.overlayRect!.width).toBeLessThan(result.innerWidth);
    expect(result.overlayRect!.height).toBe(process.platform === 'darwin' ? 44 : 43);
    expect(result.overlapping).toEqual([]);

    // Mở dropdown trên Main menu → vùng kéo tạm tắt để click khoảng trống đóng được menu, đóng xong bật lại
    await page.locator('.mainmenu').getByRole('button', { name: 'Menu', exact: true }).click();
    await expect(page.getByRole('menu', { name: 'Menu' })).toBeVisible();
    const openMenuRegion = await page.locator('.mainmenu').evaluate((el) => getComputedStyle(el).getPropertyValue('app-region').trim());
    expect(openMenuRegion).toBe('no-drag');

    await page.locator('.mainmenu__title').click();
    await expect(page.getByRole('menu', { name: 'Menu' })).toBeHidden();
    const closedMenuRegion = await page.locator('.mainmenu').evaluate((el) => getComputedStyle(el).getPropertyValue('app-region').trim());
    expect(closedMenuRegion).toBe('drag');

    // Mở hộp thoại Giới thiệu qua chip phiên bản → dialog phải có app-region: no-drag
    await page.locator('.mainmenu__version').click();
    const dialogRegion = await page.locator('dialog.dialog').evaluate((el) => getComputedStyle(el).getPropertyValue('app-region').trim());
    expect(dialogRegion).toBe('no-drag');
});
