import type { MarkdownView } from 'obsidian';
import type { Messages } from './i18n';
import { locateSource } from './locate';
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
    private readonly controller = new AbortController();
    private readonly observer: ResizeObserver;
    private readonly restorePreview: () => void;
    private readonly clearProperties?: () => void;
    private timer = 0;
    private width: number;
    constructor(private view: MarkdownView, private options: Options, private saveWidth: (width: number) => void, width: number, messages: Messages) {
        const root = this.root = view.contentEl;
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
        this.link = new ScrollLink(view, editor, preview, () => options.sync);
        this.resize(width);
        this.bindDivider();
        const blockTask = (event: Event) => {
            if (event.composedPath().some(node => node instanceof Element && node.classList.contains("task-list-item-checkbox"))) {
                event.preventDefault();
                event.stopImmediatePropagation();
            }
        };
        for (const name of ['click', 'pointerdown', 'mousedown', 'change']) {
            target.addEventListener(name, blockTask, { capture: true, signal: this.controller.signal });
        }
        preview.addEventListener('click', event => {
            const line = locateSource(view, event);
            if (line !== undefined)
                markSourceLine(source, line);
        }, { signal: this.controller.signal });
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
    private resize(width: number) {
        this.width = clampWidth(width);
        this.root.style.setProperty('--dv-width', this.width + '%');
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
            if (rect.width)
                this.resize((event.clientX - rect.left) * 100 / rect.width);
        };
        bar.onpointerup = finish;
        bar.onpointercancel = finish;
        bar.onlostpointercapture = finish;
        bar.win.addEventListener('blur', finish, { signal: this.controller.signal });
        bar.ondblclick = () => this.setWidth(50);
        bar.onkeydown = event => {
            const step = event.shiftKey ? 10 : 2;
            switch (event.key) {
                case 'ArrowLeft':
                    this.setWidth(this.width - step);
                    break;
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
    schedule() {
        this.root.win.clearTimeout(this.timer);
        this.timer = this.root.win.setTimeout(() => this.render(false), this.options.delay);
    }
    updateTitle() {
        this.target.style.setProperty('--dv-title', JSON.stringify(this.view.file?.basename ?? ''));
    }
    render(fresh: boolean) {
        if (fresh)
            this.updateTitle();
        if (this.view.getMode() !== 'source' || !this.root.isShown())
            return;
        const text = this.view.editor.getValue();
        if (fresh || text !== this.view.previewMode.get()) {
            this.view.previewMode.set(text, fresh);
        }
        this.link.followEditor();
    }
    close() {
        this.root.win.clearTimeout(this.timer);
        this.controller.abort();
        this.observer.disconnect();
        this.restorePreview();
        this.clearProperties?.();
        this.link.close();
        this.root.classList.remove('dv-split', 'is-dragging');
        this.root.style.removeProperty('--dv-width');
        this.source.classList.remove('dv-editor');
        this.target.classList.remove('dv-preview');
        this.target.style.removeProperty('--dv-title');
        this.divider.remove();
    }
}
