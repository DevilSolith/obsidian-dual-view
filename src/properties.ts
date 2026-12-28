import type { MarkdownView } from 'obsidian';
export const finishPropertyEdit = (root: HTMLElement) => {
    const input = root.ownerDocument.activeElement;
    if (!input || !root.contains(input) || !input.closest('.metadata-container'))
        return;
    const owner = root.ownerDocument.defaultView;
    if (owner && input instanceof owner.HTMLElement)
        input.blur();
};
export const showPreview = (view: MarkdownView, target: HTMLElement) => {
    const file = view.file;
    let hidden = false;
    const reveal = () => {
        if (view.getMode() !== 'source' || view.file !== file || target.style.display !== 'none')
            return;
        hidden = true;
        target.style.removeProperty('display');
    };
    const observer = new MutationObserver(reveal);
    observer.observe(target, { attributes: true, attributeFilter: ['style'] });
    reveal();
    return () => {
        observer.disconnect();
        if (hidden && view.getMode() === 'source' && !target.style.display)
            target.style.display = 'none';
    };
};
export const mountProperties = (view: MarkdownView, source: HTMLElement, preview: HTMLElement) => {
    const panel = source.querySelector<HTMLElement>('.cm-sizer > .metadata-container');
    const origin = panel?.parentElement;
    const sizer = preview.querySelector<HTMLElement>(':scope > .markdown-preview-sizer');
    if (!sizer)
        return;
    const next = panel?.nextSibling;
    const file = view.file;
    let header: HTMLElement | null = null;
    const updateTitle = () => {
        if (!header)
            return;
        if (view.getMode() !== 'source' || view.file !== file || header.parentElement !== sizer) {
            header.classList.remove('dv-show-title');
            return;
        }
        const onlyPanel = !!panel && header.childElementCount === 1 && header.firstElementChild === panel;
        header.classList.toggle('dv-show-title', !header.hasChildNodes() || onlyPanel);
    };
    const titleObserver = new MutationObserver(updateTitle);
    const attach = () => {
        if (view.getMode() !== 'source' || view.file !== file) {
            header?.classList.remove('dv-show-title');
            return;
        }
        const current = sizer.querySelector<HTMLElement>(':scope > .mod-header');
        if (current !== header) {
            titleObserver.disconnect();
            header?.classList.remove('dv-show-title');
            header = current;
            if (header)
                titleObserver.observe(header, { childList: true });
            updateTitle();
        }
        if (!header || !panel || !origin || panel.parentElement === header || header.querySelector('.metadata-container'))
            return;
        if (panel.parentElement !== origin && panel.isConnected)
            return;
        finishPropertyEdit(panel);
        if (view.getMode() !== 'source' || view.file !== file || header.parentElement !== sizer) {
            header.classList.remove('dv-show-title');
            return;
        }
        header.append(panel);
        updateTitle();
    };
    const observer = new MutationObserver(attach);
    observer.observe(sizer, { childList: true });
    if (origin)
        observer.observe(origin, { childList: true });
    attach();
    return () => {
        observer.disconnect();
        titleObserver.disconnect();
        header?.classList.remove('dv-show-title');
        if (!panel || !origin)
            return;
        if (view.getMode() !== 'source' || panel.parentElement === origin)
            return;
        if (!source.contains(origin) || origin.querySelector(':scope > .metadata-container'))
            return;
        if (view.file === file)
            finishPropertyEdit(panel);
        if (view.getMode() !== 'source' || !source.contains(origin))
            return;
        const anchor = next?.parentNode === origin ? next : origin.querySelector(':scope > .cm-contentContainer');
        origin.insertBefore(panel, anchor);
    };
};
