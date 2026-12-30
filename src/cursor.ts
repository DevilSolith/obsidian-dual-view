import type { MarkdownView } from 'obsidian';
import type { ViewUpdate } from '@codemirror/view';
import type { Options } from './options';
import { previewAt } from './locate';
export const cursorUpdates = new WeakMap<HTMLElement, (update: ViewUpdate) => void>();
export const bindCursor = (view: MarkdownView, source: HTMLElement, preview: HTMLElement, options: Options, refresh?: {
    pending: () => boolean;
    changed: (update: ViewUpdate) => void;
}) => {
    const editor = source.querySelector<HTMLElement>('.cm-editor');
    const sizer = preview.querySelector<HTMLElement>(':scope > .markdown-preview-sizer');
    const file = view.file;
    const win = source.win;
    let marked: HTMLElement | undefined;
    let frame = 0;
    let typing = false;
    const key = 'dual-view-match';
    const api = preview.ownerDocument.defaultView;
    let ranges: Range[] = [];
    const clearRanges = () => {
        const group = api?.CSS.highlights?.get(key);
        if (group) {
            for (const range of ranges)
                group.delete(range);
            if (!group.size)
                api?.CSS.highlights.delete(key);
        }
        ranges = [];
    };
    const highlightMatches = (node: HTMLElement) => {
        if (!api?.Highlight || !api.CSS.highlights)
            return;
        const value = view.editor.getSelection();
        if (!value || value.length > 512 || value.includes('\n'))
            return;
        const text = preview.ownerDocument.createTreeWalker(node, 4);
        const group = api.CSS.highlights.get(key) ?? new api.Highlight();
        let current: Node | null;
        while ((current = text.nextNode()) && ranges.length < 80) {
            const s = current.textContent ?? '';
            let index = s.indexOf(value);
            while (index >= 0 && ranges.length < 80) {
                const range = preview.ownerDocument.createRange();
                range.setStart(current, index);
                range.setEnd(current, index + value.length);
                group.add(range);
                ranges.push(range);
                index = s.indexOf(value, index + value.length);
            }
        }
        if (ranges.length)
            api.CSS.highlights.set(key, group);
    };
    const active = () => view.getMode() === 'source' && view.file === file && source.isShown();
    const updateHighlight = () => {
        const enabled = options.highlight && active();
        if (enabled && refresh?.pending())
            return;
        const line = enabled ? view.editor.getCursor().line : -1;
        const target = line >= 0 ? previewAt(view, preview, line, marked) : undefined;
        clearRanges();
        if (target)
            highlightMatches(target);
        if (target !== marked) {
            marked?.classList.remove('dv-current');
            marked = target;
            marked?.classList.add('dv-current');
        }
    };
    const update = () => {
        frame = 0;
        updateHighlight();
        if (typing && options.typewriter && active() && view.editor.hasFocus()) {
            const pos = view.editor.getCursor();
            view.editor.scrollIntoView({ from: pos, to: pos }, true);
        }
        typing = false;
    };
    const schedule = () => {
        if (!frame)
            frame = win.requestAnimationFrame(update);
    };
    const moved = (update: ViewUpdate) => {
        if (update.docChanged)
            refresh?.changed(update);
        typing = true;
        schedule();
    };
    if (editor)
        cursorUpdates.set(editor, moved);
    const observer = new MutationObserver(() => {
        if (!marked || preview.contains(marked))
            return schedule();
        updateHighlight();
        if (!marked)
            schedule();
    });
    if (sizer)
        observer.observe(sizer, { childList: true });
    schedule();
    return {
        schedule,
        close: () => {
            if (editor)
                cursorUpdates.delete(editor);
            win.cancelAnimationFrame(frame);
            observer.disconnect();
            clearRanges();
            marked?.classList.remove('dv-current');
        },
    };
};
