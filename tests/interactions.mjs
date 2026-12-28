import { bindImages } from '../src/images';
import { columnAt, imageSource, locateSource, previewAt, selectSource, toggleTask, trackSection } from '../src/locate';
import { LayoutHistory, mergeLayout } from '../src/layout';
import { isExcluded, noteOverrides, parseOptions } from '../src/options';
import { ScrollLink } from '../src/scroll';
const check = (ok, reason) => {
    if (!ok)
        throw new Error(reason);
};
export const testInteractions = async () => {
    const defaults = parseOptions({});
    check(defaults.collapse && defaults.threshold === 800 && defaults.highlight && !defaults.byNote, 'Settings migration');
    const migrated = parseOptions({ mode: 'read', sync: false, width: 44, threshold: 0, byNote: 'yes' });
    check(migrated.mode === 'read' && !migrated.sync && migrated.width === 44 && !migrated.byNote && migrated.threshold === 500, 'Invalid options');
    check(isExcluded('Notes/Templates/Work.md', '/Daily/, Notes/Templates/'), 'Excluded path');
    check(!isExcluded('DailyNews/Work.md', 'Daily'), 'Partial folder match');
    const overrides = noteOverrides({ 'dual-view': 'preview', 'dual-view-ratio': 30, 'dual-view-sync': false });
    check(overrides.mode === 'read' && overrides.width === 30 && overrides.sync === false, 'Frontmatter preferences');
    check(noteOverrides({ 'dual-view-ratio': 140, 'dual-view': 'other' }).width === undefined, 'Untrusted frontmatter');
    let record;
    const history = new LayoutHistory(null, value => { record = value; });
    history.set('A.md', { mode: 'dual', width: 55, line: 12 });
    history.move('A.md', 'B.md');
    check(!history.get('A.md') && new LayoutHistory(record, () => { }).get('B.md').line === 12, 'Layout restoration');
    const saved = history.get('B.md');
    const nextLayout = { mode: 'read', width: 35, line: 42 };
    const keep = mergeLayout(nextLayout, saved, { mode: 'read', width: 35 }, false, false);
    check(keep.mode === 'dual' && keep.width === 55 && keep.line === 42, 'Preserve preferences under note overrides');
    const manual = mergeLayout(nextLayout, saved, { mode: 'read', width: 35 }, true, false);
    check(manual.mode === 'read' && manual.width === 55, 'Remember explicit changes only');
    history.clear();
    check(record === null && !history.get('B.md'), 'Layout deletion');
    const preview = document.createElement('div');
    const sizer = document.createElement('div');
    sizer.className = 'markdown-preview-sizer';
    const section = document.createElement('div');
    section.className = 'el-ul';
    section.innerHTML = '<ul><li class="task-list-item" data-line="1" data-task=""><input class="task-list-item-checkbox" type="checkbox" data-line="1">Done</li></ul>';
    const box = section.querySelector('input');
    const item = section.querySelector('li');
    sizer.append(section);
    preview.append(sizer);
    document.body.append(preview);
    let raw = 'Heading\n\n- first\n  - [ ] Done';
    let rendered = raw;
    const edits = [];
    const view = {
        file: { path: 'A.md' }, getMode: () => 'source', previewMode: { containerEl: preview },
        editor: {
            getLine: n => raw.split('\n')[n], getValue: () => raw, lineCount: () => raw.split('\n').length,
            posToOffset: ({ line, ch }) => raw.split('\n').slice(0, line).reduce((n, s) => n + s.length + 1, ch),
            replaceRange: (value, from, to) => {
                const lines = raw.split('\n');
                const s = lines[from.line];
                lines[from.line] = s.slice(0, from.ch) + value + s.slice(to.ch);
                raw = lines.join('\n');
                edits.push([value, from, to]);
            },
        },
    };
    trackSection(section, { sourcePath: 'A.md', getSectionInfo: () => ({ text: rendered, lineStart: 2, lineEnd: 3 }) });
    try {
        check(previewAt(view, preview, 3) === item, 'List cursor mapping');
        check(toggleTask(view, box), 'Task check');
        await Promise.resolve();
        check(raw.endsWith('  - [x] Done') && edits.length === 1 && edits[0][1].ch === 5 && box.checked, 'Single-character edit');
        check(!toggleTask(view, box) && !previewAt(view, preview, 3), 'Stale preview');
        rendered = raw;
        check(toggleTask(view, box) && raw.endsWith('[ ] Done'), 'Task uncheck');
        await Promise.resolve();
        rendered = raw;
        const batch = {};
        check(toggleTask(view, box, batch) && toggleTask(view, box, batch), 'Rapid task toggles');
        check(raw === rendered, 'Two toggles must cancel');
        check(toggleTask(view, box, batch), 'Start another batch');
        raw += ' changed';
        check(!toggleTask(view, box, batch), 'Reject a concurrent source edit');
        raw = rendered;
        item.dataset.task = '';
        await Promise.resolve();
        section.classList.add('internal-embed');
        check(!toggleTask(view, box), 'Embedded task');
        section.classList.remove('internal-embed');
        raw = rendered = raw.replace('[ ]', '[/]');
        check(!toggleTask(view, box), 'Custom task status');
        raw = rendered = raw.replace('  - [/] Done', '> 10. [ ] Done');
        check(toggleTask(view, box) && raw.endsWith('> 10. [x] Done'), 'Ordered task');
        await Promise.resolve();
        rendered = raw;
        view.file = { path: 'B.md' };
        check(!toggleTask(view, box), 'Cross-note write');
        check(columnAt('## A **test** word', 'test', 2) === 9, 'Formatted word');
        check(columnAt('abc abc', 'abc', 1) === 0, 'Ambiguous word');
        check(columnAt('汉字✅', '汉字✅', 2) === 2, 'Unicode offset');
    }
    finally {
        preview.remove();
    }
    const fixture = document.createElement('div');
    const image = document.createElement('img');
    const phrase = document.createElement('strong');
    phrase.textContent = 'unique';
    fixture.append(phrase);
    preview.replaceChildren(fixture);
    document.body.append(preview);
    view.file = { path: 'A.md' };
    let position, selected;
    Object.assign(view.editor, {
        setSelection: (start, end) => { selected = [start.ch, end.ch]; },
        setCursor: p => { position = p; },
        focus: () => { },
        scrollIntoView: () => { },
    });
    raw = rendered = 'See **unique** text';
    trackSection(fixture, { sourcePath: 'A.md', getSectionInfo: () => ({ text: rendered, lineStart: 0, lineEnd: 0 }) });
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(phrase);
    selection.removeAllRanges();
    selection.addRange(range);
    check(selectSource(view) && selected.join() === '6,12', 'Preview selection');
    selection.removeAllRanges();
    const previous = document.caretPositionFromPoint;
    try {
        document.caretPositionFromPoint = () => ({ offsetNode: phrase.firstChild, offset: 4 });
        phrase.addEventListener('dblclick', event => locateSource(view, event));
        phrase.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }));
        check(position.ch === 10 && position.line === 0, 'Precise source position');
    }
    finally {
        document.caretPositionFromPoint = previous;
    }
    raw = rendered = '![[sample.png|120]]';
    fixture.replaceChildren(image);
    Object.defineProperty(preview, 'win', { value: window });
    Object.defineProperty(image, 'offsetWidth', { value: 120 });
    image.setPointerCapture = () => { };
    const abort = new AbortController();
    let located = -1;
    bindImages(view, preview, abort.signal, line => { located = line; });
    try {
        image.click();
        check(image.classList.contains('dv-zoom'), 'Expand image');
        image.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }));
        check(located === 0 && !image.classList.contains('dv-zoom'), 'Locate image');
        const drag = (type, x) => image.dispatchEvent(new PointerEvent(type, { clientX: x, isPrimary: true, pointerId: 1, altKey: true, bubbles: true }));
        drag('pointerdown', 50);
        drag('pointermove', 80);
        drag('pointercancel', 80);
        check(raw === rendered && !image.style.width, 'Cancel resize');
        drag('pointerdown', 50);
        drag('pointerup', 90);
        check(raw === '![[sample.png|160]]', 'Image width');
        raw = rendered = '![caption](photo.jpg)';
        check(imageSource(view, image)?.prefix === '![caption', 'Markdown image');
        raw = rendered = 'Text ![[sample.png]]';
        check(!imageSource(view, image), 'Inline image');
    }
    finally {
        abort.abort();
        preview.remove();
    }
    const left = document.createElement('div');
    const right = document.createElement('div');
    left.isShown = right.isShown = () => true;
    let next = 0;
    const pending = new Map();
    const clock = new EventTarget();
    clock.setTimeout = window.setTimeout.bind(window);
    clock.clearTimeout = window.clearTimeout.bind(window);
    clock.requestAnimationFrame = fn => { pending.set(++next, fn); return next; };
    clock.cancelAnimationFrame = id => pending.delete(id);
    const flush = () => {
        for (const fn of pending.values())
            fn();
        pending.clear();
    };
    left.win = right.win = clock;
    let a = 3, b = 9;
    const link = new ScrollLink({
        getMode: () => 'source', currentMode: { getScroll: () => a, applyScroll: n => { a = n; } },
        previewMode: { getScroll: () => b, applyScroll: n => { b = n; } },
    }, left, right, () => true);
    const wheel = (side, altKey) => {
        side.dispatchEvent(new WheelEvent('wheel', { altKey }));
        side.dispatchEvent(new Event('scroll'));
        flush();
    };
    try {
        link.followEditor();
        wheel(left, true);
        check(b === 9, 'Option must cancel pending alignment');
        clock.dispatchEvent(new KeyboardEvent('keyup', { key: 'Alt' }));
        wheel(left, false);
        check(b === 3, 'Sync after Option release');
        b = 12;
        wheel(right, true);
        check(a === 3, 'Independent preview scrolling');
        wheel(right, false);
        check(a === 12, 'Reverse scroll after Option');
    }
    finally {
        link.close();
    }
};
