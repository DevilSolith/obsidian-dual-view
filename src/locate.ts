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
export const locateSource = (view: MarkdownView, event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0 || event.detail > 1 ||
        event.shiftKey || event.metaKey || event.ctrlKey || event.altKey)
        return;
    const target = event.target;
    if (!(target instanceof HTMLElement) || target.closest(interactive))
        return;
    const preview = view.previewMode.containerEl;
    const selection = target.ownerDocument.getSelection();
    if (selection && !selection.isCollapsed && selection.containsNode(preview, true))
        return;
    let block: HTMLElement | null = target;
    while (block && block !== preview && !sections.has(block))
        block = block.parentElement;
    if (!block || block === preview || !preview.contains(block))
        return;
    const context = sections.get(block);
    if (!context || context.sourcePath !== view.file?.path || view.getMode() !== 'source')
        return;
    const info = context.getSectionInfo(block);
    const editor = view.editor;
    if (!info || info.text !== editor.getValue())
        return;
    let line = info.lineStart;
    if (info.lineEnd > line) {
        const candidate = sourceLine(block, target, event, view, line);
        if (Number.isInteger(candidate) && candidate >= line && candidate <= info.lineEnd)
            line = candidate;
    }
    if (line < 0 || line >= editor.lineCount())
        return;
    const pos = { line, ch: 0 };
    editor.setCursor(pos);
    editor.scrollIntoView({ from: pos, to: pos });
    editor.focus();
    return line;
};
