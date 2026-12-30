import type { MarkdownView } from 'obsidian';
import { editFromPreview, imageSource } from './locate';
import type { Options } from './options';
export const bindImages = (view: MarkdownView, target: HTMLElement, signal: AbortSignal, settings: Options, locate: (line: number) => void) => {
    const win = target.ownerDocument.defaultView;
    if (!win)
        return;
    const file = view.file;
    let drag: {
        image: HTMLImageElement;
        id: number;
        start: number;
        width: number;
        original: string;
        raw: string;
    } | undefined;
    let expanded: HTMLImageElement | undefined;
    const clear = () => {
        expanded?.classList.remove('dv-zoom');
        expanded = undefined;
    };
    const cancel = () => {
        if (!drag)
            return;
        const { image, id, original } = drag;
        drag = undefined;
        image.style.width = original;
        if (image.hasPointerCapture(id))
            image.releasePointerCapture(id);
    };
    const options = { signal, capture: true };
    const resizeKey = (event: MouseEvent) => !event.ctrlKey && !event.metaKey &&
        (settings.shiftResize ? event.shiftKey && !event.altKey : event.altKey && !event.shiftKey);
    target.addEventListener('pointerdown', event => {
        const image = event.target;
        if (!(image instanceof win.HTMLImageElement) || !event.isPrimary || event.button !== 0 || !resizeKey(event) || file !== view.file)
            return;
        const source = imageSource(view, image);
        if (!source || drag)
            return;
        event.preventDefault();
        event.stopImmediatePropagation();
        clear();
        image.setPointerCapture(event.pointerId);
        drag = { image, id: event.pointerId, start: event.clientX, width: image.offsetWidth, original: image.style.width, raw: source.raw };
    }, options);
    const size = (delta: number) => Math.min(4096, Math.max(32, Math.round(delta)));
    target.addEventListener('pointermove', event => {
        if (!drag || drag.id !== event.pointerId)
            return;
        drag.image.style.width = size(drag.width + event.clientX - drag.start) + 'px';
    }, options);
    target.addEventListener('pointerup', event => {
        if (!drag || drag.id !== event.pointerId)
            return;
        const { image, start, width, raw } = drag;
        cancel();
        const source = imageSource(view, image);
        const delta = event.clientX - start;
        if (!source || file !== view.file || source.raw !== raw || !resizeKey(event) || Math.abs(delta) < 4)
            return;
        const line = source.line;
        editFromPreview(view, line, source.prefix.length, raw.length - source.suffix.length, '|' + size(width + delta));
    }, options);
    target.addEventListener('pointercancel', cancel, options);
    target.addEventListener('lostpointercapture', cancel, options);
    win.addEventListener('blur', cancel, { signal });
    win.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            cancel();
            clear();
        }
    }, { signal });
    signal.addEventListener('abort', () => { cancel(); clear(); }, { once: true });
    for (const name of ['click', 'dblclick'] as const) {
        target.addEventListener(name, event => {
            const image = event.target;
            if (!(image instanceof win.HTMLImageElement) || file !== view.file || event.metaKey || event.ctrlKey)
                return;
            if ((event.altKey || event.shiftKey) && !resizeKey(event))
                return;
            const source = imageSource(view, image);
            if (!source)
                return;
            event.preventDefault();
            event.stopImmediatePropagation();
            if (resizeKey(event))
                return;
            const wasExpanded = image === expanded;
            clear();
            if (name === 'dblclick')
                locate(source.line);
            else if (!wasExpanded && event.detail < 2) {
                expanded = image;
                image.classList.add('dv-zoom');
            }
        }, options);
    }
};
