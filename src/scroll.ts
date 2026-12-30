import type { MarkdownView } from 'obsidian';
import type { Options } from './options';
export class ScrollLink {
    private frame = 0;
    private release = 0;
    private check = 0;
    private clock: Window;
    private leader: HTMLElement | null = null;
    private applied?: {
        side: HTMLElement;
        top: number;
    };
    private paused = false;
    private holding = false;
    private independent = false;
    private revealLine?: number;
    private retries = 0;
    private deadline = 0;
    private readonly dispose = new AbortController();
    private readonly file;
    constructor(private view: MarkdownView, private editor: HTMLElement, private preview: HTMLElement, private options: Options, private syncOverride?: boolean) {
        this.file = view.file;
        this.clock = editor.win;
        const signal = this.dispose.signal;
        const release = () => { this.paused = false; };
        this.clock.addEventListener('blur', release, { signal });
        this.clock.addEventListener('keyup', event => {
            if (event.key === 'Alt')
                release();
        }, { capture: true, signal });
        for (const side of [editor, preview]) {
            for (const name of ['wheel', 'pointerdown', 'touchstart', 'keydown']) {
                side.addEventListener(name, event => {
                    if (name === 'wheel' && (event as WheelEvent).altKey) {
                        this.cancel();
                        this.applied = undefined;
                        this.paused = true;
                        this.independent = true;
                        return;
                    }
                    if (name === 'keydown') {
                        const key = event as KeyboardEvent;
                        if (key.isComposing || !/^(Arrow(Up|Down|Left|Right)|PageUp|PageDown|Home|End)$/.test(key.key))
                            return;
                    }
                    this.holding = false;
                    this.independent = side === preview && this.options.oneWay;
                    this.paused = false;
                    this.takeOver(side);
                }, { signal, capture: true, passive: true });
            }
            side.addEventListener('scroll', () => {
                if (this.applied?.side === side) {
                    const top = this.applied.top;
                    this.applied = undefined;
                    if (Math.abs(side.scrollTop - top) < 0.5)
                        return;
                }
                if (!this.leader || this.leader === side)
                    this.align(side);
            }, { signal, passive: true });
        }
    }
    followEditor() {
        if (this.leader !== this.preview || this.clock !== this.editor.win)
            this.align(this.editor);
    }
    hold() {
        this.holding = true;
        if (this.leader === this.editor)
            this.cancel();
    }
    resume() {
        this.holding = false;
    }
    revealCursor() {
        this.cancel();
        this.independent = false;
        this.clock = this.editor.win;
        this.revealLine = this.view.editor.getCursor().line;
        this.start(this.editor);
    }
    private enabled(side: HTMLElement) {
        return (this.syncOverride ?? this.options.sync) && (side === this.editor || !this.options.oneWay);
    }
    private cancel() {
        this.clock.clearTimeout(this.release);
        this.clock.clearTimeout(this.check);
        this.clock.cancelAnimationFrame(this.frame);
        this.frame = this.release = this.check = 0;
        this.leader = null;
        this.revealLine = undefined;
    }
    private releaseLater() {
        this.release = this.clock.setTimeout(() => {
            this.release = 0;
            this.leader = null;
        }, 120);
    }
    private takeOver(side: HTMLElement) {
        if (this.revealLine === undefined && this.leader === side && this.clock === side.win && (this.frame || this.check))
            return;
        this.cancel();
        if (!this.enabled(side))
            return;
        this.clock = side.win;
        this.leader = side;
        this.releaseLater();
    }
    ready() {
        return !this.dispose.signal.aborted && this.view.file === this.file && this.view.getMode() === 'source'
            && this.editor.isShown() && this.preview.isShown();
    }
    private align(side: HTMLElement) {
        if (side === this.editor && (this.holding || this.independent))
            return;
        if (this.revealLine !== undefined || this.paused || !this.enabled(side) || this.dispose.signal.aborted)
            return;
        this.start(side);
    }
    private start(side: HTMLElement) {
        this.retries = 0;
        this.deadline = Date.now() + 3500;
        this.queue(side);
    }
    private queue(side: HTMLElement) {
        if (this.clock !== side.win) {
            this.cancel();
            this.clock = side.win;
        }
        this.leader = side;
        this.clock.clearTimeout(this.release);
        this.clock.clearTimeout(this.check);
        this.release = this.check = 0;
        if (this.frame)
            return;
        this.frame = this.clock.requestAnimationFrame(() => {
            this.frame = 0;
            const fromEditor = side === this.editor;
            if (this.clock !== side.win || !this.ready())
                return this.cancel();
            if (this.revealLine === undefined && !this.enabled(side))
                return this.cancel();
            const from = fromEditor ? this.view.currentMode : this.view.previewMode;
            const to = fromEditor ? this.view.previewMode : this.view.currentMode;
            const target = fromEditor ? this.preview : this.editor;
            const line = this.revealLine ?? from.getScroll();
            if (!Number.isFinite(line) || line < 0)
                return this.cancel();
            to.applyScroll(line);
            this.applied = { side: target, top: target.scrollTop };
            if (fromEditor)
                this.checkAfterLayout(this.preview.scrollHeight);
            else
                this.releaseLater();
        });
    }
    private checkAfterLayout(height: number) {
        this.check = this.clock.setTimeout(() => {
            this.check = 0;
            if (this.clock !== this.editor.win || !this.ready() || Date.now() >= this.deadline)
                return this.cancel();
            const reveal = this.revealLine !== undefined;
            if (reveal && this.view.editor.getCursor().line !== this.revealLine)
                return this.cancel();
            if (!reveal && !this.enabled(this.editor))
                return this.cancel();
            if (height !== this.preview.scrollHeight)
                return this.checkAfterLayout(this.preview.scrollHeight);
            const atEnd = (el: HTMLElement) => el.scrollHeight - el.clientHeight - el.scrollTop <= 1;
            const expected = this.revealLine ?? this.view.currentMode.getScroll();
            const actual = this.view.previewMode.getScroll();
            const clamped = atEnd(this.preview) && (reveal ? actual <= expected : atEnd(this.editor));
            if (Math.abs(expected - actual) <= 1 || clamped)
                return this.cancel();
            if (++this.retries > 4)
                return this.cancel();
            this.queue(this.editor);
        }, 110);
    }
    close() {
        this.dispose.abort();
        this.cancel();
        this.applied = undefined;
    }
}
