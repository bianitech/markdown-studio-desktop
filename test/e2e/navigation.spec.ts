import { expect, test } from '@playwright/test';
import type { ElectronApplication } from '@playwright/test';
import { launchApp, stubOpenExternal } from './helpers.js';

let app: ElectronApplication;

test.afterEach(async () => {
    await app?.close();
});

test('window.open link https → không mở cửa sổ con, chuyển cho trình duyệt (GBR-010)', async () => {
    const launched = await launchApp();
    app = launched.app;
    const openExternalCalls = await stubOpenExternal(app);

    await launched.page.evaluate(() => window.open('https://example.com/a', '_blank'));
    await launched.page.evaluate(() => window.open('file:///C:/Windows/system32/calc.exe', '_blank'));

    await expect.poll(openExternalCalls).toEqual(['https://example.com/a']);
    expect(app.windows()).toHaveLength(1);
});

test('điều hướng cửa sổ ra URL ngoài → bị chặn, vẫn ở app:// (GBR-010)', async () => {
    const launched = await launchApp();
    app = launched.app;
    const openExternalCalls = await stubOpenExternal(app);

    await launched.page.evaluate(() => {
        window.location.href = 'https://example.com/b';
    });

    await expect.poll(openExternalCalls).toEqual(['https://example.com/b']);
    expect(launched.page.url()).toMatch(/^app:\/\/bundle\//);
});
