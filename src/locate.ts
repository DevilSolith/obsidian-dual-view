import type { MarkdownPostProcessorContext, MarkdownView } from 'obsidian';
const sections = new WeakMap<HTMLElement, MarkdownPostProcessorContext>();
export const trackSection = (element: HTMLElement, context: MarkdownPostProcessorContext) => {
    sections.set(element, context);
};
const interactive = [
    'a', 'button', 'input', 'label', 'select', 'textarea', 'summary', 'audio', 'video',
    '[contenteditable="true"]', '[role="button"]', '[role="link"]', '.clickable-icon',
    '.collapse-indicator', '.callout.is-collapsible .callout-title', '.internal-embed',
    '.mod-header', '.mod-footer', '.mod-frontmatter', '.footnotes',
].join(',');
const lineOffset = (root: HTMLElement, event: MouseEvent) => {
    const doc = root.ownerDocument;
    const point = doc.caretPositionFromPoint?.(event.clientX, event.clientY);
    if (!point || !root.contains(point.offsetNode))
        return 0;
    const range = doc.createRange();
    range.selectNodeContents(root);
    range.setEnd(point.offsetNode, point.offset);
    return range.toString().split('\n').length - 1;
};
const sourceLine = (section: HTMLElement, target: HTMLElement, event: MouseEvent, view: MarkdownView, start: number) => {
    const item = target.closest<HTMLElement>('li[data-line]');
    if (item)
        return start + Number(item.dataset.line) + lineOffset(item, event);
    const row = target.closest('tr');
    if (row && section.classList.contains('el-table')) {
        return start + row.rowIndex + (row.rowIndex > 0 ? 1 : 0);
    }
    const code = target.closest<HTMLElement>('pre > code');
    if (code) {
        const fenced = /^\s*(?:`{3,}|~{3,})/.test(view.editor.getLine(start));
        return start + (fenced ? 1 : 0) + lineOffset(code, event);
    }
    const paragraph = target.closest('p');
    if (!paragraph)
        return start;
    const group = paragraph.closest('blockquote, .callout-content');
    if (!group)
        return start + lineOffset(paragraph, event);
    let line = group.matches('.callout-content') ? start + 1 : start;
    for (const p of group.querySelectorAll('p')) {
        if (p === paragraph)
            break;
        line += p.textContent.split('\n').length;
        while (line < view.editor.lineCount() && /^\s*(?:>\s*)*$/.test(view.editor.getLine(line)))
            line++;
    }
    return line + lineOffset(paragraph, event);
};
export type TaskBatch = {
    before?: string;
    after?: string;
};
const sectionFor = (view: MarkdownView, target: HTMLElement, batch?: TaskBatch) => {
    const preview = view.previewMode.containerEl;
    if (view.getMode() !== 'source' || !preview.contains(target))
        return;
    let block: HTMLElement | null = target;
    while (block && block !== preview && !sections.has(block))
        block = block.parentElement;
    if (!block || block === preview)
        return;
    const context = sections.get(block);
    if (!context || context.sourcePath !== view.file?.path)
        return;
    const info = context.getSectionInfo(block);
    if (!info)
        return;
    const current = view.editor.getValue();
    if (info.text !== current && !(batch && batch.before === info.text && batch.after === current))
        return;
    return { block, info };
};
export const columnAt = (raw: string, nodeText: string, offset: number) => {
    const before = nodeText.slice(0, offset);
    const start = before.lastIndexOf('\n') + 1;
    const end = nodeText.indexOf('\n', offset);
    const part = nodeText.slice(start, end < 0 ? undefined : end);
    if (!part || offset > nodeText.length)
        return 0;
    const index = raw.indexOf(part);
    return index >= 0 && index === raw.lastIndexOf(part) ? index + offset - start : 0;
};
export const locateSource = (view: MarkdownView, event: MouseEvent) => {
    const precise = event.type === 'dblclick';
    if (event.defaultPrevented || event.button !== 0 || (!precise && event.detail > 1) ||
        event.shiftKey || event.metaKey || event.ctrlKey || event.altKey)
        return;
    const target = event.target;
    const preview = view.previewMode.containerEl;
    const win = preview.ownerDocument.defaultView;
    if (!win || !(target instanceof win.HTMLElement) || target.closest(interactive))
        return;
    const selection = target.ownerDocument.getSelection();
    if (!precise && selection && !selection.isCollapsed && selection.containsNode(preview, true))
        return;
    const section = sectionFor(view, target);
    if (!section)
        return;
    const { block, info } = section;
    const editor = view.editor;
    let line = info.lineStart;
    if (info.lineEnd > line) {
        const candidate = sourceLine(block, target, event, view, line);
        if (Number.isInteger(candidate) && candidate >= line && candidate <= info.lineEnd)
            line = candidate;
    }
    if (line < 0 || line >= editor.lineCount())
        return;
    const pos = { line, ch: 0 };
    if (precise) {
        const point = target.ownerDocument.caretPositionFromPoint?.(event.clientX, event.clientY);
        if (point && point.offsetNode.nodeType === 3 && target.contains(point.offsetNode)) {
            pos.ch = columnAt(editor.getLine(line), point.offsetNode.textContent ?? '', point.offset);
        }
        event.preventDefault();
        event.stopPropagation();
        if (selection?.anchorNode && preview.contains(selection.anchorNode))
            selection.removeAllRanges();
    }
    editor.setCursor(pos);
    editor.scrollIntoView({ from: pos, to: pos });
    editor.focus();
    return line;
};
export const previewWrites = new WeakSet<HTMLElement>();
export const editFromPreview = (view: MarkdownView, line: number, from: number, to: number, replacement: string) => {
    const dom = view.contentEl?.querySelector<HTMLElement>('.markdown-source-view .cm-editor');
    if (dom)
        previewWrites.add(dom);
    try {
        view.editor.replaceRange(replacement, { line, ch: from }, { line, ch: to });
    }
    finally {
        if (dom)
            previewWrites.delete(dom);
    }
};
export const toggleTask = (view: MarkdownView, input: HTMLInputElement, batch?: TaskBatch) => {
    if (input.disabled || input.closest('.internal-embed,.mod-header,.metadata-container,pre,code,.callout'))
        return false;
    const item = input.closest<HTMLElement>('li.task-list-item[data-line]');
    if (!item || !/^\d+$/.test(item.dataset.line ?? '') || input.dataset.line !== item.dataset.line)
        return false;
    const section = sectionFor(view, item, batch);
    if (!section)
        return false;
    const { info } = section;
    const line = info.lineStart + Number(item.dataset.line);
    const editor = view.editor;
    if (line > info.lineEnd || line < 0 || line >= editor.lineCount())
        return false;
    const raw = editor.getLine(line);
    const match = /^((?:[ \t]*>[ \t]*)*[ \t]*(?:[-+*]|\d+[.)])[ \t]+\[)([ xX])\](?=[ \t]|$)/.exec(raw);
    if (!match || (item.dataset.task ?? '').trim().toLowerCase() !== match[2].trim().toLowerCase())
        return false;
    const ch = match[1].length;
    const replacement = match[2] === ' ' ? 'x' : ' ';
    const file = view.file;
    const previous = batch ? editor.getValue() : '';
    const offset = batch ? editor.posToOffset({ line, ch }) : 0;
    editFromPreview(view, line, ch, ch + 1, replacement);
    if (editor.getLine(line) !== raw.slice(0, ch) + replacement + raw.slice(ch + 1))
        return false;
    if (batch) {
        const expected = previous.slice(0, offset) + replacement + previous.slice(offset + 1);
        if (editor.getValue() === expected) {
            batch.before = info.text;
            batch.after = expected;
        }
    }
    item.dataset.task = replacement.trim();
    queueMicrotask(() => {
        if (view.file !== file || line >= editor.lineCount() || !item.contains(input) || !view.previewMode.containerEl.contains(item) || view.getMode() !== 'source' ||
            editor.getLine(line)?.[ch] !== replacement)
            return;
        input.checked = replacement === 'x';
        item.classList.toggle('is-checked', input.checked);
    });
    return true;
};
export const previewAt = (view: MarkdownView, preview: HTMLElement, line: number, marked?: HTMLElement) => {
    const sizer = preview.querySelector<HTMLElement>(':scope > .markdown-preview-sizer');
    if (!sizer || view.getMode() !== 'source')
        return;
    const text = view.editor.getValue();
    for (const block of Array.from(sizer.children)) {
        const context = sections.get(block as HTMLElement);
        if (!context || context.sourcePath !== view.file?.path)
            continue;
        const info = context.getSectionInfo(block as HTMLElement);
        if (!info || info.lineStart > line || info.lineEnd < line)
            continue;
        const delta = line - info.lineStart;
        const row = block.classList.contains('el-table') ? block.querySelectorAll('tr')[delta > 0 ? delta - 1 : 0] : undefined;
        const target = row ?? block.querySelector<HTMLElement>('li[data-line="' + delta + '"]') ?? block as HTMLElement;
        if (info.text === text || target === marked)
            return target;
    }
};
export const selectSource = (view: MarkdownView) => {
    const preview = view.previewMode.containerEl;
    const selection = preview.ownerDocument.getSelection();
    if (!selection?.rangeCount || selection.isCollapsed || !selection.anchorNode || !selection.focusNode)
        return false;
    const target = selection.anchorNode.parentElement;
    if (!target || target.closest(interactive))
        return false;
    const section = sectionFor(view, target);
    if (!section || !section.block.contains(selection.focusNode))
        return false;
    const text = selection.toString();
    if (!text.trim() || text.includes('\n'))
        return false;
    let found: {
        line: number;
        ch: number;
    } | undefined;
    for (let line = section.info.lineStart; line <= section.info.lineEnd; line++) {
        const raw = view.editor.getLine(line);
        const ch = raw.indexOf(text);
        if (ch < 0)
            continue;
        if (found || raw.lastIndexOf(text) !== ch)
            return false;
        found = { line, ch };
    }
    if (!found)
        return false;
    view.editor.setSelection(found, { line: found.line, ch: found.ch + text.length });
    return true;
};
export const imageSource = (view: MarkdownView, image: HTMLImageElement) => {
    if (image.closest('a, button, .markdown-embed, .mod-header, .metadata-container, .internal-embed:not(.image-embed)'))
        return;
    const section = sectionFor(view, image);
    if (!section || section.block.querySelectorAll('img').length !== 1)
        return;
    const { lineStart: line, lineEnd } = section.info;
    if (line !== lineEnd)
        return;
    const raw = view.editor.getLine(line);
    const match = /^(\s*!\[\[[^\[\]|]+|\s*!\[[^\[\]|]*)(?:\|(\d+))?(\]\]\s*|\]\([^()]+\)\s*)$/.exec(raw);
    if (!match || match[1].trimStart().startsWith('![[') !== match[3].startsWith(']]'))
        return;
    return { line, raw, prefix: match[1], suffix: match[3] };
};
