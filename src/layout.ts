import { isMode, type NoteLayout } from './options';
export const mergeLayout = (next: NoteLayout, previous: NoteLayout | undefined, policy: NoteLayout, manualMode: boolean, manualWidth: boolean): NoteLayout => ({
    mode: policy.mode && !manualMode ? previous?.mode : next.mode,
    width: policy.width !== undefined && !manualWidth ? previous?.width : next.width,
    line: next.line ?? previous?.line,
});
export class LayoutHistory {
    private readonly entries = new Map<string, NoteLayout>();
    constructor(saved: unknown, private write: (value: unknown) => void) {
        if (!Array.isArray(saved))
            return;
        for (const entry of saved.slice(-300)) {
            if (!Array.isArray(entry))
                continue;
            const [path, state] = entry;
            if (typeof path !== 'string' || !state || typeof state !== 'object')
                continue;
            if (state.mode !== undefined && !isMode(state.mode))
                continue;
            if (state.width !== undefined && (!Number.isFinite(state.width) || state.width < 20 || state.width > 80))
                continue;
            const line = Number.isFinite(state.line) && state.line >= 0 ? state.line : undefined;
            this.entries.set(path, { mode: state.mode, width: state.width, line });
        }
    }
    get(path: string) { return this.entries.get(path); }
    set(path: string, value: NoteLayout) {
        this.entries.delete(path);
        this.entries.set(path, value);
        if (this.entries.size > 300)
            this.entries.delete(this.entries.keys().next().value!);
        this.write(Array.from(this.entries));
    }
    move(from: string, to?: string) {
        const layout = this.entries.get(from);
        if (!layout)
            return;
        this.entries.delete(from);
        if (to)
            this.entries.set(to, layout);
        this.write(Array.from(this.entries));
    }
    clear() {
        this.entries.clear();
        this.write(null);
    }
}
