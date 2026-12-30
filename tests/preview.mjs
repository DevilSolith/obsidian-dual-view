import { mountProperties, showPreview } from '../src/properties';
import { EditorView } from '@codemirror/view';
import { locatedLine } from '../src/marker';
import { trackSection } from '../src/locate';
import { messagesFor } from '../src/i18n';
import { parseOptions } from '../src/options';
import { Split } from '../src/split';
import '../styles.css';
const check = (value, message) => {
    if (!value)
        throw new Error(message);
};
export const testPreview = async () => {
    testRefresh();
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
const testRefresh = () => {
    const root = document.createElement('div');
    root.innerHTML = '<div class="markdown-source-view"></div><div class="markdown-preview-section"><div class="markdown-preview-view"><div class="markdown-preview-sizer"></div></div></div>';
    document.body.append(root);
    const source = root.firstElementChild;
    const target = root.lastElementChild;
    const preview = target.firstElementChild;
    const sizer = preview.firstElementChild;
    const cm = new EditorView({ doc: 'one\ntwo', parent: source, extensions: [locatedLine] });
    const left = cm.scrollDOM;
    const clock = new EventTarget();
    const tasks = new Map();
    let id = 0, now = 0;
    clock.setTimeout = (run, delay) => { tasks.set(++id, { run, at: now + delay }); return id; };
    clock.requestAnimationFrame = run => clock.setTimeout(run, 1);
    clock.clearTimeout = clock.cancelAnimationFrame = key => tasks.delete(key);
    const tick = ms => {
        const end = now + ms;
        while (tasks.size) {
            const [key, task] = [...tasks].sort((a, b) => a[1].at - b[1].at)[0];
            if (task.at > end)
                break;
            tasks.delete(key);
            now = task.at;
            task.run();
        }
        now = end;
    };
    for (const el of [root, source, left, preview]) {
        el.win = clock;
        el.isShown = () => true;
    }
    root.createDiv = ({ cls }) => {
        const divider = document.createElement('div');
        divider.win = clock;
        divider.className = cls;
        root.append(divider);
        return divider;
    };
    const file = { path: 'test.md' };
    let from = 0, to = 0, centered = 0, updates = 0, rendered;
    const editor = {
        getValue: () => cm.state.doc.toString(),
        getCursor: () => ({ line: cm.state.doc.lineAt(cm.state.selection.main.head).number - 1, ch: 0 }),
        getSelection: () => '',
        lineCount: () => cm.state.doc.lines,
        hasFocus: () => true,
        scrollIntoView: () => { centered++; },
    };
    const view = {
        file, contentEl: root, editor, getMode: () => 'source',
        currentMode: { getScroll: () => from, applyScroll: n => { from = n; } },
        previewMode: {
            containerEl: target, getScroll: () => to, applyScroll: n => { to = n; },
            get: () => rendered,
            set: text => {
                rendered = text;
                updates++;
                sizer.replaceChildren(...text.split('\n').map((value, line) => {
                    const p = document.createElement('p');
                    p.textContent = value;
                    trackSection(p, { sourcePath: file.path, getSectionInfo: () => ({ text, lineStart: line, lineEnd: line }) });
                    return p;
                }));
            },
        },
    };
    const settings = parseOptions({ typewriter: true });
    const split = new Split(view, settings, () => { }, 50, messagesFor('en'));
    const type = (insert, start = cm.state.doc.length, end = start) => {
        cm.dispatch({ changes: { from: start, to: end, insert }, selection: { anchor: start + insert.length }, userEvent: 'input.type' });
        split.schedule();
    };
    const current = () => sizer.querySelector('.dv-current')?.textContent;
    try {
        tick(1);
        check(current() === 'one', 'Missing initial preview highlight');
        from = 5;
        left.dispatchEvent(new Event('scroll'));
        type('a');
        left.dispatchEvent(new Event('scroll'));
        tick(449);
        check(updates === 1 && current() === 'one' && !to && centered > 0, 'Typing moved preview or stopped typewriter');
        type('b');
        tick(449);
        check(updates === 1, 'Keystroke failed to restart delay');
        tick(1);
        check(updates === 2 && rendered === 'one\ntwoab', 'Missing trailing preview refresh');
        tick(1);
        check(current() === 'twoab' && to === 5, 'Scroll or highlight did not resume');
        type('c');
        cm.contentDOM.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
        type('pin');
        left.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true }));
        left.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', isComposing: true }));
        from = 7;
        left.dispatchEvent(new Event('scroll'));
        tick(900);
        check(updates === 2 && current() === 'twoab', 'Uncommitted input reached the preview');
        check(to === 5, 'IME candidate navigation moved the preview');
        type('拼', cm.state.doc.length - 3, cm.state.doc.length);
        cm.contentDOM.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
        tick(449);
        check(updates === 2, 'Candidate selection treated as a new line');
        tick(1);
        check(updates === 3 && rendered.endsWith('c拼'), 'Committed text was not rendered');
        type('x');
        type('first\nsecond', 0, cm.state.doc.length);
        tick(0);
        check(updates === 4 && rendered === 'first\nsecond', 'Inserted newline missed when line count was unchanged');
        tick(600);
        check(updates === 4, 'Duplicate refresh after newline');
        cm.dispatch({ selection: { anchor: 0 } });
        tick(500);
        check(current() === 'first' && updates === 4, 'Moving the cursor triggered an edit');
        type('!');
        from = 8;
        left.dispatchEvent(new WheelEvent('wheel'));
        left.dispatchEvent(new Event('scroll'));
        tick(1);
        check(to === 8 && updates === 4, 'Manual scroll blocked during typing');
        settings.oneWay = true;
        preview.dispatchEvent(new WheelEvent('wheel', { bubbles: true }));
        to = 22;
        preview.dispatchEvent(new Event('scroll'));
        tick(600);
        check(updates === 5 && to === 22 && from === 8, 'Preview interaction lost reading position');
        settings.delay = 120;
        type('z');
        tick(119);
        check(updates === 5, 'Saved delay ignored');
        tick(1);
        check(updates === 6, 'Saved delay overwritten');
        tick(5);
        check(to === 22, 'Refreshing interrupted independent preview reading');
        settings.oneWay = false;
        preview.dispatchEvent(new WheelEvent('wheel', { bubbles: true }));
        preview.dispatchEvent(new Event('scroll'));
        tick(150);
        from = 12;
        editor.lineCount = () => 3001;
        type('x');
        tick(199);
        check(updates === 6, 'Long note delay too short');
        tick(1);
        check(updates === 7, 'Long note delay too long');
        tick(1);
        check(to === 12, 'Two-way scrolling did not resume after editing');
        type('\n');
        tick(0);
        check(updates === 8, 'Newline delayed on long note');
        type('a');
        target.dispatchEvent(new PointerEvent('pointerdown'));
        check(updates === 9 && rendered === editor.getValue(), 'Preview interaction did not flush edits');
        settings.delay = 0;
        editor.lineCount = () => cm.state.doc.lines;
        type('a');
        tick(0);
        check(updates === 10 && rendered === editor.getValue(), 'Saved zero delay ignored');
        settings.delay = 450;
        const other = document.createElement('input');
        source.append(other);
        other.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
        other.remove();
        type('d');
        tick(450);
        check(updates === 11 && rendered === editor.getValue(), 'Detached non-editor input blocked preview');
        tick(150);
        to = 27;
        cm.contentDOM.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
        cm.contentDOM.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
        tick(600);
        check(to === 27 && updates === 11, 'Empty composition moved the preview');
        cm.contentDOM.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
        type('字');
        cm.contentDOM.dispatchEvent(new FocusEvent('blur'));
        tick(450);
        check(updates === 12 && rendered === editor.getValue(), 'Missing compositionend left preview frozen');
        cm.contentDOM.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
        tick(100);
        const button = document.createElement('button');
        sizer.append(button);
        let clicked = false;
        button.onclick = () => { clicked = button.isConnected; };
        type('e');
        button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7 }));
        button.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
        tick(550);
        check(button.isConnected && updates === 12, 'Preview replaced a pressed control');
        clock.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7 }));
        button.click();
        tick(0);
        check(clicked && updates === 13 && rendered === editor.getValue(), 'Preview did not wait for click');
        type('f');
        sizer.firstElementChild.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 8 }));
        clock.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 8 }));
        tick(0);
        check(updates === 14 && rendered === editor.getValue(), 'Cancelled pointer left preview frozen');
        type('b');
        view.file = { path: 'other.md' };
        tick(600);
        check(updates === 14, 'Old timer rendered a different file');
        view.file = file;
        type('c');
    }
    finally {
        split.close();
        cm.destroy();
        root.remove();
    }
    tick(1000);
    check(updates === 14 && !tasks.size, 'Refresh survived closing the split');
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
