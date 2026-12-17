import { app, session, shell } from 'electron';

// Quyền pwa cần: ghi file (File System Access), clipboard, fullscreen
const ALLOWED_PERMISSIONS: readonly string[] = ['fileSystem', 'clipboard-read', 'clipboard-sanitized-write', 'fullscreen'];

function parseUrl(url: string): URL | null {
    try {
        return new URL(url);
    } catch {
        return null;
    }
}

export function isAppUrl(url: string, appOrigin: string): boolean {
    const parsed = parseUrl(url);
    // URL chuẩn hoá của scheme không đặc biệt có origin 'null' → so protocol + host
    return parsed !== null && `${parsed.protocol}//${parsed.host}` === appOrigin;
}

/** Chỉ http(s) được mở bằng trình duyệt: scheme khác (file:, smb:…) chạy được chương trình */
export function isExternalUrl(url: string): boolean {
    const parsed = parseUrl(url);
    return parsed !== null && (parsed.protocol === 'http:' || parsed.protocol === 'https:');
}

export function isPermissionAllowed(permission: string, requestingUrl: string, appOrigin: string): boolean {
    return ALLOWED_PERMISSIONS.includes(permission) && isAppUrl(requestingUrl, appOrigin);
}

function openExternal(url: string): void {
    if (!isExternalUrl(url)) return;
    shell.openExternal(url).catch((error: unknown) => console.error('[security] openExternal', error));
}

/** Gọi sau app.ready: chặn điều hướng / cửa sổ con (GBR-010), từ chối quyền ngoài danh sách */
export function registerSecurity(appOrigin: string): void {
    app.on('web-contents-created', (_event, contents) => {
        contents.on('will-navigate', (event, url) => {
            if (isAppUrl(url, appOrigin)) return;
            event.preventDefault();
            openExternal(url);
        });
        contents.setWindowOpenHandler(({ url }) => {
            openExternal(url);
            return { action: 'deny' };
        });
    });

    session.defaultSession.setPermissionRequestHandler((_contents, permission, callback, details) => {
        callback(isPermissionAllowed(permission, details.requestingUrl, appOrigin));
    });
    session.defaultSession.setPermissionCheckHandler((_contents, permission, requestingOrigin) =>
        isPermissionAllowed(permission, requestingOrigin, appOrigin),
    );
}
