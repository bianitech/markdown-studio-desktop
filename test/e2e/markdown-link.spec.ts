import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import type { ElectronApplication } from '@playwright/test';
import { launchApp, stubOpenDialog, stubSaveDialog, tempMarkdown } from './helpers.js';

let app: ElectronApplication;

test.afterEach(async () => {
    await app?.close();
});

/** a.md có link tới b.md (cùng thư mục) và tới file không tồn tại */
async function linkedFiles(): Promise<{ a: string; b: string }> {
    const a = await tempMarkdown('# A\n\n[Sang B](./b.md) · [Mất](./missing.md)\n', 'a.md');
    const b = path.join(path.dirname(a), 'b.md');
    await writeFile(b, '# Trang B\n');
    return { a, b };
}

test('click link tới file Markdown → mở Tab mới; click lại → chuyển Tab; file không có → báo lỗi', async () => {
    const { a } = await linkedFiles();
    const launched = await launchApp([a]);
    app = launched.app;
    const { page } = launched;
    const tabs = page.getByRole('tab');

    await page.locator('article.doc').getByRole('link', { name: 'Sang B' }).click();
    await expect(page.getByRole('heading', { name: 'Trang B' })).toBeVisible();
    await expect(page.getByRole('tab', { name: /b\.md/ })).toHaveAttribute('aria-selected', 'true');
    expect(page.url()).toMatch(/^app:\/\/bundle\//);

    await page.getByRole('tab', { name: /a\.md/ }).click();
    await page.locator('article.doc').getByRole('link', { name: 'Sang B' }).click();
    await expect(page.getByRole('tab', { name: /b\.md/ })).toHaveAttribute('aria-selected', 'true');
    await expect(tabs).toHaveCount(2);

    await page.getByRole('tab', { name: /a\.md/ }).click();
    await page.locator('article.doc').getByRole('link', { name: 'Mất' }).click();
    await expect(page.getByRole('alert')).toContainText('Không tìm thấy tệp.');
    await expect(tabs).toHaveCount(2);
});

test('file mở bằng hộp thoại Open → link bên trong mở được', async () => {
    const { a } = await linkedFiles();
    const launched = await launchApp();
    app = launched.app;
    const { page } = launched;
    await stubOpenDialog(app, [a]);

    await page.locator('.mainmenu').getByRole('button', { name: 'Mở tệp…' }).click();
    await page.locator('article.doc').getByRole('link', { name: 'Sang B' }).click();

    await expect(page.getByRole('heading', { name: 'Trang B' })).toBeVisible();
});

test('Save As Document mới → ghi file đã chọn, Tab đổi tên theo file', async () => {
    const target = path.join(path.dirname(await tempMarkdown('')), 'saved.md');
    const launched = await launchApp();
    app = launched.app;
    const { page } = launched;
    await stubSaveDialog(app, target);

    await page.locator('.mainmenu').getByRole('button', { name: 'Tài liệu mới' }).click();
    await page.locator('.editor-host .cm-content').first().click();
    await page.keyboard.type('Xin chào');
    await page.keyboard.press('ControlOrMeta+s');

    await expect(page.getByRole('tab', { name: /saved\.md/ })).toBeVisible();
    expect(await readFile(target, 'utf8')).toBe('Xin chào');
});

test('File thật (có đường dẫn) qua openDropped → Main process đọc được; File do trang tự tạo → bị bỏ', async () => {
    const file = await tempMarkdown('# Thả\n', 'dropped.md');
    const launched = await launchApp();
    app = launched.app;
    const { page } = launched;
    // Kéo thả native không tự động hoá được: <input type="file"> cho File có đường dẫn thật như khi kéo thả
    await page.evaluate(() => {
        const input = document.createElement('input');
        input.type = 'file';
        input.id = 'drop-probe';
        document.body.append(input);
    });
    await page.setInputFiles('#drop-probe', file);

    const names = await page.evaluate(async () => {
        const input = document.querySelector<HTMLInputElement>('#drop-probe')!;
        const fake = new File(['# Giả'], 'fake.md');
        const api = (window as unknown as { desktop: { openDropped(f: File[]): Promise<{ name: string }[]> } }).desktop;
        return (await api.openDropped([...input.files!, fake])).map((f) => f.name);
    });

    expect(names).toEqual(['dropped.md']);
});
