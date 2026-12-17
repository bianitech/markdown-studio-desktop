import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import type { ElectronApplication } from '@playwright/test';
import { launchApp, openFakeFile } from './helpers.js';

let app: ElectronApplication;

test.afterEach(async () => {
    await app?.close();
});

const FIXTURE = readFileSync(fileURLToPath(new URL('./fixtures/csp.md', import.meta.url)), 'utf-8');
const SVG_VISUALS = ['mermaid', 'graphviz', 'vegalite', 'wavedrom', 'markmap', 'geojson', 'topojson', 'abc', 'excalidraw'];

test('mở tài liệu có mọi Visual type, Math, ảnh → Bundle chạy qua app:// không vi phạm CSP', async () => {
    const launched = await launchApp();
    app = launched.app;
    const { page } = launched;
    expect(page.url()).toMatch(/^app:\/\/bundle\//);
    await page.addInitScript(() => {
        const list: string[] = [];
        (window as unknown as { cspViolations: string[] }).cspViolations = list;
        document.addEventListener('securitypolicyviolation', (e) => list.push(`${e.violatedDirective} ${e.blockedURI}`));
    });

    // Renderer Visual, KaTeX, Worker nạp lazy: phải render tài liệu thật mới chạy dưới CSP
    await openFakeFile(app, page, FIXTURE);
    const doc = page.locator('article.doc');
    for (const type of SVG_VISUALS) {
        const block = doc.locator(`.visual-block[data-visual-type="${type}"]`).first();
        await block.scrollIntoViewIfNeeded();
        await expect(block.locator('svg').first(), type).toBeVisible({ timeout: 20_000 });
    }
    await expect(doc.locator('.visual-block[data-visual-type="stl"] canvas')).toBeVisible({ timeout: 20_000 });
    await expect(doc.locator('.katex')).toHaveCount(3);

    expect(await page.evaluate(() => (window as unknown as { cspViolations: string[] }).cspViolations)).toEqual([]);
});

test('đường dẫn ngoài Bundle → 404', async () => {
    ({ app } = await launchApp());
    const page = await app.firstWindow();
    const statuses = await page.evaluate(async () => {
        const urls = ['/%2e%2e/package.json', '/khong-ton-tai.js'];
        return Promise.all(urls.map(async (url) => (await fetch(url)).status));
    });
    expect(statuses).toEqual([404, 404]);
});
