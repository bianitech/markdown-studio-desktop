import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { _electron as electron } from '@playwright/test';
import type { ElectronApplication, Page } from '@playwright/test';

/** Launch app từ desktop/dist (cần task desktop:build + Bundle ở pwa/dist), chờ cửa sổ chính nạp xong; args thêm vào sau, ví dụ file cần mở */
export async function launchApp(args: string[] = []): Promise<{ app: ElectronApplication; page: Page }> {
    // Chạy từ tiến trình con của app Electron khác (VS Code…) sẽ kế thừa biến này → electron.exe chạy như Node
    const { ELECTRON_RUN_AS_NODE: _ignored, ...env } = process.env;
    // userData riêng mỗi lần launch: test chạy song song không chung localStorage (Settings), không đụng dữ liệu app thật
    const userDataDir = await mkdtemp(path.join(tmpdir(), 'markdown-studio-e2e-'));
    const app = await electron.launch({ args: ['.', `--user-data-dir=${userDataDir}`, ...args], env: env as Record<string, string> });
    const page = await app.firstWindow();
    await page.waitForLoadState('load');
    return { app, page };
}

/** Thay dialog.showOpenDialog trong Main process bằng stub chọn sẵn các file (hộp thoại native không tự động hoá được) */
export async function stubOpenDialog(app: ElectronApplication, filePaths: string[]): Promise<void> {
    await app.evaluate(({ dialog }, paths) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: paths });
    }, filePaths);
}

/** Thay dialog.showSaveDialog trong Main process bằng stub chọn sẵn nơi lưu */
export async function stubSaveDialog(app: ElectronApplication, filePath: string): Promise<void> {
    await app.evaluate(({ dialog }, target) => {
        dialog.showSaveDialog = async () => ({ canceled: false, filePath: target });
    }, filePath);
}

/** Tạo file test.md có nội dung content trong thư mục tạm; trả đường dẫn */
export async function tempMarkdown(content: string, name = 'test.md'): Promise<string> {
    const file = path.join(await mkdtemp(path.join(tmpdir(), 'markdown-studio-file-')), name);
    await writeFile(file, content);
    return file;
}

/**
 * Tạo file test.md có nội dung content, stub hộp thoại Open của Main process chọn file đó,
 * reload để init script của test có hiệu lực rồi mở file qua Main menu → Mở tệp…
 */
export async function openFakeFile(
    app: ElectronApplication,
    page: Page,
    content: string,
    openLabel = 'Mở tệp…',
): Promise<void> {
    await stubOpenDialog(app, [await tempMarkdown(content)]);
    await page.reload();
    await page.locator('.mainmenu').getByRole('button', { name: openLabel }).click();
}

/** Thay dialog.showMessageBoxSync trong Main process bằng stub luôn chọn nút choice, trả số lần gọi; message cuối ở globalThis.lastMessageBox */
export async function stubMessageBox(app: ElectronApplication, choice: number): Promise<() => Promise<number>> {
    await app.evaluate(({ dialog }, value) => {
        const g = globalThis as { messageBoxCalls?: number; lastMessageBox?: string };
        g.messageBoxCalls = 0;
        dialog.showMessageBoxSync = (...args: unknown[]) => {
            g.messageBoxCalls = (g.messageBoxCalls ?? 0) + 1;
            // (window, options) hoặc (options)
            g.lastMessageBox = (args.at(-1) as { message: string }).message;
            return value;
        };
    }, choice);
    return () => app.evaluate(() => (globalThis as { messageBoxCalls?: number }).messageBoxCalls ?? 0);
}

/** Thay shell.openExternal trong Main process bằng stub ghi lại URL */
export async function stubOpenExternal(app: ElectronApplication): Promise<() => Promise<string[]>> {
    await app.evaluate(({ shell }) => {
        const calls: string[] = [];
        (globalThis as { openExternalCalls?: string[] }).openExternalCalls = calls;
        shell.openExternal = async (url: string) => {
            calls.push(url);
        };
    });
    return () => app.evaluate(() => (globalThis as { openExternalCalls?: string[] }).openExternalCalls ?? []);
}
