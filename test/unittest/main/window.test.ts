import { describe, expect, it, vi } from 'vitest';
import { titleBarOverlay } from '../../../src/main/window.js';

vi.mock('electron', () => ({}));

describe('titleBarOverlay', () => {
    it.each([false, true])('macOS (dark=%s) → chỉ truyền chiều cao 44px để căn giữa đèn giao thông', (dark) => {
        expect(titleBarOverlay('darwin', dark)).toEqual({ height: 44 });
    });

    it.each(['win32', 'linux'] as const)('%s ở theme sáng → màu nền và biểu tượng sáng, cao 43px', (platform) => {
        expect(titleBarOverlay(platform, false)).toEqual({
            color: '#f3f3f5',
            symbolColor: '#1d1d1f',
            height: 43,
        });
    });

    it.each(['win32', 'linux'] as const)('%s ở theme tối → màu nền và biểu tượng tối, cao 43px', (platform) => {
        expect(titleBarOverlay(platform, true)).toEqual({
            color: '#282b30',
            symbolColor: '#e4e2e3',
            height: 43,
        });
    });
});
