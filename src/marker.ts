import { previewWrites } from './locate';
import { cursorUpdates } from './cursor';
import { StateEffect } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';
const mark = StateEffect.define<number | null>();
const highlight = Decoration.line({ class: 'dv-located' });
class LocatedLine {
    private position: number | null = null;
    decorations = Decoration.none;
    update(update: ViewUpdate) {
        if (update.selectionSet || update.docChanged || update.focusChanged)
            cursorUpdates.get(update.view.dom)?.(update);
        let next = this.position;
        for (const transaction of update.transactions) {
            if (next !== null && transaction.docChanged) {
                next = update.view.hasFocus && !previewWrites.has(update.view.dom)
                    ? null
                    : transaction.state.doc.lineAt(transaction.changes.mapPos(next, 1)).from;
            }
            for (const effect of transaction.effects) {
                if (effect.is(mark))
                    next = effect.value;
            }
        }
        if (next === this.position)
            return;
        this.position = next;
        this.decorations = next === null ? Decoration.none : Decoration.set([highlight.range(next)]);
    }
}
export const locatedLine = ViewPlugin.fromClass(LocatedLine, {
    decorations: value => value.decorations,
});
export const markSourceLine = (source: HTMLElement, line: number | null) => {
    const root = source.querySelector<HTMLElement>('.cm-editor');
    const editor = root && EditorView.findFromDOM(root);
    if (!editor || !editor.plugin(locatedLine))
        return;
    if (line !== null && (line < 0 || line >= editor.state.doc.lines))
        return;
    const position = line === null ? null : editor.state.doc.line(line + 1).from;
    editor.dispatch({ effects: mark.of(position) });
};
