export const modes = ['edit', 'dual', 'read'] as const;
export type Mode = typeof modes[number];
export const isMode = (value: unknown): value is Mode => value === 'edit' || value === 'dual' || value === 'read';
export const clampWidth = (value: number) => Math.max(20, Math.min(80, Math.round(value)));
export interface Options {
    mode: Mode;
    width: number;
    sync: boolean;
    delay: number;
    remember: boolean;
}
export const parseOptions = (raw: unknown): Options => {
    const saved = raw && typeof raw === 'object' ? raw : {};
    return {
        mode: 'mode' in saved && isMode(saved.mode) ? saved.mode : 'dual',
        width: 'width' in saved && typeof saved.width === 'number' && Number.isFinite(saved.width)
            ? clampWidth(saved.width) : 50,
        sync: !('sync' in saved) || saved.sync !== false,
        delay: 'delay' in saved && typeof saved.delay === 'number' && Number.isFinite(saved.delay)
            ? Math.min(500, Math.max(0, Math.round(saved.delay))) : 120,
        remember: 'remember' in saved && saved.remember === true,
    };
};
