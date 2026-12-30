import { App, getLanguage, MarkdownView, Notice, Platform, Plugin, PluginSettingTab, type SettingDefinition, type SettingDefinitionItem, type WorkspaceLeaf } from 'obsidian';
import { messagesFor } from './i18n';
import { trackSection } from './locate';
import { locatedLine } from './marker';
import { LayoutHistory, mergeLayout } from './layout';
import { defaults, isExcluded, isMode, modes, noteOverrides, parseOptions, ranges, type Options } from './options';
import { NoteTab, type TabState } from './tab';
const historyKey = 'dual-view:layouts';
const actions = ['reversed', 'stacked', 'sync', 'highlight', 'focus', 'typewriter', 'single'] as const;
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
    private history!: LayoutHistory;
    async onload() {
        this.stopped = false;
        this.quitting = false;
        this.options = parseOptions(await this.loadData());
        if (this.stopped)
            return;
        this.history = new LayoutHistory(this.options.byNote ? this.app.loadLocalStorage(historyKey) : null, value => this.app.saveLocalStorage(historyKey, value));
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
            this.removeCommand('reveal-cursor');
            for (const mode of modes)
                this.removeCommand('switch-' + mode);
            for (const action of actions)
                this.removeCommand('toggle-' + action);
            this.registerModeCommands();
            for (const tab of this.tabs.values())
                tab.localize(messages);
            preferences.update();
        });
        languageObserver.observe(root, { attributes: true, attributeFilter: ['lang'] });
        this.register(() => languageObserver.disconnect());
        const space = this.app.workspace;
        this.registerEvent(space.on('quit', () => {
            this.quitting = true;
            for (const tab of this.tabs.values())
                tab.rememberLayout();
        }));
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
            this.registerEvent(this.app.vault.on('delete', file => this.history.move(file.path)));
            this.registerEvent(this.app.vault.on('rename', (file, oldPath) => {
                this.history.move(oldPath, isExcluded(file.path, this.options.excluded) ? undefined : file.path);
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
        this.addCommand({
            id: 'reveal-cursor', name: this.messages.revealCursor,
            checkCallback: checking => {
                const view = this.app.workspace.getActiveViewOfType(MarkdownView);
                return view ? this.tabs.get(view)?.revealCursor(checking) ?? false : false;
            },
        });
        for (const key of actions) {
            this.addCommand({
                id: 'toggle-' + key, name: this.messages.actions[key],
                checkCallback: checking => {
                    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
                    const tab = view && this.tabs.get(view);
                    if (!tab)
                        return false;
                    if (!checking) {
                        if (key === 'single')
                            tab.toggleSingle();
                        else
                            this.change(key, !this.options[key]);
                    }
                    return true;
                },
            });
        }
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
                tab.close();
                const previous = this.sessions.get(view.leaf);
                if (previous) {
                    previous.mode = this.options.mode;
                    previous.width = this.options.width;
                }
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
            const file = view.file;
            if (!file)
                continue;
            const local = this.options.byNote ? this.history.get(file.path) : undefined;
            const overrides = noteOverrides(this.options.overrides ? this.app.metadataCache.getFileCache(file)?.frontmatter : undefined);
            const excluded = isExcluded(file.path, this.options.excluded);
            state.mode = excluded ? 'edit' : overrides.mode ?? local?.mode ?? state.mode;
            state.width = overrides.width ?? local?.width ?? state.width;
            this.sessions.set(view.leaf, state);
            const tab = new NoteTab(view, this.options, this.save, state, this.saveSession, this.messages, (layout, manualMode, manualWidth) => {
                if (excluded || isExcluded(file.path, this.options.excluded) ||
                    this.app.vault.getAbstractFileByPath(file.path) !== file)
                    return;
                this.history.set(file.path, mergeLayout(layout, this.history.get(file.path), overrides, manualMode, manualWidth));
            }, overrides.sync, local?.line);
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
    change(key: keyof Options, value: unknown) {
        if (key === 'mode' && !isMode(value))
            return;
        if (typeof value !== typeof defaults[key])
            return;
        if (typeof value === 'number' && !Number.isFinite(value))
            return;
        Object.assign(this.options, parseOptions({ ...this.options, [key]: value }));
        if (key === 'byNote' && !this.options.byNote)
            this.history.clear();
        for (const tab of this.tabs.values())
            tab.configure(key === 'width');
        this.save();
    }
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
        const toggle = (key: keyof typeof messages.toggles): SettingDefinition => ({
            name: messages.toggles[key][0], desc: messages.toggles[key][1], control: { type: 'toggle', key },
        });
        const slider = (key: keyof typeof messages.sliders): SettingDefinition => ({
            name: messages.sliders[key][0], desc: messages.sliders[key][1],
            control: { type: 'slider', key, min: ranges[key][0], max: ranges[key][1], step: ranges[key][2] },
        });
        return [
            { name: messages.defaultView, desc: messages.defaultDesc,
                control: { type: 'dropdown', key: 'mode', options: messages.modes } },
            { name: messages.remember, desc: messages.rememberDesc,
                control: { type: 'toggle', key: 'remember' } },
            { type: 'group', id: 'navigation', heading: messages.groups[0], items: [
                    { name: messages.sync, desc: messages.syncDesc(Platform.isMacOS ? 'Option' : 'Alt'), control: { type: 'toggle', key: 'sync' } },
                    toggle('oneWay'),
                    toggle('highlight'), toggle('selection'), toggle('focus'), toggle('typewriter'),
                ] },
            { type: 'group', id: 'layout', heading: messages.groups[1], items: [
                    toggle('stacked'), toggle('reversed'), toggle('collapse'), slider('threshold'), slider('width'),
                    { name: messages.divider, desc: messages.dividerDesc,
                        render: setting => {
                            setting.addButton(button => button.setButtonText(messages.reset).onClick(() => {
                                this.plugin.resetWidths();
                                this.update();
                            }));
                        },
                    },
                ] },
            { type: 'group', id: 'preview', heading: messages.groups[2], items: [
                    slider('font'), slider('spacing'), slider('measure'), toggle('hideProperties'), toggle('shiftResize'),
                    { name: messages.delay, desc: messages.delayDesc,
                        control: { type: 'slider', key: 'delay', min: 0, max: 500, step: 10 } },
                ] },
            { type: 'group', id: 'notes', heading: messages.groups[3], items: [
                    toggle('byNote'), toggle('overrides'),
                    { name: messages.excluded, desc: messages.excludedDesc, control: { type: 'text', key: 'excluded' } },
                ] },
        ];
    }
    getControlValue(key: string): unknown {
        if (Object.hasOwn(defaults, key))
            return this.plugin.options[key as keyof Options];
    }
    setControlValue(key: string, value: unknown) {
        if (Object.hasOwn(defaults, key))
            this.plugin.change(key as keyof Options, value);
    }
}
