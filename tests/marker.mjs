import { testInteractions } from './interactions.mjs';
import { testPreview } from './preview.mjs';
import { EditorView } from '@codemirror/view';
import { locatedLine, markSourceLine } from '../src/marker';
import { trackSection, locateSource, previewWrites } from '../src/locate';
const run = async () => {
    await testInteractions();
    await testPreview();
    const code = document.createElement('div');
    const preview = document.createElement('div');
    preview.tabIndex = 0;
    document.body.append(code, preview);
    const original = 'first\nsecond\nthird';
    const cm = new EditorView({ doc: original, extensions: [locatedLine], parent: code });
    const editor = {
        getValue: () => cm.state.doc.toString(),
        lineCount: () => cm.state.doc.lines,
        setCursor: ({ line }) => cm.dispatch({ selection: { anchor: cm.state.doc.line(line + 1).from } }),
        scrollIntoView: () => { },
        focus: () => cm.focus(),
    };
    const view = { file: { path: 'demo.md' }, getMode: () => 'source', editor, previewMode: { containerEl: preview } };
    const lines = original.split('\n').map((label, index) => {
        const p = document.createElement('p');
        p.textContent = label;
        preview.append(p);
        trackSection(p, {
            sourcePath: view.file.path,
            getSectionInfo: () => ({ text: original, lineStart: index, lineEnd: index }),
        });
        return p;
    });
    preview.addEventListener('click', event => {
        const line = locateSource(view, event);
        if (line !== undefined)
            markSourceLine(code, line);
    });
    const assertLine = (expected) => {
        const marks = code.querySelectorAll('.dv-located');
        if (marks.length !== (expected === null ? 0 : 1) || (expected !== null && marks[0].textContent !== expected)) {
            throw new Error('Unexpected source line highlight');
        }
    };
    try {
        lines[0].click();
        assertLine('first');
        lines[1].click();
        cm.dispatch({ selection: { anchor: 0 } });
        preview.focus();
        await new Promise(resolve => setTimeout(resolve, 1900));
        assertLine('second');
        cm.dispatch({ changes: { from: 0, insert: 'metadata\n' } });
        assertLine('second');
        cm.focus();
        assertLine('second');
        previewWrites.add(cm.dom);
        try {
            cm.dispatch({ changes: { from: 0, to: 1, insert: 'M' } });
            assertLine('second');
        }
        finally {
            previewWrites.delete(cm.dom);
        }
        cm.dispatch({ changes: { from: 0, insert: 'x' }, userEvent: 'input.type' });
        assertLine(null);
        if (cm.state.doc.toString() !== 'xMetadata\n' + original)
            throw new Error('Source text changed unexpectedly');
    }
    finally {
        cm.destroy();
    }
};
run().then(() => { document.body.textContent = 'DV_CHECK_PASS'; }).catch(error => {
    document.body.textContent = 'DV_CHECK_FAILED ' + String(error);
});
