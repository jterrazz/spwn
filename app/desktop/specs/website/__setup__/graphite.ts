// invariant: the page of the graphite build until the shell lands (lot UI-3 replaces this file): a self-test page
// invariant: the harness measures against itself and runs its checks on. Each word of its address breaks one rule on
// invariant: purpose, so that a check is seen to catch it: `?moved` moves the probe by 4 px, `?mac` says a generic
// invariant: "Mac" glued to the word before it in the markup, `?wide` scrolls sideways, `?lone` leaves a card alone
// invariant: on its row, `?error` throws, `?bare` draws no h1, `?wordy` passes the word budget, and `?careless` loses
// invariant: the focus when a confirmation is cancelled. `?foundation` draws instead the specimen of the Graphite
// invariant: components (`foundation.ts`).

import { foundation } from './foundation.ts';

// value: the style of the self-test page, on the 4 px scale.
const STYLE = `
body { margin: 0; background: #0e0e10; color: #e8e8ea; font: 14px/20px sans-serif; }
.win { display: grid; grid-template-columns: 256px minmax(0, 1fr); height: 100vh; }
.side { display: flex; flex-direction: column; gap: 4px; padding: 12px; }
.side .row { height: 32px; padding: 0 8px; line-height: 32px; }
.pg { min-width: 0; overflow: auto; padding: 24px; }
.pgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 16px 0; }
.pcard { padding: 12px; border-radius: 8px; background: #1c1c20; }
.probe { width: 64px; height: 16px; background: #8577ff; }
.moved { margin-left: 4px; }
.vh-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.ghostly { opacity: 0; }
.wide { width: 2000px; height: 4px; }
.sheet { position: fixed; inset: 160px 25% auto; padding: 16px; border-radius: 12px; background: #24242a; }
@media (max-width: 719px) { .win { grid-template-columns: minmax(0, 1fr); } .side { display: none; } }
`;

type Inside = readonly (Node | string)[];

function made<K extends keyof HTMLElementTagNameMap>(
    page: Document,
    tag: K,
    attributes: Readonly<Record<string, string>>,
    inside: Inside = [],
): HTMLElementTagNameMap[K] {
    const element = page.createElement(tag);
    for (const [name, value] of Object.entries(attributes)) {
        element.setAttribute(name, value);
    }
    element.append(...inside);
    return element;
}

type Confirming = {
    readonly careless: boolean;
    readonly opener: HTMLButtonElement;
    readonly overlay: HTMLElement;
    readonly page: Document;
    readonly typed?: string;
    readonly verb: string;
};

function confirming(asked: Confirming): void {
    const { opener, page, typed, verb } = asked;
    const verbButton = made(page, 'button', { type: 'button' }, [verb]);
    const field = made(page, 'input', { 'aria-label': 'Name', autocomplete: 'off' });
    const question = made(page, 'p', {}, [`${verb} the harness?`]);
    const cancel = made(page, 'button', { type: 'button' }, ['Cancel']);
    const shown =
        typed === undefined
            ? [question, cancel, verbButton]
            : [question, field, cancel, verbButton];
    const sheet = made(
        page,
        'div',
        { 'aria-label': `${verb} harness`, 'aria-modal': 'true', class: 'sheet', role: 'dialog' },
        shown,
    );
    const ready = (): boolean => typed === undefined || field.value === typed;
    const keyed = (event: KeyboardEvent): void => {
        if (event.key === 'Escape' || event.key === 'Enter') {
            event.preventDefault();
        }
        if (event.key === 'Escape') {
            closed(false);
        }
        if (event.key === 'Enter' && ready()) {
            closed(true);
        }
    };
    function closed(done: boolean): void {
        page.removeEventListener('keydown', keyed, true);
        sheet.remove();
        if (done) {
            page.body.dataset.done = verb;
        }
        if (done || !asked.careless) {
            opener.focus();
        }
    }
    verbButton.disabled = !ready();
    field.addEventListener('input', () => {
        verbButton.disabled = !ready();
    });
    verbButton.addEventListener('click', () => {
        closed(true);
    });
    page.addEventListener('keydown', keyed, true);
    asked.overlay.append(sheet);
    (typed === undefined ? verbButton : field).focus();
}

/** The self-test page of the harness, drawn in `page`, breaking the rules its address names. */
export function harness(page: Document, asked: URLSearchParams): void {
    const overlay = made(page, 'div', { id: 'ovl' });
    const openerOf = (verb: string, typed?: string): HTMLButtonElement => {
        const button = made(page, 'button', { type: 'button' }, [verb]);
        button.addEventListener('click', () => {
            const careless = asked.has('careless');
            confirming(
                typed === undefined
                    ? { careless, opener: button, overlay, page, verb }
                    : { careless, opener: button, overlay, page, typed, verb },
            );
        });
        return button;
    };
    const rows = ['Command post', 'Machines', 'Mac mini'].map((name) =>
        made(page, 'div', { class: 'row' }, [name]),
    );
    const cards = ['One card', 'Two cards', ...(asked.has('lone') ? ['Three cards'] : [])].map(
        (card) => made(page, 'div', { class: 'pcard' }, [card]),
    );
    const options = ['First choice', 'Second choice'].map((choice) =>
        made(page, 'option', {}, [choice]),
    );
    const many = Array.from({ length: 30 }, () => 'word').join(' ');
    const column: Node[] = [
        made(page, asked.has('bare') ? 'div' : 'h1', {}, ['Harness']),
        made(page, 'p', {}, ['The harness draws this page to prove itself.']),
        ...(asked.has('mac')
            ? [made(page, 'p', {}, ['On this', made(page, 'b', {}, ['Mac'])])]
            : []),
        ...(asked.has('wordy') ? [made(page, 'p', {}, [many])] : []),
        made(page, 'div', { class: 'pgrid' }, cards),
        made(page, 'div', { class: asked.has('moved') ? 'probe moved' : 'probe' }),
        made(page, 'span', { class: 'vh-only' }, ['hidden for sight']),
        made(page, 'span', { class: 'ghostly' }, ['transparent words here']),
        made(page, 'select', { 'aria-label': 'Choice' }, options),
        openerOf('Stop'),
        openerOf('Delete', 'harness'),
        ...(asked.has('wide') ? [made(page, 'div', { class: 'wide' })] : []),
    ];
    const side = made(page, 'nav', { 'aria-label': 'Pages', class: 'side' }, rows);
    const main = made(page, 'main', { class: 'pg' }, column);
    page.head.append(made(page, 'style', {}, [STYLE]));
    page.title = 'Spwn, the graphite harness';
    page.body.append(made(page, 'div', { class: 'win' }, [side, main]), overlay);
    if (asked.has('error')) {
        setTimeout(() => {
            throw new Error('the harness throws on purpose');
        }, 0);
    }
}

const ASKED = new URLSearchParams(globalThis.location.search);

if (ASKED.has('foundation')) {
    foundation(globalThis.document);
} else {
    harness(globalThis.document, ASKED);
}
