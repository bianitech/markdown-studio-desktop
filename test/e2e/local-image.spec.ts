import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import type { ElectronApplication, Locator } from '@playwright/test';
import { launchApp, tempMarkdown } from './helpers.js';

let app: ElectronApplication;

test.afterEach(async () => {
    await app?.close();
});

const PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
);
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8"/></svg>';

const widths = (images: Locator) =>
    images.evaluateAll((list) => list.map((img) => (img as HTMLImageElement).naturalWidth > 0));

test('ảnh tương đối cạnh file .md → hiện ở view mode, live edit và nằm trong file HTML xuất ra', async () => {
    const file = await tempMarkdown(
        '![a](<img/[1] a.png>)\n\n| h |\n| --- |\n| ![b](<img/[1] a.png>) |\n\n<img src="img/c.svg" alt="c">\n\nhết\n',
    );
    const dir = path.join(path.dirname(file), 'img');
    await mkdir(dir);
    await writeFile(path.join(dir, '[1] a.png'), PNG);
    await writeFile(path.join(dir, 'c.svg'), SVG);
    const launched = await launchApp([file]);
    app = launched.app;
    const { page } = launched;

    await expect.poll(() => widths(page.locator('article.doc img'))).toEqual([true, true, true]);

    const target = path.join(path.dirname(file), 'out.html');
    await app.evaluate(({ session }, savePath) => {
        session.defaultSession.once('will-download', (_event, item) => item.setSavePath(savePath));
    }, target);
    await page.locator('.mainmenu').getByRole('button', { name: 'Xuất' }).click();
    await page.getByRole('menuitem', { name: /HTML/ }).click();
    await expect.poll(() => readFile(target, 'utf8').catch(() => '')).toContain('</html>');
    const html = await readFile(target, 'utf8');
    expect(html.match(/<img[^>]+src="data:image\//g)).toHaveLength(3);
    expect(html).not.toContain('/@file/');

    await page.getByRole('group', { name: 'Chế độ' }).getByRole('button', { name: 'Soạn trực quan' }).click();
    await expect.poll(() => widths(page.locator('.cm-editor .cm-content img:not(.cm-widgetBuffer)'))).toEqual([true, true, true]);
});
