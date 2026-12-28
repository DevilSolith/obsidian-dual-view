import type { MarkdownView } from 'obsidian';
export const finishPropertyEdit = (root: HTMLElement) => {
    const input = root.ownerDocument.activeElement;
    if (!input || !root.contains(input) || !input.closest('.metadata-container'))
        return;
    const owner = root.ownerDocument.defaultView;
    if (owner && input instanceof owner.HTMLElement)
        input.blur();
};
export const mountProperties = (view: MarkdownView, source: HTMLElement, preview: HTMLElement) => {
    const panel = source.querySelector<HTMLElement>('.cm-sizer > .metadata-container');
    const origin = panel?.parentElement;
    const sizer = preview.querySelector<HTMLElement>(':scope > .markdown-preview-sizer');
    if (!panel || !origin || !sizer)
        return;
    const next = panel.nextSibling;
    const file = view.file;
    const attach = () => {
        if (view.getMode() !== 'source' || view.file !== file)
            return;
        const header = sizer.querySelector<HTMLElement>(':scope > .mod-header');
        if (!header || panel.parentElement === header || header.querySelector('.metadata-container'))
            return;
        if (panel.parentElement !== origin && panel.isConnected)
            return;
        finishPropertyEdit(panel);
        if (view.getMode() !== 'source' || view.file !== file || header.parentElement !== sizer)
            return;
        panel.classList.add('dv-properties');
        header.append(panel);
    };
    const observer = new MutationObserver(attach);
    observer.observe(sizer, { childList: true });
    observer.observe(origin, { childList: true });
    attach();
    return () => {
        observer.disconnect();
        panel.classList.remove('dv-properties');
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
