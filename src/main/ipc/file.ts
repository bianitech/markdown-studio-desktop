import { randomUUID } from 'node:crypto';
import { statSync } from 'node:fs';
import { readFile, realpath, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
    BrowserWindow,
    dialog,
    ipcMain,
    type IpcMainInvokeEvent,
    type OpenDialogOptions,
    type SaveDialogOptions,
    type WebContents,
} from 'electron';
import type { OpenedFile, SavedFile } from '../../shared/desktop-api.js';
import type { IpcChannel } from '../../shared/ipc.js';

// Khớp fileAssociations ở electron-builder.yml; cũng là đuôi của link tương đối được mở (design Decision 6)
const EXTENSIONS: readonly string[] = ['.md', '.markdown', '.mdown'];
// Hộp thoại Open và kéo thả nhận thêm .txt, khớp MARKDOWN_TYPES của pwa
const OPEN_EXTENSIONS: readonly string[] = [...EXTENSIONS, '.txt'];
// Ảnh cạnh file đã mở mà App protocol được phục vụ
const IMAGE_EXTENSIONS: readonly string[] = [
    '.png',
    '.apng',
    '.jpg',
    '.jpeg',
    '.gif',
    '.webp',
    '.avif',
    '.bmp',
    '.ico',
    '.svg',
];
const OPEN_FILTERS = [{ name: 'Markdown', extensions: OPEN_EXTENSIONS.map((ext) => ext.slice(1)) }];

// token → đường dẫn file Main process đã mở: renderer chỉ ghi được vào các file này (GBR-009)
const paths = new Map<string, string>();
let pending: OpenedFile[] = [];
let receiver: WebContents | undefined;

const hasExtension = (file: string, extensions: readonly string[]) =>
    extensions.includes(path.extname(file).toLowerCase());
const isMarkdownPath = (file: string) => hasExtension(file, EXTENSIONS);

function isFile(file: string): boolean {
    try {
        return statSync(file).isFile();
    } catch {
        return false;
    }
}

// Lỗi của fs chứa đường dẫn tuyệt đối: chỉ giữ mã lỗi (GBR-003)
const errorCode = (error: unknown) => (error as NodeJS.ErrnoException).code ?? 'UNKNOWN';

async function read(file: string): Promise<{ data: Uint8Array; modified: number }> {
    // stat trước: file bị ghi xen giữa thì mốc cũ hơn nội dung → tệ nhất hỏi tải lại thừa, không bỏ sót thay đổi
    const { mtimeMs } = await stat(file);
    return { data: await readFile(file), modified: mtimeMs };
}

/**
 * Token của file: cùng file → cùng token để renderer nhận ra file đã có Tab. Đường dẫn tới từ argv, hộp thoại,
 * kéo thả, link (gõ tay, có thể khác hoa/thường) → so theo realpath: đúng hoa/thường của file thật, gộp symlink
 */
async function tokenOf(file: string): Promise<{ token: string; real: string }> {
    const real = await realpath(file);
    const token = [...paths].find(([, p]) => p === real)?.[0] ?? randomUUID();
    paths.set(token, real);
    return { token, real };
}

/** Đọc file và cấp token: renderer chỉ ghi/đọc lại được file đã qua đây (GBR-009) */
async function grant(file: string): Promise<OpenedFile> {
    const { token, real } = await tokenOf(file);
    const { data, modified } = await read(real);
    return { token, name: path.basename(real), data, modified };
}

// Lỗi đọc trả cho renderer chỉ mang mã lỗi, không có đường dẫn (GBR-003)
async function grantAll(files: readonly string[]): Promise<OpenedFile[]> {
    try {
        return await Promise.all(files.map(grant));
    } catch (error) {
        throw new Error(errorCode(error));
    }
}

/**
 * Đường dẫn file của href tương đối, tính theo thư mục của base; href khác → null.
 * Renderer không tin cậy: chặn href tuyệt đối, có scheme (file:, http:…) và đuôi ngoài danh sách (design Mục 4)
 */
function resolveRelative(base: string, href: unknown, extensions: readonly string[]): string | null {
    if (typeof href !== 'string' || /^([a-z][a-z0-9+.-]*:|[/\\])/i.test(href)) return null;
    let file: string;
    try {
        file = decodeURIComponent(href.split(/[#?]/)[0] ?? '');
    } catch {
        return null;
    }
    // Sau giải mã vẫn có thể thành tuyệt đối (%2F…, %43:%5C…)
    if (!hasExtension(file, extensions) || path.isAbsolute(file) || /^[a-z]:/i.test(file)) return null;
    return path.resolve(path.dirname(base), file);
}

/** Đường dẫn file của link tương đối tới file Markdown; link khác → null */
export function resolveLink(base: string, href: unknown): string | null {
    return resolveRelative(base, href, EXTENSIONS);
}

/** Đường dẫn ảnh tương đối của file đã cấp token; token lạ hoặc không phải ảnh → null (GBR-009) */
export function resolveImage(token: string, href: string): string | null {
    const base = paths.get(token);
    return base ? resolveRelative(base, href, IMAGE_EXTENSIONS) : null;
}

/** File Markdown trong argv (Windows/Linux truyền đường dẫn khi mở file bằng app); bỏ đường dẫn exe và tham số của Electron/Chromium */
export function filesFromArgv(argv: readonly string[], cwd: string): string[] {
    return argv
        .slice(1)
        .filter((arg) => !arg.startsWith('-') && isMarkdownPath(arg))
        .map((arg) => path.resolve(cwd, arg))
        .filter(isFile);
}

/** Đọc file rồi gửi sang renderer; renderer chưa đăng ký nhận thì xếp hàng đợi */
export async function openFiles(files: readonly string[]): Promise<void> {
    const opened: OpenedFile[] = [];
    for (const file of files.filter(isMarkdownPath)) {
        try {
            opened.push(await grant(file));
        } catch (error) {
            console.error('[file] read', errorCode(error));
        }
    }
    if (!opened.length) return;
    if (receiver && !receiver.isDestroyed()) receiver.send('file:opened' satisfies IpcChannel, opened);
    else pending.push(...opened);
}

/** Gọi sau app.ready: renderer của App protocol nhận file đã mở và ghi đè file theo token */
export function registerFileIpc(isTrustedUrl: (url: string) => boolean): void {
    ipcMain.handle('file:pending' satisfies IpcChannel, (event) => {
        if (!event.senderFrame || !isTrustedUrl(event.senderFrame.url)) return [];
        receiver = event.sender;
        const files = pending;
        pending = [];
        return files;
    });

    const checkSender = (event: IpcMainInvokeEvent): void => {
        if (!event.senderFrame || !isTrustedUrl(event.senderFrame.url)) throw new Error('untrusted sender');
    };

    // Đường dẫn của token đã cấp, gửi từ App protocol; sai → throw (GBR-009)
    const fileOf = (event: IpcMainInvokeEvent, token: unknown): string => {
        checkSender(event);
        const file = typeof token === 'string' ? paths.get(token) : undefined;
        if (!file) throw new Error('invalid payload');
        return file;
    };

    ipcMain.handle('file:write' satisfies IpcChannel, async (event, token: unknown, text: unknown) => {
        const file = fileOf(event, token);
        if (typeof text !== 'string') throw new Error('invalid payload');
        try {
            await writeFile(file, text, 'utf8');
        } catch (error) {
            throw new Error(errorCode(error));
        }
    });

    ipcMain.handle('file:modified' satisfies IpcChannel, async (event, token: unknown) => {
        const file = fileOf(event, token);
        try {
            return (await stat(file)).mtimeMs;
        } catch (error) {
            // File bị xoá / đổi tên: pwa chuyển Tab thành Document chưa lưu
            if (errorCode(error) === 'ENOENT') return null;
            throw new Error(errorCode(error));
        }
    });

    ipcMain.handle('file:read' satisfies IpcChannel, async (event, token: unknown) => {
        const file = fileOf(event, token);
        try {
            return await read(file);
        } catch (error) {
            throw new Error(errorCode(error));
        }
    });

    // Hộp thoại gắn với cửa sổ gửi yêu cầu để nằm trên cửa sổ đó (modal)
    const windowOf = (event: IpcMainInvokeEvent) => BrowserWindow.fromWebContents(event.sender);

    // Requirement 2: đường dẫn do chính hộp thoại của Main process cấp
    ipcMain.handle('file:open-dialog' satisfies IpcChannel, async (event): Promise<OpenedFile[]> => {
        checkSender(event);
        const options: OpenDialogOptions = { properties: ['openFile', 'multiSelections'], filters: OPEN_FILTERS };
        const win = windowOf(event);
        const { canceled, filePaths } = await (win
            ? dialog.showOpenDialog(win, options)
            : dialog.showOpenDialog(options));
        return canceled ? [] : grantAll(filePaths);
    });

    // Requirement 3: Save As ghi Content rồi cấp token cho file vừa lưu
    ipcMain.handle(
        'file:save-dialog' satisfies IpcChannel,
        async (event, suggestedName: unknown, text: unknown): Promise<SavedFile | null> => {
            checkSender(event);
            if (typeof suggestedName !== 'string' || typeof text !== 'string') throw new Error('invalid payload');
            const options: SaveDialogOptions = {
                defaultPath: path.basename(suggestedName),
                filters: [{ name: 'Markdown', extensions: ['md'] }],
                // Linux cần cờ này mới hỏi ghi đè; Windows/macOS luôn hỏi (Requirement 3.6)
                properties: ['showOverwriteConfirmation'],
            };
            const win = windowOf(event);
            const { canceled, filePath } = await (win
                ? dialog.showSaveDialog(win, options)
                : dialog.showSaveDialog(options));
            if (canceled || !filePath) return null;
            try {
                await writeFile(filePath, text, 'utf8');
                const { token, real } = await tokenOf(filePath);
                return { token, name: path.basename(real) };
            } catch (error) {
                throw new Error(errorCode(error));
            }
        },
    );

    // Requirement 4: đường dẫn của file kéo thả thật, Preload lấy bằng webUtils (design Decision 2). Vẫn là dữ liệu
    // từ renderer nên chỉ nhận đường dẫn tuyệt đối tới file có đuôi cho phép
    ipcMain.handle('file:open-dropped' satisfies IpcChannel, async (event, files: unknown): Promise<OpenedFile[]> => {
        checkSender(event);
        if (!Array.isArray(files) || !files.every((f) => typeof f === 'string')) throw new Error('invalid payload');
        const allowed = (files as string[]).filter(
            (f) => path.isAbsolute(f) && hasExtension(f, OPEN_EXTENSIONS) && isFile(f),
        );
        return grantAll(allowed);
    });

    // Requirement 1: Main process tự tính file đích từ token, renderer không biết đường dẫn (design Decision 3)
    ipcMain.handle(
        'file:open-link' satisfies IpcChannel,
        async (event, token: unknown, href: unknown): Promise<OpenedFile | null> => {
            const target = resolveLink(fileOf(event, token), href);
            if (!target) throw new Error('invalid payload');
            if (!isFile(target)) return null;
            return (await grantAll([target]))[0] ?? null;
        },
    );
}
