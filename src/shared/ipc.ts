/** Kênh IPC giữa Preload và Main process: `{domain}:{action}`. `file:opened` là sự kiện Main process gửi sang renderer */
export type IpcChannel =
    | 'settings:sync'
    | 'file:pending'
    | 'file:opened'
    | 'file:write'
    | 'file:modified'
    | 'file:read'
    | 'file:open-dialog'
    | 'file:save-dialog'
    | 'file:open-dropped'
    | 'file:open-link';
