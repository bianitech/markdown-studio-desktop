/** Settings của pwa mà phần native cần; pwa khai báo lại ở pwa/src/systems/desktop/ — đổi thì sửa cả hai phía */
export type DesktopSettings = {
    language: 'vi' | 'en';
    theme: 'light' | 'dark' | 'auto';
};

/** File User mở bằng app từ hệ điều hành; renderer chỉ biết token, không biết đường dẫn (GBR-009) */
export type OpenedFile = {
    token: string;
    name: string;
    data: Uint8Array;
    /** mtime (ms) lúc đọc: mốc để phát hiện file bị sửa bên ngoài */
    modified: number;
};

/** File vừa lưu bằng Save As của app desktop */
export type SavedFile = { token: string; name: string };

/** Bridge `window.desktop` do Preload expose */
export type DesktopApi = {
    syncSettings(settings: DesktopSettings): Promise<void>;
    /** Nhận file đang chờ và các file mở sau đó */
    onOpenFiles(callback: (files: OpenedFile[]) => void): void;
    /** Ghi đè file đã mở theo token */
    writeFile(token: string, text: string): Promise<void>;
    /** mtime (ms) hiện tại của file đã mở theo token; file không còn → null */
    fileModified(token: string): Promise<number | null>;
    /** Đọc lại file đã mở theo token (tải lại khi file bị sửa bên ngoài) */
    readFile(token: string): Promise<{ data: Uint8Array; modified: number }>;
    /** Hộp thoại Open của hệ điều hành; huỷ → [] */
    openDialog(): Promise<OpenedFile[]>;
    /** Hộp thoại Save As của hệ điều hành rồi ghi text; huỷ → null */
    saveDialog(suggestedName: string, text: string): Promise<SavedFile | null>;
    /** File User kéo thả vào cửa sổ; file không có đường dẫn thật bị bỏ */
    openDropped(files: File[]): Promise<OpenedFile[]>;
    /** Mở link tương đối tới file Markdown của file đã mở theo token; file đích không tồn tại → null */
    openLink(token: string, href: string): Promise<OpenedFile | null>;
};
