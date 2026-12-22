import { mkdtempSync, readFileSync, realpathSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OpenedFile } from '../../../../src/shared/desktop-api.js';

type Handler = (event: unknown, ...args: unknown[]) => unknown;
const handlers = new Map<string, Handler>();

const dialog = vi.hoisted(() => ({ showOpenDialog: vi.fn(), showSaveDialog: vi.fn() }));

vi.mock('electron', () => ({
    ipcMain: { handle: (channel: string, handler: Handler) => handlers.set(channel, handler) },
    BrowserWindow: { fromWebContents: () => null },
    dialog,
}));

const TRUSTED = 'app://bundle/';
const send = vi.fn();
const eventFrom = (url: string) => ({ senderFrame: { url }, sender: { send, isDestroyed: () => false } });

const dir = mkdtempSync(path.join(tmpdir(), 'file-ipc-'));
const mdFile = path.join(dir, 'a.md');
writeFileSync(mdFile, '# A');

// Module giữ hàng đợi và token ở cấp module: nạp lại cho mỗi test
async function load() {
    vi.resetModules();
    handlers.clear();
    const mod = await import('../../../../src/main/ipc/file.js');
    mod.registerFileIpc((url) => url === TRUSTED);
    return mod;
}

const pendingFrom = (url: string) => handlers.get('file:pending')!(eventFrom(url)) as OpenedFile[];
const write = (url: string, token: unknown, text: unknown) => handlers.get('file:write')!(eventFrom(url), token, text);
const modified = (url: string, token: unknown) => handlers.get('file:modified')!(eventFrom(url), token);
const reread = (url: string, token: unknown) =>
    handlers.get('file:read')!(eventFrom(url), token) as Promise<{ data: Uint8Array; modified: number }>;

beforeEach(() => send.mockClear());

describe('filesFromArgv', () => {
    it('chỉ giữ file Markdown tồn tại, bỏ exe, cờ và file khác đuôi', async () => {
        const { filesFromArgv } = await load();
        writeFileSync(path.join(dir, 'b.txt'), '');
        const argv = ['/app/exe', '.', '--flag', 'a.md', 'missing.md', 'b.txt'];
        expect(filesFromArgv(argv, dir)).toEqual([mdFile]);
    });
});

describe('openFiles', () => {
    it('renderer chưa đăng ký → xếp hàng, file:pending trả hàng đợi một lần', async () => {
        const { openFiles } = await load();
        await openFiles([mdFile]);
        const files = pendingFrom(TRUSTED);
        expect(files).toHaveLength(1);
        expect(files[0]?.name).toBe('a.md');
        expect(new TextDecoder().decode(files[0]?.data)).toBe('# A');
        expect(pendingFrom(TRUSTED)).toEqual([]);
    });

    it('renderer đã đăng ký → gửi thẳng qua file:opened', async () => {
        const { openFiles } = await load();
        pendingFrom(TRUSTED);
        await openFiles([mdFile]);
        expect(send).toHaveBeenCalledWith('file:opened', [expect.objectContaining({ name: 'a.md' })]);
    });

    it('mở lại cùng đường dẫn → cùng token; file khác → token khác', async () => {
        const { openFiles } = await load();
        const other = path.join(dir, 'c.md');
        writeFileSync(other, '# C');
        await openFiles([mdFile]);
        await openFiles([mdFile, other]);
        const [first, again, c] = pendingFrom(TRUSTED);
        expect(again?.token).toBe(first?.token);
        expect(c?.token).not.toBe(first?.token);
    });

    // File system không phân biệt hoa/thường (mặc định của Windows, macOS): README.md và readme.md là một file
    it.runIf(process.platform !== 'linux')('cùng file, đường dẫn khác hoa/thường → cùng token, tên thật', async () => {
        const { openFiles } = await load();
        await openFiles([mdFile, path.join(dir, 'A.md')]);
        const [first, upper] = pendingFrom(TRUSTED);
        expect(upper?.token).toBe(first?.token);
        expect(upper?.name).toBe('a.md');
    });

    it('nguồn lạ gọi file:pending → không nhận được file', async () => {
        const { openFiles } = await load();
        await openFiles([mdFile]);
        expect(pendingFrom('https://evil.example/')).toEqual([]);
    });
});

describe('file:write', () => {
    it('token hợp lệ → ghi đè file gốc', async () => {
        const { openFiles } = await load();
        await openFiles([mdFile]);
        const [file] = pendingFrom(TRUSTED);
        await write(TRUSTED, file?.token, '# B');
        expect(readFileSync(mdFile, 'utf8')).toBe('# B');
    });

    it.each([
        ['token lạ', TRUSTED, 'unknown', '# C'],
        ['text sai kiểu', TRUSTED, undefined, 1],
        ['nguồn lạ', 'https://evil.example/', undefined, '# C'],
    ])('%s → reject, không ghi (GBR-009)', async (_, url, token, text) => {
        const { openFiles } = await load();
        await openFiles([mdFile]);
        const [file] = pendingFrom(TRUSTED);
        writeFileSync(mdFile, '# A');
        await expect(write(url, token ?? file?.token, text)).rejects.toThrow();
        expect(readFileSync(mdFile, 'utf8')).toBe('# A');
    });
});

describe('file:modified, file:read', () => {
    it('token hợp lệ → mtime và nội dung hiện tại của file', async () => {
        const { openFiles } = await load();
        writeFileSync(mdFile, '# A');
        await openFiles([mdFile]);
        const [file] = pendingFrom(TRUSTED);
        expect(file?.modified).toBe(statSync(mdFile).mtimeMs);
        writeFileSync(mdFile, '# D');
        await expect(modified(TRUSTED, file?.token)).resolves.toBe(statSync(mdFile).mtimeMs);
        const result = await reread(TRUSTED, file?.token);
        expect(new TextDecoder().decode(result.data)).toBe('# D');
        expect(result.modified).toBe(statSync(mdFile).mtimeMs);
    });

    it('file bị đổi tên → file:modified trả null', async () => {
        const { openFiles } = await load();
        const moved = path.join(dir, 'moved.md');
        writeFileSync(moved, '# M');
        await openFiles([moved]);
        const [file] = pendingFrom(TRUSTED);
        renameSync(moved, path.join(dir, 'renamed.md'));
        await expect(modified(TRUSTED, file?.token)).resolves.toBeNull();
    });

    it.each([
        ['token lạ', TRUSTED, 'unknown'],
        ['nguồn lạ', 'https://evil.example/', undefined],
    ])('%s → reject (GBR-009)', async (_, url, token) => {
        const { openFiles } = await load();
        await openFiles([mdFile]);
        const [file] = pendingFrom(TRUSTED);
        await expect(modified(url, token ?? file?.token)).rejects.toThrow();
        await expect(reread(url, token ?? file?.token)).rejects.toThrow();
    });
});

describe('resolveLink', () => {
    const base = path.join(dir, 'a.md');

    it.each([
        ['./b.md', 'b.md'],
        ['docs/c.MD', 'docs/c.MD'],
        ['../e.markdown#cai-dat', '../e.markdown'],
        ['f.mdown?x=1', 'f.mdown'],
        ['my%20notes.md', 'my notes.md'],
    ])('%s → file theo thư mục của Document', async (href, file) => {
        const { resolveLink } = await load();
        expect(resolveLink(base, href)).toBe(path.resolve(dir, file));
    });

    it.each([
        '/x.md',
        '\\x.md',
        'C:\\x.md',
        'file:///x.md',
        'https://a.example/b.md',
        '%2Fx.md',
        'C%3A%5Cx.md',
        'a.png',
        'docs/',
        '%E0%A4%A.md',
        123,
    ])('%s → null', async (href) => {
        const { resolveLink } = await load();
        expect(resolveLink(base, href)).toBeNull();
    });
});

describe('resolveImage', () => {
    async function opened() {
        const { openFiles, resolveImage } = await load();
        await openFiles([mdFile]);
        const token = pendingFrom(TRUSTED)[0]!.token;
        // Module so theo realpath (macOS: /var → /private/var)
        return { token, resolveImage, base: realpathSync(dir) };
    }

    it.each([
        ['img/a.png', 'img/a.png'],
        ['../a.SVG', '../a.SVG'],
        ['wireframes/%5BWF-01%5D%20x.png', 'wireframes/[WF-01] x.png'],
        ['wireframes/[WF-01] x.png', 'wireframes/[WF-01] x.png'],
    ])('%s → ảnh theo thư mục của file đã mở', async (href, file) => {
        const { token, resolveImage, base } = await opened();
        expect(resolveImage(token, href)).toBe(path.resolve(base, file));
    });

    it.each(['/x.png', '%2Fx.png', 'C%3A%5Cx.png', 'file:///x.png', 'a.txt', 'a.md', '%E0%A4%A.png'])(
        '%s → null',
        async (href) => {
            const { token, resolveImage } = await opened();
            expect(resolveImage(token, href)).toBeNull();
        },
    );

    it('token chưa cấp → null', async () => {
        const { resolveImage } = await opened();
        expect(resolveImage('unknown', 'a.png')).toBeNull();
    });
});

describe('file:open-link', () => {
    const openLink = (url: string, token: unknown, href: unknown) =>
        handlers.get('file:open-link')!(eventFrom(url), token, href) as Promise<OpenedFile | null>;

    it('link tới file có sẵn → cấp token, đọc nội dung; mở lại → cùng token', async () => {
        const { openFiles } = await load();
        writeFileSync(path.join(dir, 'linked.md'), '# L');
        await openFiles([mdFile]);
        const [file] = pendingFrom(TRUSTED);
        const linked = await openLink(TRUSTED, file?.token, './linked.md');
        expect(linked?.name).toBe('linked.md');
        expect(new TextDecoder().decode(linked?.data)).toBe('# L');
        expect((await openLink(TRUSTED, file?.token, 'linked.md'))?.token).toBe(linked?.token);
    });

    it('file đích không tồn tại → null', async () => {
        const { openFiles } = await load();
        await openFiles([mdFile]);
        const [file] = pendingFrom(TRUSTED);
        await expect(openLink(TRUSTED, file?.token, './missing.md')).resolves.toBeNull();
    });

    it.each([
        ['token lạ', TRUSTED, 'unknown', './a.md'],
        ['nguồn lạ', 'https://evil.example/', undefined, './a.md'],
        ['link tuyệt đối', TRUSTED, undefined, mdFile],
        ['đuôi khác Markdown', TRUSTED, undefined, './a.txt'],
    ])('%s → reject (GBR-009)', async (_, url, token, href) => {
        const { openFiles } = await load();
        await openFiles([mdFile]);
        const [file] = pendingFrom(TRUSTED);
        await expect(openLink(url, token ?? file?.token, href)).rejects.toThrow();
    });
});

describe('file:open-dialog, file:save-dialog', () => {
    const openDialog = (url: string) => handlers.get('file:open-dialog')!(eventFrom(url)) as Promise<OpenedFile[]>;
    const saveDialog = (url: string, name: unknown, text: unknown) =>
        handlers.get('file:save-dialog')!(eventFrom(url), name, text) as Promise<{ token: string; name: string } | null>;

    it('chọn file → cấp token, ghi đè được qua file:write', async () => {
        await load();
        dialog.showOpenDialog.mockResolvedValueOnce({ canceled: false, filePaths: [mdFile] });
        const [file] = await openDialog(TRUSTED);
        expect(file?.name).toBe('a.md');
        await write(TRUSTED, file?.token, '# O');
        expect(readFileSync(mdFile, 'utf8')).toBe('# O');
    });

    it('huỷ hộp thoại Open → []', async () => {
        await load();
        dialog.showOpenDialog.mockResolvedValueOnce({ canceled: true, filePaths: [] });
        await expect(openDialog(TRUSTED)).resolves.toEqual([]);
    });

    it('Save As → ghi text vào file đã chọn, cấp token ghi đè được', async () => {
        await load();
        const target = path.join(dir, 'saved.md');
        dialog.showSaveDialog.mockResolvedValueOnce({ canceled: false, filePath: target });
        const saved = await saveDialog(TRUSTED, 'Untitled.md', '# S');
        expect(saved?.name).toBe('saved.md');
        expect(readFileSync(target, 'utf8')).toBe('# S');
        await write(TRUSTED, saved?.token, '# S2');
        expect(readFileSync(target, 'utf8')).toBe('# S2');
    });

    it('huỷ Save As → null; payload sai kiểu hoặc nguồn lạ → reject', async () => {
        await load();
        dialog.showSaveDialog.mockResolvedValueOnce({ canceled: true });
        await expect(saveDialog(TRUSTED, 'a.md', '# A')).resolves.toBeNull();
        await expect(saveDialog(TRUSTED, 'a.md', 1)).rejects.toThrow();
        await expect(saveDialog('https://evil.example/', 'a.md', '# A')).rejects.toThrow();
        await expect(openDialog('https://evil.example/')).rejects.toThrow();
    });
});

describe('file:open-dropped', () => {
    const openDropped = (url: string, files: unknown) =>
        handlers.get('file:open-dropped')!(eventFrom(url), files) as Promise<OpenedFile[]>;

    it('chỉ mở file tuyệt đối, có đuôi cho phép, tồn tại', async () => {
        await load();
        const txt = path.join(dir, 'note.txt');
        const png = path.join(dir, 'img.png');
        writeFileSync(txt, 'T');
        writeFileSync(png, '');
        const files = await openDropped(TRUSTED, [mdFile, txt, png, 'a.md', dir, path.join(dir, 'missing.md')]);
        expect(files.map((f) => f.name)).toEqual(['a.md', 'note.txt']);
    });

    it('payload không phải mảng chuỗi hoặc nguồn lạ → reject', async () => {
        await load();
        await expect(openDropped(TRUSTED, mdFile)).rejects.toThrow();
        await expect(openDropped(TRUSTED, [1])).rejects.toThrow();
        await expect(openDropped('https://evil.example/', [mdFile])).rejects.toThrow();
    });
});
