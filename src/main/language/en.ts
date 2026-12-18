import type vi from './vi.js';

export default {
    startup: {
        bundleMissingPackaged: 'The installation is missing files. Please reinstall the app.',
        bundleMissingDev: 'pwa Bundle not found. Run `task pwa:build` first.',
    },
    closeGuard: {
        message: 'Some documents have unsaved changes. Close and discard them?',
        leave: 'Close without saving',
        stay: 'Cancel',
    },
    contextMenu: {
        undo: 'Undo',
        redo: 'Redo',
        cut: 'Cut',
        copy: 'Copy',
        paste: 'Paste',
        delete: 'Delete',
        selectAll: 'Select All',
        copyLink: 'Copy Link',
        copyImage: 'Copy Image',
    },
} satisfies typeof vi;
