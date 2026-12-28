import { MarkdownView, Notice } from 'obsidian';
import type { Messages } from './i18n';
import { markSourceLine } from './marker';
import { modes, type Mode, type Options } from './options';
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
    constructor(readonly view: MarkdownView, private options: Options, private save: () => void, private state: TabState, private rememberTab: () => void, private messages: Messages) {
        this.file = view.file;
        this.requested = state.mode;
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
                if (this.valid())
                    place();
            });
        });
        if (header)
            this.headerSize.observe(header);
        this.observer = new MutationObserver(() => {
            if (!this.valid() || this.switching)
                return;
            if (view.getMode() === 'preview' && this.applied !== 'read') {
                this.requested = 'read';
                this.show('read');
            }
            else if (view.getMode() === 'source' && this.applied === 'read') {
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
    private valid() {
        return !this.closed && this.view.leaf.view === this.view && this.file === this.view.file;
    }
    select(mode: Mode) {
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
                this.state.width = this.options.width = width;
                this.rememberTab();
                this.save();
            }, this.state.width, this.messages);
        }
        else if (mode !== 'dual') {
            this.split?.close();
            this.split = undefined;
        }
        this.applied = this.state.mode = mode;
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
                const mode = this.requested;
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
                if (this.requested !== mode)
                    continue;
                this.show(mode);
                return;
            }
        }
        catch (error) {
            if (!this.valid())
                return;
            this.show(this.view.getMode() === 'preview' ? 'read' : 'edit');
            new Notice(this.messages.switchFailed);
            console.error('Dual View', error);
        }
        finally {
            this.switching = false;
        }
    }
    refresh() { this.split?.render(false); }
    edited() { this.split?.schedule(); }
    updateTitle() { this.split?.updateTitle(); }
    resetWidth() {
        this.split?.setWidth(50, false);
    }
    close(restore = false) {
        const current = this.valid();
        this.closed = true;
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
