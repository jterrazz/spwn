import type { Engine, EngineLine, Navigation } from '../../../application/gateway/engine.ts';
import type { Shell } from '../../../application/gateway/shell.ts';
import {
    back,
    dragged,
    forward,
    kept,
    opened,
    restored,
    SPACES,
    switched,
    toggled,
} from '../../../application/navigation/state.ts';
import type { Navigated } from '../../../application/navigation/state.ts';
import { bar, foot, frame, page, tree } from './frame.ts';

// value: the width of the collapsed bar, in pixels.
const RAIL = 56;

type Held = { line: EngineLine; navigation: Navigation; state: Navigated };

// invariant: a part is written again only when what it draws changed, so a row keeps its hover and the page its
// invariant: scroll while the bar is dragged or the engine says the same line again.
function fill(win: HTMLElement, drawn: Map<string, string>, selector: string, html: string): void {
    const part = win.querySelector<HTMLElement>(selector);
    if (part === null || drawn.get(selector) === html) {
        return;
    }
    drawn.set(selector, html);
    part.innerHTML = html;
}

function draw(root: HTMLElement, held: Held, drawn: Map<string, string>): void {
    const win = root.querySelector<HTMLElement>('.win');
    if (win === null) {
        return;
    }
    const { line, navigation, state } = held;
    win.dataset.space = state.space;
    win.classList.toggle('col', state.collapsed);
    win.style.setProperty('--nw', `${state.collapsed ? RAIL : state.width}px`);
    for (const button of win.querySelectorAll<HTMLElement>('[data-switch]')) {
        button.setAttribute('aria-pressed', String(button.dataset.switch === state.space));
    }
    fill(win, drawn, '.nl', tree(navigation, state));
    fill(win, drawn, '.bar', bar(navigation, state));
    fill(win, drawn, '.nf', foot(line, state));
    fill(win, drawn, '.page', page(navigation, state, line));
}

function pressed(state: Navigated, target: EventTarget | null): Navigated {
    const button =
        target instanceof Element
            ? target.closest<HTMLElement>('[data-switch],[data-page],[data-do]')
            : null;
    if (button === null) {
        return state;
    }
    const space = SPACES.find((known) => known === button.dataset.switch);
    if (space !== undefined) {
        return switched(state, space);
    }
    const to = button.dataset.page;
    if (to !== undefined) {
        return opened(state, to);
    }
    switch (button.dataset.do) {
        case 'back': {
            return back(state);
        }
        case 'forward': {
            return forward(state);
        }
        case 'toggle': {
            return toggled(state);
        }
        default: {
            return state;
        }
    }
}

function keyed(state: Navigated, event: KeyboardEvent): Navigated {
    if (!event.metaKey) {
        return state;
    }
    if (event.ctrlKey) {
        return event.key.toLowerCase() === 's' ? toggled(state) : state;
    }
    const space = SPACES[Number(event.key) - 1];
    if (space !== undefined) {
        return switched(state, space);
    }
    if (event.key === '[') {
        return back(state);
    }
    return event.key === ']' ? forward(state) : state;
}

// invariant: the edge is dragged by the pointer it captured, and the bar follows it with no transition; its handle
// invariant: is a button of its own, which a press never drags. A drag is measured from the bar as it was when the
// invariant: drag began, so a bar dragged down to its collapse keeps the width it had, and expands back to it.
function edge(
    root: HTMLElement,
    held: Held,
    move: (next: Navigated) => void,
    signal: AbortSignal,
): void {
    const win = root.querySelector<HTMLElement>('.win');
    const handle = root.querySelector<HTMLElement>('.rz');
    if (win === null || handle === null) {
        return;
    }
    let dragging = false;
    let before = held.state;
    const stop = (): void => {
        dragging = false;
        win.classList.remove('drag');
    };
    handle.addEventListener(
        'pointerdown',
        (event) => {
            if (event.target instanceof Element && event.target.closest('.grab') !== null) {
                return;
            }
            before = held.state;
            dragging = true;
            win.classList.add('drag');
            handle.setPointerCapture(event.pointerId);
        },
        { signal },
    );
    handle.addEventListener(
        'pointermove',
        (event) => {
            if (dragging) {
                move(dragged(before, event.clientX - win.getBoundingClientRect().left));
            }
        },
        { signal },
    );
    handle.addEventListener('pointerup', stop, { signal });
    handle.addEventListener('pointercancel', stop, { signal });
}

/**
 * The desktop, opened in the element it is given: the frame drawn once, then each part drawn again when the page,
 * the bar, the engine's line or its navigation changes. A press, a key or a drag of the edge moves the navigation,
 * and what it keeps is handed to the shell at each move.
 */
export function open(root: HTMLElement, engine: Engine, shell: Shell): () => void {
    root.innerHTML = frame();
    const held: Held = {
        line: { state: 'connecting' },
        navigation: { agent: [], machine: [], os: [] },
        state: restored(shell.kept()),
    };
    const drawn = new Map<string, string>();
    const listening = new AbortController();
    const { signal } = listening;
    const move = (next: Navigated): void => {
        if (next === held.state) {
            return;
        }
        held.state = next;
        shell.keep(kept(next));
        draw(root, held, drawn);
    };
    root.addEventListener(
        'click',
        (event) => {
            move(pressed(held.state, event.target));
        },
        { signal },
    );
    root.ownerDocument.addEventListener(
        'keydown',
        (event) => {
            move(keyed(held.state, event));
        },
        { signal },
    );
    edge(root, held, move, signal);
    draw(root, held, drawn);
    const unfollow = engine.follow((line) => {
        held.line = line;
        draw(root, held, drawn);
        shell.drawn();
    });
    const unnavigate = engine.navigate((navigation) => {
        held.navigation = navigation;
        draw(root, held, drawn);
    });
    return () => {
        unfollow();
        unnavigate();
        listening.abort();
    };
}
