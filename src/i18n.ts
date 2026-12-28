import type { Mode } from './options';
const english = {
    modes: { edit: 'Edit', dual: 'Split', read: 'Preview' } satisfies Record<Mode, string>,
    commands: {
        edit: 'Switch to editing view',
        dual: 'Show editor and preview side by side',
        read: 'Switch to reading view',
    } satisfies Record<Mode, string>,
    group: 'Note view',
    width: 'Editor width',
    drag: 'Drag to resize. Double-click for equal widths.',
    unsupported: 'This editor layout does not support split view.',
    switchFailed: 'Dual View could not switch modes. The native view is still available.',
    saveFailed: 'Dual View could not save your settings. Changes apply to this session only.',
    defaultView: 'Default view',
    defaultDesc: 'Choose how Markdown notes open.',
    remember: 'Remember the last view',
    rememberDesc: 'Use the view selected in the toolbar for notes you open next.',
    sync: 'Sync scrolling',
    syncDesc: 'Scroll either pane to show the corresponding Markdown line in the other.',
    delay: 'Preview delay',
    delayDesc: 'Milliseconds to wait after typing. Increase the delay for long notes.',
    divider: 'Pane widths',
    dividerDesc: 'Drag the divider to save the ratio. Double-click it to reset the current tab.',
    reset: 'Reset all to equal widths',
};
export type Messages = typeof english;
const simplified: Messages = {
    modes: { edit: '编辑', dual: '双栏', read: '预览' },
    commands: { edit: '切换到编辑模式', dual: '切换到双栏模式', read: '切换到预览模式' },
    group: '笔记显示模式',
    width: '编辑区宽度',
    drag: '拖动调整宽度，双击恢复等宽',
    unsupported: '当前编辑器布局不支持双栏',
    switchFailed: 'Dual View 无法切换模式，已保留原生视图。',
    saveFailed: 'Dual View 设置保存失败，本次更改只在当前会话生效。',
    defaultView: '打开笔记时',
    defaultDesc: '应用于新打开的 Markdown 笔记。',
    remember: '沿用上次选择的模式',
    rememberDesc: '开启后，顶部按钮的选择将成为之后打开笔记的默认模式。',
    sync: '双向同步滚动',
    syncDesc: '滚动任意一栏时，另一栏跟随到对应的 Markdown 行。',
    delay: '预览更新延迟',
    delayDesc: '停止输入后等待的毫秒数，长笔记可适当调高。',
    divider: '分栏宽度',
    dividerDesc: '拖动分隔线会记住比例，双击只重置当前双栏。',
    reset: '全部恢复等宽',
};
const traditional: Messages = {
    modes: { edit: '編輯', dual: '雙欄', read: '預覽' },
    commands: { edit: '切換至編輯模式', dual: '切換至雙欄模式', read: '切換至預覽模式' },
    group: '筆記顯示模式',
    width: '編輯區寬度',
    drag: '拖曳調整寬度，按兩下恢復等寬',
    unsupported: '目前的編輯器配置不支援雙欄',
    switchFailed: 'Dual View 無法切換模式，已保留原生檢視。',
    saveFailed: 'Dual View 無法儲存設定，這次的變更只在本次使用期間生效。',
    defaultView: '開啟筆記時',
    defaultDesc: '套用至新開啟的 Markdown 筆記。',
    remember: '沿用上次選擇的模式',
    rememberDesc: '開啟後，工具列上選擇的模式會成為之後開啟筆記的預設模式。',
    sync: '雙向同步捲動',
    syncDesc: '捲動任一欄時，另一欄會跟隨到對應的 Markdown 行。',
    delay: '預覽更新延遲',
    delayDesc: '停止輸入後等待的毫秒數，較長的筆記可適度調高。',
    divider: '分欄寬度',
    dividerDesc: '拖曳分隔線會記住比例，按兩下只重設目前的雙欄。',
    reset: '全部恢復等寬',
};
export const messagesFor = (language: string): Messages => {
    const [locale, ...parts] = language.toLowerCase().split(/[-_]/);
    if (locale !== 'zh')
        return english;
    if (parts.includes('hans'))
        return simplified;
    return parts.some(part => ['hant', 'tw', 'hk', 'mo'].includes(part)) ? traditional : simplified;
};
