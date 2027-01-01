// invariant: the page of the proof build: on an address that names a route (`#/overview`) the shell of the new window, composed on the fixture with its overlays
// invariant: and every page and tab built, and on `?unserved#/overview` on the fixture answering as the engine does today, every field no call serves unserved, on
// invariant: `?crowd#/overview` on the fixture with twenty machines, on `?handmade=gone#/machine/mac-mini/machinefile` on a plugin whose file was deleted or
// invariant: changed by hand, on `?real&store#/library` on the Library of this tree's store, on `?real&kept#/machines` on the list kept at the last opening, which
// invariant: an engine then answers (`watched.ts`), on `?real&signs#/machine/dev/accounts` on sign-ins that wait at their page (`signing.ts`), on `?real&long#/journal` on a journal of a
// invariant: thousand lines and on `?real&late=300#/journal` on an engine whose words come late (`loaded.ts`), and on `?guide#/overview` with the Guide of the first launch over it, staged by the other words of the address
// invariant: (`guided.ts`), and on `?real&folders=two#/build` on folders the owner opened (`foldered.ts`), where `&saving=ok` saves a draft (`saving.ts`); on any other address the harness's self-test page, which the harness measures against itself and runs its checks on. Each word of its
// invariant: address breaks one rule on purpose, so that a check is seen to catch it: `?moved` moves the probe by 4 px, `?mac` says a generic "Mac" glued to the
// invariant: word before it in the markup, `?wide` scrolls sideways, `?lone` leaves a card alone on its row, `?error` throws, `?styled` draws a style sheet in its
// invariant: column, `?bare` draws no h1, `?wordy` passes the word budget, and `?careless` loses the focus when a confirmation is cancelled. `?foundation` draws
// invariant: instead the specimen of the components of the design system (`foundation.ts`).
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';

import { working } from '../../../src/application/gateway/work.ts';
import { documents } from '../../../src/composition/documents.ts';
import { Overlaid } from '../../../src/infrastructure/inbound/window/overlays/overlaid.tsx';
import { Guide } from '../../../src/infrastructure/inbound/window/pages/guide/guide.tsx';
import { DraftWindow } from '../../../src/infrastructure/inbound/window/shell/draft-window.tsx';
import { registered } from '../../../src/infrastructure/inbound/window/shell/modules.ts';
import type {
    PageModule,
    TabModule,
} from '../../../src/infrastructure/inbound/window/shell/modules.ts';
import type { Timer } from '../../../src/infrastructure/outbound/engine/watched.ts';
import { fixtureFleet } from '../../../src/infrastructure/outbound/fixture/fleet.ts';
import { realFleet } from '../../../src/infrastructure/outbound/fixture/real.ts';
import { stagedBy } from './composed.ts';
import { crowded } from './crowd.ts';
import { foundation } from './foundation.ts';
import { guided } from './guided.ts';
import { handmade } from './handmade.ts';
import { loadedBy } from './loaded.ts';
import { signingBy } from './signing.ts';
import { stalledBy } from './stalled.ts';
import { stored } from './stored.ts';
import { keptBy } from './watched.ts';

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
        if (!done && !asked.careless && typed !== undefined) {
            // value: the typed question gives the focus back on the next paint, as a redrawn page can.
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    opener.focus();
                });
            });
        } else if (done || !asked.careless) {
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

function failAfterMeasurement(main: HTMLElement): void {
    const page = main.ownerDocument;
    page.addEventListener(
        'measured',
        () => {
            setTimeout(() => {
                main.append(made(page, 'div', { class: 'wide' }));
                throw new Error('the harness throws late on purpose');
            }, 300);
        },
        { once: true },
    );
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
        ...(asked.has('styled') ? [made(page, 'style', {}, ['.styled { margin: 0; }'])] : []),
    ];
    const side = made(page, 'nav', { 'aria-label': 'Pages', class: 'side' }, rows);
    const main = made(page, 'main', { class: 'pg' }, column);
    page.head.append(made(page, 'style', {}, [STYLE]));
    page.title = 'Spwn, the harness';
    page.body.append(made(page, 'div', { class: 'win' }, [side, main]), overlay);
    if (asked.has('error')) {
        setTimeout(() => {
            throw new Error('the harness throws on purpose');
        }, 0);
    }
    if (asked.has('late')) {
        failAfterMeasurement(main);
    }
}

const PAGES = import.meta.glob<PageModule>(
    '../../../src/infrastructure/inbound/window/pages/*/page.tsx',
    {
        eager: true,
        import: 'module',
    },
);
const TABS = import.meta.glob<TabModule>(
    '../../../src/infrastructure/inbound/window/tabs/*/tab.tsx',
    {
        eager: true,
        import: 'module',
    },
);

const variantOf = (calm: boolean) => (ASKED.has('unserved') ? 'unserved' : calm ? 'calm' : 'drawn');

const timer: Timer = {
    after: (ms, then) => {
        const waiting = globalThis.setTimeout(then, ms);
        return () => {
            globalThis.clearTimeout(waiting);
        };
    },
    now: () => new Date(),
};

async function shell(page: Document): Promise<void> {
    const root = page.createElement('div');
    // value: the mount draws no box, so the frame fills the page as the demo's `.root` fills its body.
    root.style.display = 'contents';
    page.body.append(root);
    page.title = 'Spwn';
    // value: the demo's calm preview (`#/overview?calm=1`, F11 A) is the fleet when nothing is wrong: its fixture.
    const calm =
        new URLSearchParams(globalThis.location.hash.split('?')[1] ?? '').get('calm') === '1';
    const signs = signingBy(ASKED.has('signs'));
    const inner =
        'wrap' in signs
            ? signs.wrap
            : ASKED.has('store')
              ? stored
              : stalledBy(ASKED.get('stall'), timer);
    const staged = stagedBy(ASKED);
    const drawn = ASKED.has('real')
        ? realFleet(timer, {
              macs: {
                  held: ASKED.get('real') ?? undefined,
                  linked: ASKED.get('linked') ?? undefined,
              },
              uncounted: ASKED.has('uncounted'),
              ...signs,
              wrap: loadedBy(ASKED, timer, inner),
              ...keptBy(ASKED.get('kept')),
              ...staged.engine,
          })
        : fixtureFleet({
              timer,
              variant: variantOf(calm),
          });
    const byHand = ASKED.get('handmade');
    const told = byHand === null ? drawn : handmade(drawn, byHand);
    const fleet = ASKED.has('crowd') ? crowded(told) : told;
    const guide = ASKED.has('guide') ? await guided(ASKED, fleet) : undefined;
    const work = working(globalThis.reportError);
    const over = guide === undefined ? null : createElement(Guide, { begin: work.begin, ...guide });
    const windowed = createElement(
        Overlaid,
        {
            clock: () => Date.now(),
            fleet,
            ...staged.app,
            pages: registered(PAGES),
            tabs: registered(TABS),
        },
        over,
    );
    createRoot(root).render(createElement(DraftWindow, { documents, children: windowed }));
}

const ASKED = new URLSearchParams(globalThis.location.search);

if (ASKED.has('native')) {
    await import('./native.ts');
} else if (globalThis.location.hash.startsWith('#/')) {
    await shell(globalThis.document);
} else if (ASKED.has('foundation')) {
    foundation(globalThis.document);
} else {
    harness(globalThis.document, ASKED);
}
