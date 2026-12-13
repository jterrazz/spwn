// invariant: the page of the graphite build until the shell lands (lot UI-3 replaces this file): a self-test page
// invariant: the harness measures against itself and runs its checks on. Each word of its address breaks one rule on
// invariant: purpose, so that a check is seen to catch it: `?moved` moves the probe by 4 px, `?mac` says a generic
// invariant: "Mac", `?wide` scrolls sideways, `?lone` leaves a card alone on its row, `?error` throws, `?bare` draws no
// invariant: h1, `?wordy` passes the word budget, and `?careless` loses the focus when a confirmation is cancelled.
const asked = new URLSearchParams(globalThis.location.search);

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

function made<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    attributes: Readonly<Record<string, string>>,
    ...inside: (Node | string)[]
): HTMLElementTagNameMap[K] {
    const element = document.createElement(tag);
    for (const [name, value] of Object.entries(attributes)) {
        element.setAttribute(name, value);
    }
    element.append(...inside);
    return element;
}

const overlay = made('div', { id: 'ovl' });

function confirming(opener: HTMLButtonElement, verb: string, typed?: string): void {
    const verbButton = made('button', { type: 'button' }, verb);
    const field = made('input', { 'aria-label': 'Name', autocomplete: 'off' });
    const sheet = made(
        'div',
        { 'aria-label': `${verb} harness`, 'aria-modal': 'true', class: 'sheet', role: 'dialog' },
        made('p', {}, `${verb} the harness?`),
        ...(typed === undefined ? [] : [field]),
        made('button', { type: 'button' }, 'Cancel'),
        verbButton,
    );
    const closed = (done: boolean): void => {
        document.removeEventListener('keydown', keyed, true);
        sheet.remove();
        if (done) {
            document.body.dataset.done = verb;
        }
        if (done || !asked.has('careless')) {
            opener.focus();
        }
    };
    const ready = (): boolean => typed === undefined || field.value === typed;
    verbButton.disabled = !ready();
    field.addEventListener('input', () => {
        verbButton.disabled = !ready();
    });
    verbButton.addEventListener('click', () => {
        closed(true);
    });
    function keyed(event: KeyboardEvent): void {
        if (event.key === 'Escape') {
            event.preventDefault();
            closed(false);
        }
        if (event.key === 'Enter') {
            event.preventDefault();
            if (ready()) {
                closed(true);
            }
        }
    }
    document.addEventListener('keydown', keyed, true);
    overlay.append(sheet);
    (typed === undefined ? verbButton : field).focus();
}

function opener(verb: string, typed?: string): HTMLButtonElement {
    const button = made('button', { type: 'button' }, verb);
    button.addEventListener('click', () => {
        confirming(button, verb, typed);
    });
    return button;
}

const cards = ['One card', 'Two cards', ...(asked.has('lone') ? ['Three cards'] : [])];
const select = made(
    'select',
    { 'aria-label': 'Choice' },
    made('option', {}, 'First choice'),
    made('option', {}, 'Second choice'),
);

document.head.append(made('style', {}, STYLE));
document.title = 'Spwn, the graphite harness';
document.body.append(
    made(
        'div',
        { class: 'win' },
        made(
            'nav',
            { 'aria-label': 'Pages', class: 'side' },
            ...['Command post', 'Machines', 'Mac mini'].map((name) =>
                made('div', { class: 'row' }, name),
            ),
        ),
        made(
            'main',
            { class: 'pg' },
            asked.has('bare') ? made('div', {}, 'Harness') : made('h1', {}, 'Harness'),
            made('p', {}, 'The harness draws this page to prove itself.'),
            ...(asked.has('mac') ? [made('p', {}, 'This Mac is generic.')] : []),
            ...(asked.has('wordy') ? [made('p', {}, Array.from({ length: 30 }, () => 'word').join(' '))] : []),
            made('div', { class: 'pgrid' }, ...cards.map((card) => made('div', { class: 'pcard' }, card))),
            made('div', { class: asked.has('moved') ? 'probe moved' : 'probe' }),
            made('span', { class: 'vh-only' }, 'hidden for sight'),
            made('span', { class: 'ghostly' }, 'transparent words here'),
            select,
            opener('Stop'),
            opener('Delete', 'harness'),
            ...(asked.has('wide') ? [made('div', { class: 'wide' })] : []),
        ),
    ),
    overlay,
);

if (asked.has('error')) {
    setTimeout(() => {
        throw new Error('the harness throws on purpose');
    }, 0);
}
