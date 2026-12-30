import { bindCursor, cursorUpdates } from '../src/cursor';
import { messagesFor } from '../src/i18n';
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
    check(defaults.delay === 450 && parseOptions(null).delay === 450, 'Default preview delay');
    for (const delay of [0, 120, 250, 500]) {
        const restored = parseOptions(JSON.parse(JSON.stringify(parseOptions({ delay }))));
        check(restored.delay === delay, 'Saved preview delay changed after reload');
    }
    check(defaults.collapse && defaults.threshold === 800 && defaults.highlight && !defaults.byNote, 'Settings migration');
    check(!defaults.oneWay && !defaults.shiftResize, 'Preserve two-way scroll and Option/Alt drag');
    for (const language of ['en', 'zh-CN', 'zh-TW']) {
        const messages = messagesFor(language);
        check(messages.syncDesc('Alt').includes('Alt') && !messages.syncDesc('Alt').includes('Option')
            && messages.syncDesc('Option').includes('Option'), 'Wrong scroll modifier in ' + language);
    }
    const migrated = parseOptions({ mode: 'read', sync: false, width: 44, threshold: 0, byNote: 'yes' });
    check(migrated.mode === 'read' && !migrated.sync && migrated.width === 44 && !migrated.byNote && migrated.threshold === 500, 'Invalid options');
    check(isExcluded('Notes/Templates/Work.md', '/Daily/, Notes/Templates/'), 'Excluded path');
    check(isExcluded('Notes/模板/Work.md', 'Daily, Notes\\模板\\'), 'Windows folder separators');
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
    const imageSettings = parseOptions({});
    bindImages(view, preview, abort.signal, imageSettings, line => { located = line; });
    try {
        image.click();
        check(image.classList.contains('dv-zoom'), 'Expand image');
        image.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }));
        check(located === 0 && !image.classList.contains('dv-zoom'), 'Locate image');
        const drag = (type, x, keys = { altKey: true }) => image.dispatchEvent(new PointerEvent(type, {
            clientX: x, isPrimary: true, pointerId: 1, ...keys, bubbles: true, cancelable: true,
        }));
        raw = 'new line\n' + rendered;
        drag('pointerdown', 50);
        drag('pointerup', 90);
        check(raw === 'new line\n' + rendered && !image.style.width, 'Stale preview resized a different line');
        raw = rendered;
        drag('pointerdown', 50);
        drag('pointermove', 80);
        drag('pointercancel', 80);
        check(raw === rendered && !image.style.width, 'Cancel resize');
        drag('pointerdown', 50);
        drag('pointerup', 90);
        check(raw === '![[sample.png|160]]', 'Image width');
        raw = rendered = '![[sample.png|120]]';
        check(drag('pointerdown', 50, { altKey: true, ctrlKey: true }), 'Ctrl+Alt should not start a drag');
        imageSettings.shiftResize = true;
        const shift = { shiftKey: true };
        check(drag('pointerdown', 50), 'Alt still captured after switching to Shift');
        drag('pointerdown', 50, shift);
        drag('pointermove', 95, shift);
        check(image.style.width === '165px', 'Shift drag preview');
        drag('pointerup', 95, {});
        check(raw === rendered && !image.style.width, 'Releasing Shift should cancel the resize');
        drag('pointerdown', 50, shift);
        drag('pointerup', 85, shift);
        check(raw === '![[sample.png|155]]', 'Shift image width');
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
    const timers = new Map();
    const clock = new EventTarget();
    clock.setTimeout = fn => { timers.set(++next, fn); return next; };
    clock.clearTimeout = id => timers.delete(id);
    clock.requestAnimationFrame = fn => { pending.set(++next, fn); return next; };
    clock.cancelAnimationFrame = id => pending.delete(id);
    const flush = () => {
        for (const fn of pending.values())
            fn();
        pending.clear();
    };
    const settle = () => {
        const callbacks = Array.from(timers.values());
        timers.clear();
        for (const callback of callbacks)
            callback();
        flush();
    };
    left.win = right.win = clock;
    const editor = document.createElement('div');
    editor.className = 'cm-editor';
    left.append(editor);
    right.append(sizer);
    let line = 0;
    const block = (index, text) => {
        const node = document.createElement('p');
        node.textContent = text;
        trackSection(node, { sourcePath: 'A.md', getSectionInfo: () => ({ text: rendered, lineStart: index, lineEnd: index }) });
        return node;
    };
    raw = rendered = 'first\n\nsecond';
    const first = block(0, 'first');
    const second = block(2, 'second');
    sizer.replaceChildren(first, second);
    Object.assign(view.editor, { getCursor: () => ({ line }), getSelection: () => '' });
    const options = { ...defaults, focus: true };
    const cursor = bindCursor(view, left, right, options);
    const move = () => {
        cursorUpdates.get(editor)({ docChanged: false });
        flush();
    };
    const current = () => right.querySelector('.dv-current');
    try {
        flush();
        check(current() === first, 'Initial preview highlight');
        for (const char of ['a', 'b']) {
            raw = raw.replace('\n', char + '\n');
            move();
            check(current() === first, 'Preview blinked while waiting for the next render');
        }
        rendered = raw;
        const next = block(0, 'firstab');
        first.replaceWith(next);
        await Promise.resolve();
        check(current() === next, 'Replacement block lost its highlight before paint');
        line = 2;
        move();
        check(current() === second && !next.classList.contains('dv-current'), 'Highlight did not follow the cursor');
        raw += 'c';
        options.highlight = false;
        move();
        check(!current(), 'Disabled highlight survived pending edits');
        options.highlight = true;
        move();
        check(!current(), 'Stale preview acquired a new highlight');
        rendered = raw;
        move();
        check(current() === second, 'Highlight missing after refresh');
        view.file = { path: 'B.md' };
        move();
        check(!current(), 'Highlight survived a note change');
    }
    finally {
        cursor.close();
    }
    let a = 3, b = 9;
    const scrollView = {
        file: view.file, editor: { getCursor: () => ({ line: 43 }) },
        getMode: () => 'source', currentMode: { getScroll: () => a, applyScroll: n => { a = n; } },
        previewMode: { getScroll: () => b, applyScroll: n => { b = n; } },
    };
    Object.defineProperty(left, 'scrollTop', { get: () => a });
    Object.defineProperty(right, 'scrollTop', { get: () => b });
    let height = 1000;
    Object.defineProperty(right, 'scrollHeight', { get: () => height });
    const scrollSettings = parseOptions({});
    const link = new ScrollLink(scrollView, left, right, scrollSettings);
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
        b = 23;
        right.dispatchEvent(new Event('scroll'));
        scrollSettings.oneWay = true;
        flush();
        check(a === 12, 'Pending reverse scroll survived a mode change');
        wheel(right, false);
        check(a === 12 && b === 23, 'Reading ahead moved the editor');
        a = 17.5;
        wheel(left, false);
        check(b === 17.5, 'Fractional editor position lost in one-way mode');
        scrollSettings.sync = false;
        a = 19;
        wheel(left, false);
        check(b === 17.5, 'One-way mode overrode disabled sync');
        link.revealCursor();
        link.revealCursor();
        flush();
        check(b === 43 && a === 19 && !scrollSettings.sync, 'Manual cursor jump changed scroll preferences');
        height += 200;
        b = 31;
        settle();
        check(b === 31, 'Corrected before preview layout settled');
        settle();
        check(b === 43 && a === 19, 'Delayed layout lost the cursor position');
        b = 52;
        wheel(right, false);
        settle();
        check(b === 52 && a === 19, 'Correction overrode manual scrolling');
        right.isShown = () => false;
        check(!link.ready(), 'Hidden split should not offer cursor navigation');
        right.isShown = () => true;
        scrollSettings.sync = true;
        link.revealCursor();
        flush();
        b = 36;
        left.win = right.win = Object.create(clock);
        settle();
        check(b === 36 && !timers.size, 'Old window realigned the preview to the editor after a tab move');
        link.revealCursor();
        left.win = right.win = clock;
        flush();
        check(b === 36 && !timers.size, 'Queued jump survived a window change');
        link.revealCursor();
        flush();
        check(b === 43, 'New cursor jump failed after a window change');
        scrollSettings.sync = false;
        b = 28;
        link.revealCursor();
        scrollView.file = { path: 'other.md' };
        flush();
        check(b === 28, 'Pending cursor jump crossed notes');
    }
    finally {
        link.close();
    }
    const forced = new ScrollLink(scrollView, left, right, scrollSettings, true);
    forced.followEditor();
    flush();
    check(b === a, 'Note-level sync override ignored');
    forced.revealCursor();
    forced.close();
    flush();
    check(b === a && timers.size === 0 && pending.size === 0, 'Jump survived split teardown');
};
