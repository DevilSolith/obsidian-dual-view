import { MarkdownView, Notice } from 'obsidian';
import type { Messages } from './i18n';
import { markSourceLine } from './marker';
import { modes, type Mode, type Options, type NoteLayout } from './options';
import { finishPropertyEdit } from './properties';
import { Split } from './split';
export interface TabState {
    mode: Mode;
    width: number;
    initial: {
        mode: 'source' | 'preview';
        source: boolean;
    };
}
export class NoteTab {
    readonly file;
    private readonly toolbar: HTMLElement;
    private readonly observer: MutationObserver;
    private readonly headerSize: ResizeObserver;
    private headerFrame = 0;
    private readonly buttons = new Map<Mode, HTMLButtonElement>();
    private split?: Split;
    private switching = false;
    private closed = false;
    private requested: Mode;
    private applied?: Mode;
    private manualMode = false;
    private manualWidth = false;
    private forceSplit = false;
    private scrollFrame = 0;
    private restoreLine?: number;
    private readonly dispose = new AbortController();
    private lastLine?: number;
    constructor(readonly view: MarkdownView, private options: Options, private save: () => void, private state: TabState, private rememberTab: () => void, private messages: Messages, private storeLayout: (layout: NoteLayout, modeChanged: boolean, widthChanged: boolean) => void, private sync?: boolean, line?: number) {
        this.file = view.file;
        this.requested = state.mode;
        this.restoreLine = this.lastLine = line;
        view.contentEl.addEventListener('scroll', event => {
            if (!this.options.byNote || this.scrollFrame || !this.valid() || this.restoreLine !== undefined)
                return;
            const el = event.target;
            const win = view.contentEl.ownerDocument.defaultView;
            if (!win || !(el instanceof win.HTMLElement) || !el.matches('.cm-scroller, .markdown-preview-view'))
                return;
            if (el.closest('.internal-embed, .markdown-embed'))
                return;
            const owner = el.matches('.cm-scroller') ? view.contentEl.querySelector(':scope > .markdown-source-view .cm-scroller')
                : view.previewMode.containerEl.querySelector(':scope > .markdown-preview-view');
            if (owner !== el)
                return;
            this.scrollFrame = view.contentEl.win.requestAnimationFrame(() => {
                this.scrollFrame = 0;
                if (!this.valid() || !this.options.byNote)
                    return;
                const mode = el.matches('.cm-scroller') ? view.currentMode : view.previewMode;
                const n = mode.getScroll();
                if (Number.isFinite(n) && n >= 0)
                    this.lastLine = n;
            });
        }, { signal: this.dispose.signal, capture: true });
        const root = view.containerEl;
        const header = root.querySelector<HTMLElement>(':scope > .view-header');
        const actions = header?.querySelector<HTMLElement>('.view-actions');
        this.toolbar = root.createDiv({ cls: 'dv-modes', attr: { role: 'group', 'aria-label': messages.group } });
        for (const key of modes) {
            const button = this.toolbar.createEl('button', { text: messages.modes[key], cls: 'dv-mode' });
            button.type = 'button';
            button.onclick = () => this.select(key);
            this.buttons.set(key, button);
        }
        const place = () => {
            const fallback = !actions || !header?.offsetHeight;
            const parent = fallback ? root : actions;
            this.toolbar.classList.toggle('dv-standalone', fallback);
            if (this.toolbar.parentElement !== parent || (fallback && this.toolbar.nextSibling !== view.contentEl)) {
                parent.insertBefore(this.toolbar, fallback ? view.contentEl : parent.firstChild);
            }
        };
        place();
        this.headerSize = new ResizeObserver(() => {
            if (this.headerFrame || this.closed)
                return;
            this.headerFrame = root.win.requestAnimationFrame(() => {
                this.headerFrame = 0;
                if (!this.valid())
                    return;
                place();
                this.adapt();
            });
        });
        if (header)
            this.headerSize.observe(header);
        this.headerSize.observe(view.contentEl);
        this.observer = new MutationObserver(() => {
            if (!this.valid() || this.switching)
                return;
            if (view.getMode() === 'preview' && this.applied !== 'read') {
                this.manualMode = true;
                this.requested = 'read';
                this.show('read');
            }
            else if (view.getMode() === 'source' && this.applied === 'read') {
                this.manualMode = true;
                this.requested = 'edit';
                void this.apply();
            }
        });
        this.observer.observe(root, { attributes: true, attributeFilter: ['data-mode'] });
    }
    localize(messages: Messages) {
        this.messages = messages;
        this.toolbar.setAttribute('aria-label', messages.group);
        for (const [mode, button] of this.buttons)
            button.textContent = messages.modes[mode];
        this.split?.localize(messages);
    }
    start() { void this.apply(); }
    private narrow() {
        const width = this.view.contentEl.clientWidth;
        return this.options.collapse && !this.options.stacked && width > 0 && width < this.options.threshold;
    }
    private effectiveMode(): Mode {
        return this.requested === 'dual' && this.narrow() && !this.forceSplit ? 'edit' : this.requested;
    }
    private adapt() {
        if (!this.view.contentEl.clientWidth)
            return;
        if (!this.narrow())
            this.forceSplit = false;
        if (this.effectiveMode() !== this.applied)
            void this.apply();
        else
            this.restorePosition();
    }
    private restorePosition() {
        if (this.restoreLine === undefined || !this.view.contentEl.isShown() || !this.options.byNote)
            return;
        const line = Math.min(this.view.editor.lineCount() - 1, this.restoreLine);
        this.restoreLine = undefined;
        this.view.currentMode.applyScroll(line);
        this.split?.render(false);
    }
    configure(resetRatio = false) {
        if (resetRatio) {
            this.manualWidth = true;
            this.state.width = this.options.width;
            this.split?.setWidth(this.state.width, false);
            this.rememberTab();
        }
        this.split?.configure();
        this.adapt();
    }
    rememberLayout() {
        if (this.options.byNote && this.file) {
            this.storeLayout({ mode: this.state.mode, width: this.state.width, line: this.lastLine }, this.manualMode, this.manualWidth);
        }
    }
    toggleSingle() { this.select(this.applied === 'dual' ? 'edit' : 'dual'); }
    revealCursor(checking: boolean) {
        if (!this.valid() || !this.split || this.switching)
            return false;
        return this.split.revealCursor(checking);
    }
    private valid() {
        return !this.closed && this.view.leaf.view === this.view && this.file === this.view.file;
    }
    select(mode: Mode) {
        this.manualMode = true;
        this.forceSplit = mode === 'dual' && this.narrow();
        this.requested = mode;
        if (this.options.remember && this.options.mode !== mode) {
            this.options.mode = mode;
            this.save();
        }
        void this.apply();
    }
    private show(mode: Mode) {
        if (mode === 'dual' && !this.split) {
            this.split = new Split(this.view, this.options, width => {
                this.manualWidth = true;
                this.state.width = this.options.width = width;
                this.rememberTab();
                this.save();
            }, this.state.width, this.messages, this.sync);
        }
        else if (mode !== 'dual') {
            this.split?.close();
            this.split = undefined;
        }
        this.applied = mode;
        this.state.mode = this.requested;
        this.restorePosition();
        this.rememberTab();
        for (const [key, button] of this.buttons) {
            button.setAttribute('aria-pressed', String(key === mode));
        }
    }
    private async apply() {
        if (this.switching)
            return;
        this.switching = true;
        try {
            while (this.valid()) {
                const mode = this.effectiveMode();
                const state = this.view.getState();
                const nativeMode = mode === 'read' ? 'preview' : 'source';
                const source = mode === 'dual' ? true : this.state.initial.source;
                if (state.mode !== nativeMode || (mode !== 'read' && state.source !== source)) {
                    finishPropertyEdit(this.view.contentEl);
                    if (!this.valid())
                        return;
                    this.split?.close();
                    this.split = undefined;
                    await this.view.setState({ ...state, mode: nativeMode, source }, { history: false });
                }
                if (!this.valid())
                    return;
                if (this.effectiveMode() !== mode)
                    continue;
                this.show(mode);
                return;
            }
        }
        catch (error) {
            if (!this.valid())
                return;
            this.requested = this.view.getMode() === 'preview' ? 'read' : 'edit';
            this.show(this.requested);
            new Notice(this.messages.switchFailed);
            console.error('Dual View', error);
        }
        finally {
            this.switching = false;
        }
    }
    refresh() { this.adapt(); this.split?.render(false); }
    edited() { this.split?.schedule(); }
    updateTitle() { this.split?.updateTitle(); }
    resetWidth() {
        this.manualWidth = true;
        this.split?.setWidth(50, false);
    }
    close(restore = false) {
        const current = this.valid();
        this.rememberLayout();
        this.closed = true;
        this.dispose.abort();
        this.view.containerEl.win.cancelAnimationFrame(this.scrollFrame);
        this.observer.disconnect();
        this.headerSize.disconnect();
        this.toolbar.win.cancelAnimationFrame(this.headerFrame);
        const source = this.view.contentEl.querySelector<HTMLElement>(':scope > .markdown-source-view');
        if (source)
            markSourceLine(source, null);
        this.split?.close();
        this.toolbar.remove();
        if (restore && current) {
            const state = this.view.getState();
            if (state.mode !== this.state.initial.mode || state.source !== this.state.initial.source) {
                void this.view.setState({ ...state, ...this.state.initial }, { history: false });
            }
        }
    }
}
