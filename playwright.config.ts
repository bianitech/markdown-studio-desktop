import { defineConfig } from '@playwright/test';

// E2E chạy trên desktop/dist + Bundle thật ở pwa/dist (tech.md Mục 7); mỗi test tự launch app
export default defineConfig({
    testDir: 'test/e2e',
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI ? 'github' : 'list',
    use: { trace: 'retain-on-failure' },
});
