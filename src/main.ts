import { App, getLanguage, MarkdownView, Notice, Plugin, PluginSettingTab, type SettingDefinitionItem, type WorkspaceLeaf } from 'obsidian';
import { messagesFor } from './i18n';
import { trackSection } from './locate';
import { locatedLine } from './marker';
import { isMode, modes, parseOptions } from './options';
import { NoteTab, type TabState } from './tab';
const sessionKey = 'dual-view:tabs';
const leafKey = (leaf: WorkspaceLeaf) => 'id' in leaf && typeof leaf.id === 'string' ? leaf.id : undefined;
const validTab = (item: unknown): item is TabState => {
    if (!item || typeof item !== 'object')
        return false;
    if (!('mode' in item) || !isMode(item.mode))
        return false;
    if (!('width' in item) || typeof item.width !== 'number' || item.width < 20 || item.width > 80)
        return false;
    if (!('initial' in item) || !item.initial || typeof item.initial !== 'object')
        return false;
    const initial = item.initial;
    return 'source' in initial && typeof initial.source === 'boolean'
        && 'mode' in initial && (initial.mode === 'source' || initial.mode === 'preview');
};
export default class DualView extends Plugin {
    options = parseOptions(null);
    messages = messagesFor(getLanguage());
    private tabs = new Map<MarkdownView, NoteTab>();
    private sessions = new Map<WorkspaceLeaf, TabState>();
    private pending = Promise.resolve();
    private stopped = false;
    private quitting = false;
    async onload() {
        this.stopped = false;
        this.quitting = false;
        this.options = parseOptions(await this.loadData());
        if (this.stopped)
            return;
        this.registerEditorExtension(locatedLine);
        this.registerMarkdownPostProcessor(trackSection);
        const preferences = new Preferences(this.app, this);
        this.addSettingTab(preferences);
        this.registerModeCommands();
        const root = activeDocument.documentElement;
        const languageObserver = new MutationObserver(() => {
            const messages = messagesFor(root.lang || getLanguage());
            if (this.stopped || messages === this.messages)
                return;
            this.messages = messages;
            for (const mode of modes)
                this.removeCommand('switch-' + mode);
            this.registerModeCommands();
            for (const tab of this.tabs.values())
                tab.localize(messages);
            preferences.update();
        });
        languageObserver.observe(root, { attributes: true, attributeFilter: ['lang'] });
        this.register(() => languageObserver.disconnect());
        const space = this.app.workspace;
        this.registerEvent(space.on('quit', () => { this.quitting = true; }));
        space.onLayoutReady(() => {
            if (this.stopped)
                return;
            const previous: unknown = this.app.loadLocalStorage(sessionKey);
            if (previous && typeof previous === 'object') {
                for (const [id, state] of Object.entries(previous)) {
                    const leaf = space.getLeafById(id);
                    if (leaf && validTab(state))
                        this.sessions.set(leaf, state);
                }
            }
            this.registerEvent(this.app.vault.on('rename', file => {
                for (const tab of this.tabs.values()) {
                    if (file === tab.file)
                        tab.updateTitle();
                }
            }));
            this.registerEvent(space.on('layout-change', this.collect));
            this.registerEvent(space.on('file-open', this.collect));
            this.registerEvent(space.on('active-leaf-change', () => {
                this.collect();
                const view = space.getActiveViewOfType(MarkdownView);
                if (view)
                    this.tabs.get(view)?.refresh();
            }));
            this.registerEvent(space.on('editor-change', (_, view) => {
                if (view instanceof MarkdownView)
                    this.tabs.get(view)?.edited();
            }));
            this.collect();
        });
    }
    private registerModeCommands() {
        for (const mode of modes) {
            this.addCommand({
                id: 'switch-' + mode, name: this.messages.commands[mode],
                checkCallback: checking => {
                    const active = this.app.workspace.getActiveViewOfType(MarkdownView);
                    const tab = active && this.tabs.get(active);
                    if (!tab)
                        return false;
                    if (!checking)
                        tab.select(mode);
                    return true;
                },
            });
        }
    }
    private collect = () => {
        if (this.stopped || this.quitting)
            return;
        const workspace = this.app.workspace;
        const visible = new Set<MarkdownView>();
        let changed = false;
        const leaves = new Set(workspace.getLeavesOfType('markdown'));
        for (const leaf of this.sessions.keys()) {
            if (!leaves.has(leaf)) {
                this.sessions.delete(leaf);
                changed = true;
            }
        }
        for (const leaf of leaves) {
            const view = leaf.view;
            if (!(view instanceof MarkdownView) || !view.file)
                continue;
            if (leaf.getRoot() === workspace.leftSplit || leaf.getRoot() === workspace.rightSplit)
                continue;
            visible.add(view);
        }
        for (const [view, tab] of this.tabs) {
            if (visible.has(view) && tab.file === view.file)
                continue;
            this.tabs.delete(view);
            if (!visible.has(view)) {
                if (this.sessions.delete(view.leaf))
                    changed = true;
                tab.close(true);
            }
            else {
                const state = this.sessions.get(view.leaf);
                if (state) {
                    state.mode = this.options.mode;
                    state.width = this.options.width;
                }
                tab.close();
            }
        }
        if (changed)
            this.saveSession();
        for (const view of visible) {
            if (this.tabs.has(view))
                continue;
            const state: TabState = this.sessions.get(view.leaf) ?? {
                mode: this.options.mode,
                width: this.options.width,
                initial: { mode: view.getMode(), source: view.getState().source === true },
            };
            this.sessions.set(view.leaf, state);
            const tab = new NoteTab(view, this.options, this.save, state, this.saveSession, this.messages);
            this.tabs.set(view, tab);
            tab.start();
        }
    };
    private saveSession = () => {
        const record: Record<string, TabState> = {};
        for (const [leaf, state] of this.sessions) {
            const id = leafKey(leaf);
            if (id)
                record[id] = state;
        }
        this.app.saveLocalStorage(sessionKey, record);
    };
    save = () => {
        const next = { ...this.options };
        this.pending = this.pending.then(() => this.saveData(next)).catch(() => {
            new Notice(this.messages.saveFailed);
        });
    };
    resetWidths() {
        this.options.width = 50;
        for (const state of this.sessions.values())
            state.width = 50;
        for (const tab of this.tabs.values())
            tab.resetWidth();
        this.saveSession();
        this.save();
    }
    onunload() {
        this.stopped = true;
        for (const tab of this.tabs.values())
            tab.close(!this.quitting);
        this.tabs.clear();
        this.sessions.clear();
        if (!this.quitting)
            this.app.saveLocalStorage(sessionKey, null);
    }
}
class Preferences extends PluginSettingTab {
    constructor(app: App, private plugin: DualView) { super(app, plugin); }
    getSettingDefinitions(): SettingDefinitionItem[] {
        const { messages } = this.plugin;
        return [
            { name: messages.defaultView, desc: messages.defaultDesc,
                control: { type: 'dropdown', key: 'mode', options: messages.modes } },
            { name: messages.remember, desc: messages.rememberDesc,
                control: { type: 'toggle', key: 'remember' } },
            { name: messages.sync, desc: messages.syncDesc,
                control: { type: 'toggle', key: 'sync' } },
            { name: messages.delay, desc: messages.delayDesc,
                control: { type: 'slider', key: 'delay', min: 0, max: 500, step: 10 } },
            { name: messages.divider, desc: messages.dividerDesc,
                render: setting => {
                    setting.addButton(button => button.setButtonText(messages.reset).onClick(() => this.plugin.resetWidths()));
                } },
        ];
    }
    getControlValue(key: string): unknown {
        if (key === 'mode' || key === 'remember' || key === 'sync' || key === 'delay') {
            return this.plugin.options[key];
        }
    }
    setControlValue(key: string, value: unknown) {
        const { options, save } = this.plugin;
        if (key === 'mode' && isMode(value))
            options.mode = value;
        else if ((key === 'sync' || key === 'remember') && typeof value === 'boolean')
            options[key] = value;
        else if (key === 'delay' && typeof value === 'number' && Number.isFinite(value)) {
            options.delay = Math.min(500, Math.max(0, Math.round(value)));
        }
        else
            return;
        save();
    }
}
