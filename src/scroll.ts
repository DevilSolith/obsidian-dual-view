import type { MarkdownView } from 'obsidian';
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
    private retries = 0;
    private deadline = 0;
    private readonly dispose = new AbortController();
    constructor(private view: MarkdownView, private editor: HTMLElement, private preview: HTMLElement, private enabled: () => boolean) {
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
                        return;
                    }
                    if (name === 'keydown' && (event as KeyboardEvent).key === 'Alt')
                        return;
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
    private cancel() {
        this.clock.clearTimeout(this.release);
        this.clock.clearTimeout(this.check);
        this.clock.cancelAnimationFrame(this.frame);
        this.frame = this.release = this.check = 0;
        this.leader = null;
    }
    private releaseLater() {
        this.release = this.clock.setTimeout(() => {
            this.release = 0;
            this.leader = null;
        }, 120);
    }
    private takeOver(side: HTMLElement) {
        if (this.leader === side && this.clock === side.win && (this.frame || this.check))
            return;
        this.cancel();
        if (!this.enabled())
            return;
        this.clock = side.win;
        this.leader = side;
        this.releaseLater();
    }
    private ready() {
        return !this.dispose.signal.aborted && this.enabled() && this.view.getMode() === 'source'
            && this.editor.isShown() && this.preview.isShown();
    }
    private align(side: HTMLElement) {
        if (this.paused || !this.enabled() || this.dispose.signal.aborted)
            return;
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
            if (!this.ready())
                return this.cancel();
            const fromEditor = side === this.editor;
            const from = fromEditor ? this.view.currentMode : this.view.previewMode;
            const to = fromEditor ? this.view.previewMode : this.view.currentMode;
            const target = fromEditor ? this.preview : this.editor;
            const line = from.getScroll();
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
            if (!this.ready() || Date.now() >= this.deadline)
                return this.cancel();
            if (height !== this.preview.scrollHeight)
                return this.checkAfterLayout(this.preview.scrollHeight);
            const atEnd = (el: HTMLElement) => el.scrollHeight - el.clientHeight - el.scrollTop <= 1;
            const drift = Math.abs(this.view.currentMode.getScroll() - this.view.previewMode.getScroll());
            if (drift <= 1 || (atEnd(this.editor) && atEnd(this.preview)))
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
