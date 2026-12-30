export const modes = ['edit', 'dual', 'read'] as const;
export type Mode = typeof modes[number];
export const isMode = (value: unknown): value is Mode => value === 'edit' || value === 'dual' || value === 'read';
export const clampWidth = (value: number) => Math.max(20, Math.min(80, Math.round(value)));
export const defaults = {
    mode: 'dual' as Mode, width: 50, sync: true, delay: 450, remember: false,
    oneWay: false, shiftResize: false,
    highlight: true, selection: false, collapse: true, threshold: 800, stacked: false, reversed: false,
    font: 100, spacing: 0, measure: 0, hideProperties: false, focus: false, typewriter: false,
    byNote: false, overrides: false, excluded: '',
};
export type Options = typeof defaults;
export type NoteLayout = {
    mode?: Mode;
    width?: number;
    line?: number;
};
export type Overrides = {
    mode?: Mode;
    width?: number;
    sync?: boolean;
};
export const ranges = {
    delay: [0, 500, 10], threshold: [500, 1400, 50], width: [20, 80, 5],
    font: [80, 160, 5], spacing: [0, 24, 1], measure: [0, 120, 5],
} as const;
export const parseOptions = (raw: unknown): Options => {
    const result = { ...defaults };
    if (!raw || typeof raw !== 'object')
        return result;
    const data = raw as Record<string, unknown>;
    if (isMode(data.mode))
        result.mode = data.mode;
    if (typeof data.excluded === 'string')
        result.excluded = data.excluded;
    for (const option of Object.keys(result) as (keyof Options)[]) {
        const value = data[option];
        if (typeof result[option] === 'boolean' && typeof value === 'boolean')
            Object.assign(result, { [option]: value });
    }
    for (const key of Object.keys(ranges) as (keyof typeof ranges)[]) {
        const value = data[key];
        const [min, max] = ranges[key];
        if (typeof value === 'number' && Number.isFinite(value))
            result[key] = Math.max(min, Math.min(max, Math.round(value)));
    }
    return result;
};
export const isExcluded = (path: string, list: string) => list.split(/[,\n]/).some(entry => {
    const folder = entry.trim().replaceAll('\\', '/').replace(/^\/+|\/+$/g, '');
    return !!folder && path.startsWith(folder + '/');
});
export const noteOverrides = (data: Record<string, unknown> | undefined): Overrides => {
    if (!data)
        return {};
    const value = data['dual-view'];
    const width = data['dual-view-ratio'];
    const sync = data['dual-view-sync'];
    return {
        mode: value === 'split' ? 'dual' : value === 'preview' ? 'read' : value === 'edit' ? 'edit' : undefined,
        width: typeof width === 'number' && width >= 20 && width <= 80 ? clampWidth(width) : undefined,
        sync: typeof sync === 'boolean' ? sync : undefined,
    };
};
