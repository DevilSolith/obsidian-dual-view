import type { MarkdownView } from 'obsidian';
import type { ViewUpdate } from '@codemirror/view';
import type { Messages } from './i18n';
import { bindImages } from './images';
import { bindCursor } from './cursor';
import { locateSource, previewWrites, selectSource, toggleTask, type TaskBatch } from './locate';
import { markSourceLine } from './marker';
import { clampWidth, type Options } from './options';
import { mountProperties, showPreview } from './properties';
import { ScrollLink } from './scroll';
export class Split {
    private readonly root: HTMLElement;
    private readonly source: HTMLElement;
    private readonly target: HTMLElement;
    private readonly divider: HTMLElement;
    private readonly link: ScrollLink;
    private readonly cursor: ReturnType<typeof bindCursor>;
    private readonly controller = new AbortController();
    private readonly observer: ResizeObserver;
    private readonly restorePreview: () => void;
    private readonly clearProperties?: () => void;
    private readonly file;
    private clock: Window;
    private timer = 0;
    private composing = false;
    private dirty = false;
    private pressed?: number;
    private immediate = false;
    private width: number;
    constructor(private view: MarkdownView, private options: Options, private saveWidth: (width: number) => void, width: number, messages: Messages, sync?: boolean) {
        const root = this.root = view.contentEl;
        this.clock = root.win;
        const file = this.file = view.file;
        const source = root.querySelector<HTMLElement>(':scope > .markdown-source-view');
        const target = this.target = view.previewMode.containerEl;
        const editor = source?.querySelector<HTMLElement>('.cm-scroller');
        const preview = target.querySelector<HTMLElement>('.markdown-preview-view');
        if (!source || !editor || !preview || target.parentElement !== root) {
            throw new Error(messages.unsupported);
        }
        this.source = source;
        this.width = width;
        source.classList.add('dv-editor');
        target.classList.add('dv-preview');
        root.classList.add('dv-split');
        this.divider = root.createDiv({
            cls: 'dv-divider',
            attr: {
                role: 'separator', tabindex: '0', 'aria-orientation': 'vertical',
                'aria-valuemin': '20', 'aria-valuemax': '80',
            },
        });
        this.localize(messages);
        this.link = new ScrollLink(view, editor, preview, options, sync);
        this.cursor = bindCursor(view, source, preview, options, {
            pending: () => this.composing || this.dirty,
            changed: update => this.schedule(update),
        });
        this.configure();
        this.resize(width);
        this.bindDivider();
        let batch: TaskBatch = {};
        let expire = 0;
        this.controller.signal.addEventListener('abort', () => root.win.clearTimeout(expire), { once: true });
        const task = (event: Event) => {
            const input = event.target;
            const win = root.ownerDocument.defaultView;
            if (!win || !(input instanceof win.HTMLInputElement) || !input.matches('input.task-list-item-checkbox'))
                return;
            event.preventDefault();
            event.stopImmediatePropagation();
            if (event.type !== 'click' || view.file !== file || !toggleTask(view, input, batch))
                return;
            root.win.clearTimeout(expire);
            expire = root.win.setTimeout(() => { batch = {}; }, 750);
            queueMicrotask(() => {
                if (!this.controller.signal.aborted && view.file === file)
                    this.render(false);
            });
        };
        const signal = this.controller.signal;
        const body = editor.querySelector<HTMLElement>('.cm-content');
        body?.addEventListener('compositionstart', () => {
            this.composing = true;
            this.cancelRefresh();
            this.link.hold();
        }, { signal });
        const finishComposition = () => {
            if (!this.composing)
                return;
            this.composing = false;
            if (this.dirty)
                this.schedule();
            else
                this.link.resume();
        };
        body?.addEventListener('compositionend', finishComposition, { signal });
        body?.addEventListener('blur', finishComposition, { signal });
        target.addEventListener('pointerdown', event => {
            if (!this.dirty || event.button !== 0 || this.pressed !== undefined)
                return;
            if (event.target === target || event.target === preview)
                return this.render(false, false);
            this.pressed = event.pointerId;
            this.cancelRefresh();
        }, { signal, capture: true });
        const release = (event?: PointerEvent) => {
            if (this.pressed === undefined || (event && event.pointerId !== this.pressed))
                return;
            this.pressed = undefined;
            if (this.dirty && !this.composing)
                this.defer(0, false);
        };
        root.win.addEventListener('pointerup', release, { signal, capture: true });
        root.win.addEventListener('pointercancel', release, { signal, capture: true });
        root.win.addEventListener('blur', () => release(), { signal });
        target.addEventListener('click', () => {
            if (this.timer)
                this.defer(0, false);
        }, { signal, capture: true });
        for (const name of ['focusin', 'wheel', 'keydown']) {
            target.addEventListener(name, () => {
                if (this.timer)
                    this.render(false, false);
            }, { capture: true, passive: true, signal });
        }
        for (const name of ['click', 'pointerdown', 'mousedown', 'change']) {
            target.addEventListener(name, task, { capture: true, signal });
        }
        bindImages(view, target, signal, options, line => {
            const pos = { line, ch: 0 };
            view.editor.setCursor(pos);
            view.editor.scrollIntoView({ from: pos, to: pos });
            view.editor.focus();
            markSourceLine(source, line);
        });
        preview.addEventListener('mouseup', event => {
            if (this.options.selection && event.button === 0 && event.detail < 2 && file === view.file)
                selectSource(view);
        }, { signal });
        const locate = (event: MouseEvent) => {
            if (file !== view.file)
                return;
            const line = locateSource(view, event);
            if (line !== undefined) {
                markSourceLine(source, line);
                this.cursor.schedule();
            }
        };
        preview.addEventListener('click', locate, { signal });
        preview.addEventListener('dblclick', locate, { signal, capture: true });
        this.observer = new ResizeObserver(() => this.link.followEditor());
        this.observer.observe(preview);
        this.restorePreview = showPreview(view, target);
        try {
            this.render(true);
            this.clearProperties = mountProperties(view, source, preview);
        }
        catch (error) {
            this.close();
            throw error;
        }
    }
    localize(messages: Messages) {
        this.divider.setAttribute('aria-label', messages.width);
        this.divider.title = messages.drag;
    }
    configure() {
        const o = this.options;
        this.root.classList.toggle('dv-stacked', o.stacked);
        this.root.classList.toggle('dv-reversed', o.reversed);
        this.root.classList.toggle('dv-focus', o.focus);
        this.root.classList.toggle('dv-custom-width', !!o.measure);
        this.root.classList.toggle('dv-hide-properties', o.hideProperties);
        this.divider.setAttribute('aria-orientation', o.stacked ? 'horizontal' : 'vertical');
        this.target.style.setProperty('--dv-font', 'calc(var(--font-text-size, 16px) * ' + o.font / 100 + ')');
        this.target.style.setProperty('--dv-leading', o.spacing ? String(Math.max(10, o.spacing) / 10) : 'var(--line-height-normal)');
        this.target.style.setProperty('--dv-measure', o.measure ? Math.max(30, o.measure) + 'ch' : 'var(--file-line-width)');
        this.cursor.schedule();
    }
    private resize(width: number) {
        this.width = clampWidth(width);
        this.root.style.setProperty('--dv-width', this.width + '%');
        this.root.style.setProperty('--dv-other', (100 - this.width) + '%');
        this.divider.setAttribute('aria-valuenow', String(this.width));
        this.divider.setAttribute('aria-valuetext', this.width + '%');
    }
    private bindDivider() {
        const bar = this.divider;
        const finish = () => {
            if (!this.root.classList.contains('is-dragging'))
                return;
            this.root.classList.remove('is-dragging');
            this.saveWidth(this.width);
        };
        bar.onpointerdown = event => {
            if (!event.isPrimary || event.button !== 0)
                return;
            event.preventDefault();
            bar.setPointerCapture(event.pointerId);
            this.root.classList.add('is-dragging');
        };
        bar.onpointermove = event => {
            if (!this.root.classList.contains('is-dragging') || !bar.hasPointerCapture(event.pointerId))
                return;
            const rect = this.root.getBoundingClientRect();
            const size = this.options.stacked ? rect.height : rect.width;
            if (size <= 0)
                return;
            const offset = this.options.stacked ? event.clientY - rect.top : event.clientX - rect.left;
            this.resize((this.options.reversed ? size - offset : offset) * 100 / size);
        };
        bar.onpointerup = finish;
        bar.onpointercancel = finish;
        bar.onlostpointercapture = finish;
        bar.win.addEventListener('blur', finish, { signal: this.controller.signal });
        bar.ondblclick = () => this.setWidth(50);
        bar.onkeydown = event => {
            const step = (event.shiftKey ? 10 : 2) * (this.options.reversed ? -1 : 1);
            switch (event.key) {
                case 'ArrowUp':
                case 'ArrowLeft':
                    this.setWidth(this.width - step);
                    break;
                case 'ArrowDown':
                case 'ArrowRight':
                    this.setWidth(this.width + step);
                    break;
                case 'Enter':
                case 'Home':
                    this.setWidth(50);
                    break;
                default: return;
            }
            event.preventDefault();
            event.stopPropagation();
        };
    }
    setWidth(value: number, persist = true) {
        this.resize(value);
        if (persist)
            this.saveWidth(this.width);
    }
    private cancelRefresh() {
        this.clock.clearTimeout(this.timer);
        this.timer = 0;
        this.immediate = false;
    }
    private defer(delay: number, follow: boolean) {
        this.clock.clearTimeout(this.timer);
        this.clock = this.root.win;
        this.timer = this.clock.setTimeout(() => this.render(false, follow), delay);
    }
    schedule(update?: ViewUpdate) {
        if (this.controller.signal.aborted || this.view.file !== this.file)
            return;
        this.dirty = true;
        this.link.hold();
        if (this.composing || this.pressed !== undefined || this.immediate)
            return;
        if (update) {
            this.immediate = previewWrites.has(update.view.dom);
            update.changes.iterChanges((_from, _to, _start, _end, inserted) => {
                if (inserted.lines > 1)
                    this.immediate = true;
            });
        }
        const delay = this.view.editor.lineCount() > 3000 ? Math.max(200, this.options.delay) : this.options.delay;
        this.defer(this.immediate ? 0 : delay, true);
    }
    updateTitle() {
        this.target.style.setProperty('--dv-title', JSON.stringify(this.view.file?.basename ?? ''));
    }
    revealCursor(checking: boolean) {
        if (this.composing || this.pressed !== undefined || !this.link.ready())
            return false;
        if (!checking) {
            this.render(false);
            this.link.revealCursor();
        }
        return true;
    }
    render(fresh: boolean, follow = true) {
        if (this.composing || this.pressed !== undefined || this.controller.signal.aborted || this.view.file !== this.file)
            return;
        this.dirty = false;
        this.cancelRefresh();
        this.link.resume();
        if (fresh)
            this.updateTitle();
        if (this.view.getMode() !== 'source' || !this.root.isShown())
            return;
        const text = this.view.editor.getValue();
        if (fresh || text !== this.view.previewMode.get()) {
            this.view.previewMode.set(text, fresh);
        }
        if (follow)
            this.link.followEditor();
        this.cursor.schedule();
    }
    close() {
        this.cancelRefresh();
        this.controller.abort();
        this.observer.disconnect();
        this.cursor.close();
        this.clearProperties?.();
        this.restorePreview();
        this.link.close();
        this.root.classList.remove('dv-split', 'is-dragging', 'dv-stacked', 'dv-reversed', 'dv-focus', 'dv-hide-properties', 'dv-custom-width');
        this.root.style.removeProperty('--dv-other');
        this.root.style.removeProperty('--dv-width');
        this.source.classList.remove('dv-editor');
        this.target.classList.remove('dv-preview');
        for (const name of ['--dv-title', '--dv-font', '--dv-leading', '--dv-measure'])
            this.target.style.removeProperty(name);
        this.divider.remove();
    }
}
