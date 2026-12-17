import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { resolveBundlePath } from '../../../src/main/app-protocol.js';

vi.mock('electron', () => ({}));

const root = path.resolve('bundle-root');

describe('resolveBundlePath', () => {
    it('gốc / → index.html', () => {
        expect(resolveBundlePath(root, 'app://bundle/')).toBe(path.join(root, 'index.html'));
    });

    it('file trong Bundle → đường dẫn trong gốc, bỏ query', () => {
        expect(resolveBundlePath(root, 'app://bundle/assets/a%20b.js?v=1')).toBe(path.join(root, 'assets', 'a b.js'));
    });

    it('.. đã mã hoá → URL parser chuẩn hoá, vẫn trong gốc', () => {
        expect(resolveBundlePath(root, 'app://bundle/%2e%2e/secret.txt')).toBe(path.join(root, 'secret.txt'));
    });

    it.each([
        ['host khác', 'app://other/index.html'],
        ['\\.. đã mã hoá', 'app://bundle/assets/..%5C..%5Csecret.txt'],
        ['mã hoá hỏng', 'app://bundle/%E0%A4%A'],
    ])('%s → null', (_name, url) => {
        expect(resolveBundlePath(root, url)).toBeNull();
    });
});
