import { mountProperties, showPreview } from '../src/properties';
import '../styles.css';
const check = (value, message) => {
    if (!value)
        throw new Error(message);
};
export const testPreview = async () => {
    const container = document.createElement('div');
    container.className = 'show-inline-title';
    container.innerHTML = '<div class="view-content dv-split"><div class="dv-editor"><div class="cm-sizer"><div class="metadata-container"><input></div><div class="cm-contentContainer"></div></div></div><div class="dv-preview" style="display:none"><div class="markdown-preview-view"><div class="markdown-preview-sizer"><div class="mod-header"></div></div></div></div></div>';
    document.body.append(container);
    try {
        await exercisePreview(container);
    }
    finally {
        container.remove();
    }
};
const exercisePreview = async (container) => {
    const source = container.querySelector('.dv-editor');
    const target = container.querySelector('.dv-preview');
    const preview = target.querySelector('.markdown-preview-view');
    const panel = source.querySelector('.metadata-container');
    const origin = panel.parentElement;
    const view = { file: {}, getMode: () => mode };
    let mode = 'source';
    let header = preview.querySelector('.mod-header');
    const title = () => getComputedStyle(header, '::before').content;
    const visible = () => getComputedStyle(target).display !== 'none';
    const flush = () => new Promise(resolve => setTimeout(resolve, 0));
    target.style.setProperty('--dv-title', '"Sample"');
    const hide = showPreview(view, target);
    const restore = mountProperties(view, source, preview);
    try {
        check(visible() && panel.parentElement === header && title() === '"Sample"', 'Initial split preview');
        const input = panel.querySelector('input');
        input.focus();
        input.value = '12';
        target.style.display = 'none';
        await flush();
        check(visible() && document.activeElement === input, 'Reasserted native display or lost property focus');
        const native = document.createElement('div');
        native.className = 'inline-title';
        header.prepend(native);
        await flush();
        check(title() === 'none', 'Duplicate native title');
        const currentFile = view.file;
        view.file = {};
        native.remove();
        await flush();
        check(title() === 'none', 'Stale title after switching files');
        view.file = currentFile;
        header.append(native);
        native.remove();
        await flush();
        check(title() === '"Sample"', 'Title missing after native header removal');
        view.file = {};
        const block = document.createElement('div');
        header.parentElement.append(block);
        target.style.display = 'none';
        await flush();
        check(!visible(), 'Previous split overrode the new note');
        check(title() === 'none', 'Stale title after a body-only update');
        view.file = currentFile;
        target.style.removeProperty('display');
        block.remove();
        const next = header.cloneNode(false);
        header.replaceWith(next);
        header = next;
        await flush();
        check(panel.parentElement === header && input.value === '12' && title() === '"Sample"', 'Remounted header');
        container.classList.remove('show-inline-title');
        check(title() === 'none', 'Title setting ignored');
        container.classList.add('show-inline-title');
    }
    finally {
        restore();
        hide();
    }
    check(!visible() && origin.firstChild === panel && title() === 'none', 'Did not restore editor state');
    panel.remove();
    const clear = mountProperties(view, source, preview);
    const release = showPreview(view, target);
    try {
        check(visible() && title() === '"Sample"', 'Missing title with properties disabled');
        mode = 'preview';
        target.style.removeProperty('display');
        header.append(document.createElement('div'));
        await flush();
        check(title() === 'none', 'Title survived native preview');
        header.replaceChildren();
        await flush();
        check(title() === 'none', 'Stale title in native reading mode');
    }
    finally {
        clear();
        release();
    }
    check(visible() && !target.style.display, 'Overwrote native reading mode');
    target.style.display = 'none';
    mode = 'source';
    header.append(document.createElement('div'));
    header.replaceChildren();
    await flush();
    check(!visible() && title() === 'none', 'Observers survived teardown');
    const replaced = header.cloneNode(false);
    header.replaceWith(replaced);
    header = replaced;
    await flush();
    check(title() === 'none', 'Header reattached after teardown');
    const cleanup = showPreview(view, target);
    target.style.display = 'flex';
    cleanup();
    check(target.style.display === 'flex', 'Overwrote a newer display value');
};
