import { stat } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { net, protocol } from 'electron';

export const APP_SCHEME = 'app';
export const APP_ORIGIN = `${APP_SCHEME}://bundle`;

// script-src giữ chặt: lớp chặn thứ hai nếu sanitize Content bị lọt (GBR-005)
const CSP = [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    // KaTeX, Mermaid, CodeMirror gắn style inline
    "style-src 'self' 'unsafe-inline'",
    // Parser chạy trong Web Worker; một số thư viện vẽ tạo worker từ blob:
    "worker-src 'self' blob:",
    // Content có thể chèn ảnh/video từ URL ngoài như bản PWA; ảnh Export/Visual dùng data:, blob:
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    "font-src 'self' data:",
    // Mở Document từ URL
    "connect-src 'self' https:",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
].join('; ');

// Ảnh là file ngoài Bundle, cùng origin với app: SVG bị mở trực tiếp như một trang không được chạy script (GBR-005)
const IMAGE_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; sandbox";

/** Tính đường dẫn ảnh từ token của file đã mở + đường dẫn tương đối trong Content; không được phép → null */
export type ResolveImage = (token: string, href: string) => string | null;

/** Gọi trước app.ready: scheme chuẩn + secure để Bundle có origin dùng được Worker, fetch, wasm */
export function registerAppScheme(): void {
    protocol.registerSchemesAsPrivileged([
        { scheme: APP_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } },
    ]);
}

/** Đường dẫn file trong Bundle cho URL app://, null nếu URL sai host, mã hoá hỏng hoặc thoát khỏi bundleRoot */
export function resolveBundlePath(bundleRoot: string, url: string): string | null {
    const { host, pathname } = new URL(url);
    if (`${APP_SCHEME}://${host}` !== APP_ORIGIN) return null;
    let decoded: string;
    try {
        decoded = decodeURIComponent(pathname);
    } catch {
        return null;
    }
    const file = path.join(bundleRoot, decoded === '/' ? 'index.html' : decoded);
    const relative = path.relative(bundleRoot, file);
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) return null;
    return file;
}

/** token + href của URL ảnh app://bundle/@file/{token}/{href mã hoá}; pwa dựng URL này ở systems/file. URL khác → null */
export function parseImageUrl(url: string): { token: string; href: string } | null {
    const { host, pathname } = new URL(url);
    const match = /^\/@file\/([^/]+)\/([^/]+)$/.exec(pathname);
    if (`${APP_SCHEME}://${host}` !== APP_ORIGIN || !match) return null;
    try {
        return { token: match[1]!, href: decodeURIComponent(match[2]!) };
    } catch {
        return null;
    }
}

async function serveImage(file: string | null): Promise<Response> {
    if (!file || !(await isFile(file))) return new Response('Not found', { status: 404 });
    try {
        const response = await net.fetch(pathToFileURL(file).toString());
        const headers = new Headers(response.headers);
        headers.set('Content-Security-Policy', IMAGE_CSP);
        headers.set('Cache-Control', 'no-cache');
        return new Response(response.body, { status: response.status, headers });
    } catch {
        // Lỗi có thể chứa đường dẫn file của User: không log (GBR-003)
        console.error('[app-protocol] image');
        return new Response('Internal error', { status: 500 });
    }
}

async function isFile(file: string): Promise<boolean> {
    try {
        return (await stat(file)).isFile();
    } catch {
        return false;
    }
}

/** Gọi sau app.ready: phục vụ file trong Bundle và ảnh cạnh file User đã mở, mọi response gắn CSP */
export function registerAppProtocol(bundleRoot: string, resolveImage: ResolveImage): void {
    protocol.handle(APP_SCHEME, async (request) => {
        const image = parseImageUrl(request.url);
        if (image) return serveImage(resolveImage(image.token, image.href));
        const file = resolveBundlePath(bundleRoot, request.url);
        if (!file || !(await isFile(file))) return new Response('Not found', { status: 404 });
        try {
            // net.fetch file:// để Chromium tự đặt Content-Type (wasm cần application/wasm)
            const response = await net.fetch(pathToFileURL(file).toString());
            const headers = new Headers(response.headers);
            headers.set('Content-Security-Policy', CSP);
            return new Response(response.body, { status: response.status, headers });
        } catch (error) {
            console.error('[app-protocol]', path.relative(bundleRoot, file), error);
            return new Response('Internal error', { status: 500 });
        }
    });
}
