import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';

import { titleHeld } from '../shell/skip.tsx';

const FOCUSABLE = 'button:not([disabled]),input:not([disabled]),select,summary,[tabindex="0"]';

function placeOf(stops: readonly HTMLElement[]): number {
    const active = document.activeElement;
    return active instanceof HTMLElement ? stops.indexOf(active) : -1;
}

// value: the next of `stops` from the one focused, backward or forward, round the ends; the first when none is.
export function stepped(stops: readonly HTMLElement[], back: boolean): void {
    const at = placeOf(stops);
    const step = back ? -1 : 1;
    stops[at === -1 ? 0 : (at + step + stops.length) % stops.length]?.focus();
}

// invariant: Tab and Shift+Tab cycle inside an open sheet, menu or palette and never leave it.
export function trapped(
    event: Pick<KeyboardEvent, 'preventDefault' | 'shiftKey'>,
    root: HTMLElement | null,
): void {
    if (root === null) {
        return;
    }
    const stops = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (one) => one.offsetParent !== null,
    );
    if (stops.length === 0) {
        return;
    }
    event.preventDefault();
    stepped(stops, event.shiftKey);
}

const outside = (one: HTMLElement): HTMLElement | null =>
    one.closest('#ovl, #pal') === null ? one : null;

// value: the control last pressed with the pointer, until a key is, held in `pressed`: the web view of a Mac focuses no
// value: button it is clicked on and leaves the focus where it was, so the focus alone does not say what opened an
// value: overlay.
export function pressing(pressed: { current: HTMLElement | null }): () => void {
    const signal = new AbortController();
    const heard = { capture: true, signal: signal.signal };
    document.addEventListener(
        'pointerdown',
        ({ target }) => {
            const on = target instanceof Element ? target.closest<HTMLElement>(FOCUSABLE) : null;
            pressed.current = on === null ? null : (outside(on) ?? pressed.current);
        },
        heard,
    );
    document.addEventListener(
        'keydown',
        () => {
            pressed.current = null;
        },
        heard,
    );
    return () => {
        signal.abort();
    };
}

// value: the element that opened an overlay: the control just pressed, else the one focused, unless that is inside an
// value: overlay.
export function openerNow(pressed: HTMLElement | null): HTMLElement | null {
    const active = document.activeElement;
    if (pressed !== null) {
        return pressed;
    }
    return active instanceof HTMLElement && active !== document.body ? outside(active) : null;
}

// value: the opener as it is drawn now: a list drawn new since keeps its id.
const drawnNow = (opener: HTMLElement | null): HTMLElement | null =>
    opener === null || opener.isConnected || opener.id === ''
        ? opener
        : document.querySelector<HTMLElement>(`#${CSS.escape(opener.id)}`);

function usable(opener: HTMLElement | null): opener is HTMLElement {
    if (opener?.isConnected !== true || opener.offsetParent === null) {
        return false;
    }
    return !(opener instanceof HTMLButtonElement && opener.disabled);
}

// value: whether a raised layer is the one on top, which alone hears the keys and holds the focus.
export const topmost = (layer: HTMLElement | null): layer is HTMLElement =>
    layer !== null && [...document.querySelectorAll('.over')].at(-1) === layer;

// invariant: the focus never falls out of the layer on top: when what held it closed or went, its dialog takes it. A
// invariant: button just closed still counts as focused until the page is painted, so it is told from an open one. What
// invariant: holds it is asked of the document: `:focus` matches nothing while another application is in front.
export function heldIn(layer: HTMLElement | null): void {
    const active = document.activeElement;
    if (topmost(layer) && (!layer.contains(active) || active?.matches(':disabled') === true)) {
        layer.querySelector<HTMLElement>('[aria-modal="true"]')?.focus({ preventScroll: true });
    }
}

// invariant: the layer on top hears the keys even when the focus fell out of it, as when what held it closed.
export function useFallen(
    root: RefObject<HTMLElement | null>,
    heard: (event: KeyboardEvent) => void,
    first: (root: HTMLElement | null) => boolean = topmost,
): void {
    const latest = useRef(heard);
    useEffect(() => {
        latest.current = heard;
    });
    useEffect(() => {
        const fallen = (event: KeyboardEvent): void => {
            const inside = event.target instanceof Node && root.current?.contains(event.target);
            if (inside !== true && !event.defaultPrevented && first(root.current)) {
                latest.current(event);
            }
        };
        document.addEventListener('keydown', fallen);
        return () => {
            document.removeEventListener('keydown', fallen);
        };
    }, [first, root]);
}

// invariant: a layer still open, or opened by the answer to the last one, keeps the focus: the page behind never takes it.
function kept(): boolean {
    const layer = document.querySelector<HTMLElement>(':is(#ovl, #pal) [aria-modal="true"]');
    if (layer === null) {
        return false;
    }
    if (!layer.contains(document.activeElement)) {
        layer.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    }
    return true;
}

// invariant: a closed overlay gives the focus back to its opener; an opener gone or closed hands it to the page's h1,
// invariant: which keeps it when the overlay opened that page.
export function returned(opener: HTMLElement | null): void {
    globalThis.setTimeout(() => {
        if (kept() || titleHeld()) {
            return;
        }
        const now = drawnNow(opener);
        if (usable(now)) {
            now.focus({ preventScroll: true });
            return;
        }
        const heading = document.querySelector<HTMLElement>('.in h1');
        if (heading !== null) {
            heading.tabIndex = -1;
            heading.focus({ preventScroll: true });
        }
    }, 0);
}

// value: an overlay grows from the control that opened it (F12 A): its transform origin is that control's centre.
export function grownFrom(opener: HTMLElement | null, layer: HTMLElement | null): void {
    if (opener === null || layer === null || !opener.isConnected) {
        return;
    }
    const [from, box] = [opener.getBoundingClientRect(), layer.getBoundingClientRect()];
    const x = Math.round(from.left + from.width / 2 - box.left);
    const y = Math.round(from.top + from.height / 2 - box.top);
    layer.style.transformOrigin = `${String(x)}px ${String(y)}px`;
}

// value: opening a page writes its address (`#/machines`), which the shell reads.
export function opened(route: string): void {
    globalThis.location.assign(`#/${route}`);
}
