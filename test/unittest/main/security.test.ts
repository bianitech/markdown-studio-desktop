import { describe, expect, it, vi } from 'vitest';
import { isAppUrl, isExternalUrl, isPermissionAllowed } from '../../../src/main/security.js';

vi.mock('electron', () => ({}));

const ORIGIN = 'app://bundle';

describe('isAppUrl', () => {
    it.each([
        ['app://bundle/', true],
        ['app://bundle/index.html#x', true],
        ['app://evil/', false],
        ['https://bundle/', false],
        ['khong-phai-url', false],
    ])('%s → %s', (url, expected) => {
        expect(isAppUrl(url, ORIGIN)).toBe(expected);
    });
});

describe('isExternalUrl', () => {
    it.each([
        ['https://example.com', true],
        ['http://example.com', true],
        ['file:///C:/Windows/system32/calc.exe', false],
        ['smb://host/share', false],
        ['javascript:alert(1)', false],
    ])('%s → %s (GBR-010)', (url, expected) => {
        expect(isExternalUrl(url)).toBe(expected);
    });
});

describe('isPermissionAllowed', () => {
    it('quyền trong danh sách từ App protocol → cho phép', () => {
        expect(isPermissionAllowed('clipboard-read', 'app://bundle/', ORIGIN)).toBe(true);
    });

    it('quyền ngoài danh sách → từ chối', () => {
        expect(isPermissionAllowed('geolocation', 'app://bundle/', ORIGIN)).toBe(false);
    });

    it('quyền trong danh sách nhưng từ origin khác → từ chối', () => {
        expect(isPermissionAllowed('clipboard-read', 'https://example.com/', ORIGIN)).toBe(false);
    });
});
