import type { DesktopSettings } from '../../shared/desktop-api.js';
import en from './en.js';
import vi from './vi.js';

// Thêm ngôn ngữ = thêm file {lang}.ts + 1 dòng ở đây (và giá trị trong DesktopSettings['language'])
export const MESSAGES: Record<DesktopSettings['language'], typeof vi> = { vi, en };
