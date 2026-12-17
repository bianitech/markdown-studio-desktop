import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import type { ElectronApplication } from '@playwright/test';
import { launchApp, stubMessageBox } from './helpers.js';

let app: ElectronApplication;

test.afterEach(async () => {
    await app?.close();
});

test('mở app kèm file .md (argv) → file mở thành Tab, lưu ghi đè file gốc', async () => {
    const file = path.join(await mkdtemp(path.join(tmpdir(), 'markdown-studio-open-')), 'note.md');
    await writeFile(file, '# A\n');
    const launched = await launchApp([file]);
    app = launched.app;
    const { page } = launched;

    await expect(page.getByRole('tab', { name: /note\.md/ })).toBeVisible();
    await page.getByRole('group', { name: 'Chế độ' }).getByRole('button', { name: 'Sửa mã' }).click();
    await page.locator('.editor-host .cm-content').first().click();
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.type('more');
    await page.keyboard.press('ControlOrMeta+s');

    await expect.poll(() => readFile(file, 'utf8')).toBe('# A\nmore');
});

test('file đã mở bị sửa bên ngoài → quay lại app hỏi tải lại; bị xoá → thành tài liệu chưa lưu', async () => {
    const file = path.join(await mkdtemp(path.join(tmpdir(), 'markdown-studio-reload-')), 'note.md');
    await writeFile(file, '# A\n');
    const launched = await launchApp([file]);
    app = launched.app;
    const { page } = launched;
    await expect(page.getByRole('tab', { name: /note\.md/ })).toBeVisible();
    const refocus = () => page.evaluate(() => window.dispatchEvent(new Event('focus')));

    await writeFile(file, '# Changed outside\n');
    await refocus();
    await page.getByRole('dialog').getByRole('button', { name: 'Tải lại' }).click();
    await expect(page.getByRole('heading', { name: 'Changed outside' })).toBeVisible();

    await rm(file);
    await refocus();
    await expect(page.getByRole('status')).toContainText('không còn trên đĩa');
    // Tab thành tài liệu chưa lưu (dirty): đóng app sẽ hỏi → chọn rời đi
    await stubMessageBox(app, 0);
});
