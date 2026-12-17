import type { DesktopApi, OpenedFile } from '../shared/desktop-api.js';
import type { IpcChannel } from '../shared/ipc.js';

// .cts + verbatimModuleSyntax cấm import ESM, erasableSyntaxOnly cấm `import = require` → require có kiểu
const { contextBridge, ipcRenderer, webUtils } = require('electron') as typeof import('electron');

// Mỗi hàm gọi đúng một kênh cố định, validate ở Main process (GBR-009)
const api: DesktopApi = {
    syncSettings: (settings) => ipcRenderer.invoke('settings:sync' satisfies IpcChannel, settings),
    onOpenFiles: (callback) => {
        // Thay callback cũ như launchQueue.setConsumer: effect gọi lại (StrictMode, deps đổi) không làm file mở 2 lần.
        // shortcut: gỡ mọi listener của kênh, chỉ đúng khi FileManager.onLaunch là nơi nhận duy nhất;
        // có nơi nhận thứ hai, nhiều cửa sổ hoặc WorkspaceScreen unmount được → trả hàm huỷ (removeListener) và cleanup trong useEffect
        ipcRenderer.removeAllListeners('file:opened' satisfies IpcChannel);
        ipcRenderer.on('file:opened' satisfies IpcChannel, (_event, files) => callback(files));
        ipcRenderer
            .invoke('file:pending' satisfies IpcChannel)
            .then((files: OpenedFile[]) => files.length && callback(files))
            .catch((error: unknown) => console.error('[preload] file:pending', error));
    },
    writeFile: (token, text) => ipcRenderer.invoke('file:write' satisfies IpcChannel, token, text),
    fileModified: (token) => ipcRenderer.invoke('file:modified' satisfies IpcChannel, token),
    readFile: (token) => ipcRenderer.invoke('file:read' satisfies IpcChannel, token),
    openDialog: () => ipcRenderer.invoke('file:open-dialog' satisfies IpcChannel),
    saveDialog: (suggestedName, text) => ipcRenderer.invoke('file:save-dialog' satisfies IpcChannel, suggestedName, text),
    // File do trang tự tạo có đường dẫn rỗng: chỉ file kéo thả thật tới được Main process (design Decision 2)
    openDropped: (files) =>
        ipcRenderer.invoke(
            'file:open-dropped' satisfies IpcChannel,
            files.map((file) => webUtils.getPathForFile(file)).filter(Boolean),
        ),
    openLink: (token, href) => ipcRenderer.invoke('file:open-link' satisfies IpcChannel, token, href),
};

contextBridge.exposeInMainWorld('desktop', api);
