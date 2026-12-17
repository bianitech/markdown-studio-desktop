import { describe, expect, it, vi } from 'vitest';
import type { DesktopSettings } from '../../../../src/shared/desktop-api.js';
import { mergeSettings } from '../../../../src/main/ipc/settings.js';

vi.mock('electron', () => ({}));

const CURRENT: DesktopSettings = { language: 'vi', theme: 'auto' };

describe('mergeSettings', () => {
    it('payload hợp lệ → nhận mọi field', () => {
        expect(mergeSettings(CURRENT, { language: 'en', theme: 'dark' })).toEqual({ language: 'en', theme: 'dark' });
    });

    it('một field sai → chỉ field đó giữ giá trị cũ', () => {
        expect(mergeSettings(CURRENT, { language: 'xx', theme: 'dark' })).toEqual({ language: 'vi', theme: 'dark' });
        expect(mergeSettings(CURRENT, { language: 'en', theme: 1 })).toEqual({ language: 'en', theme: 'auto' });
    });

    it.each([null, undefined, 'en', 42, []])('payload %j không phải object hợp lệ → không đổi', (payload) => {
        expect(mergeSettings(CURRENT, payload)).toEqual(CURRENT);
    });

    it('field lạ bị bỏ qua', () => {
        expect(mergeSettings(CURRENT, { language: 'en', evil: 'x' })).toEqual({ language: 'en', theme: 'auto' });
    });
});
