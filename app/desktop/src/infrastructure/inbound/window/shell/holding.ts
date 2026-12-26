// value: who the focus is owed to until the person moves it themselves: the control that opened a layer now closed, or,
// value: with none, the title of the page. `from` is what opened a page not drawn yet, and holds the focus until it is.
// value: `giving` while the rule itself moves the focus, which is then no choice of the person.
type Owed = {
    readonly end: () => void;
    from: Element | null;
    giving: boolean;
    opener: HTMLElement | null;
};

// value: said on the document when another focus is owed, which ends the last one; and asked of it, refused by what
// value: owes the focus to the title.
const OWED = 'focus-owed';
const FREE = 'title-free';

// value: a raised layer, a sheet, a menu or the palette, and what it can focus.
const LAYER = ':is(#ovl, #pal) [aria-modal="true"]';
export const FOCUSABLE =
    'button:not([disabled]),input:not([disabled]),select,summary,[tabindex="0"]';

const titleNow = (): HTMLElement | null => document.querySelector<HTMLElement>('.in h1');

// value: whether the title of the page holds the focus, as it does once a page has just opened.
export function titleHeld(): boolean {
    const title = titleNow();
    return title !== null && document.activeElement === title;
}

const isTitleOwed = (): boolean => !document.dispatchEvent(new Event(FREE, { cancelable: true }));

// value: whether the title holds the focus, or takes it as soon as the page draws one.
export const titleKept = (): boolean => titleHeld() || isTitleOwed();

const wordsOf = (one: HTMLElement): string =>
    (one.getAttribute('aria-label') ?? one.textContent).trim();

// value: the name beside a control, which tells the "Sign in" of one row from that of the next.
const besideOf = (one: HTMLElement): string | undefined =>
    one.parentElement?.querySelector('b')?.textContent;

// value: the opener as it is drawn now: drawn new since, it is the one with its id, or the only one with its words,
// value: beside the same name.
function drawnNow(opener: HTMLElement): HTMLElement | undefined {
    if (opener.isConnected) {
        return opener;
    }
    if (opener.id !== '') {
        return document.querySelector<HTMLElement>(`#${CSS.escape(opener.id)}`) ?? undefined;
    }
    const alike = [...document.querySelectorAll<HTMLElement>(opener.tagName)].filter(
        (one) =>
            wordsOf(one) === wordsOf(opener) &&
            (opener.parentElement === null || besideOf(one) === besideOf(opener)),
    );
    return alike.length === 1 ? alike[0] : undefined;
}

function openerNow({ opener }: Owed): HTMLElement | null {
    const now = opener === null ? undefined : drawnNow(opener);
    const usable = now !== undefined && now.offsetParent !== null && !now.matches(':disabled');
    return usable ? now : null;
}

function give(owed: Owed, one: HTMLElement): void {
    owed.giving = true;
    one.focus({ preventScroll: true });
    owed.giving = false;
}

// value: whether nothing the person chose has the focus: what held it went, closed, or opened this page, or the title
// value: holds it for an opener.
function isLoose({ from, opener }: Owed): boolean {
    const active = document.activeElement;
    return (
        active === null ||
        active === document.body ||
        active === from ||
        active.matches(':disabled') ||
        (opener !== null && titleHeld())
    );
}

// invariant: a layer still drawn, or opened by the answer to the last one, keeps the focus: the page behind never takes
// invariant: it. Else the opener has it as soon as it can, and the title until then.
function settle(owed: Owed): void {
    const layer = document.querySelector<HTMLElement>(LAYER);
    if (layer !== null) {
        if (!layer.contains(document.activeElement)) {
            layer.querySelector<HTMLElement>(FOCUSABLE)?.focus();
        }
        return;
    }
    if (!isLoose(owed)) {
        return;
    }
    const opener = openerNow(owed);
    const title = titleNow();
    if (opener !== null) {
        give(owed, opener);
    } else if (title !== null && !titleHeld()) {
        title.tabIndex = -1;
        give(owed, title);
    }
}

// value: what the person does ends what is owed: a press anywhere, or the focus they took elsewhere. A key first takes
// value: out of it both controls it knows, so that no key they press at once lands on another than it was meant for.
function heard(owed: Owed, signal: AbortSignal): void {
    const within = { capture: true, signal };
    document.addEventListener(OWED, owed.end, { signal });
    document.addEventListener(
        FREE,
        (asked) => {
            if (owed.opener === null) {
                asked.preventDefault();
            }
        },
        { signal },
    );
    document.addEventListener('pointerdown', owed.end, within);
    document.addEventListener(
        'keydown',
        () => {
            owed.opener = null;
            owed.from = null;
        },
        within,
    );
    document.addEventListener(
        'focusin',
        ({ target }) => {
            const inLayer = target instanceof Element && target.closest('#ovl, #pal') !== null;
            if (!owed.giving && !inLayer && target !== titleNow()) {
                owed.end();
            }
        },
        within,
    );
}

// invariant: one rule gives the focus on every page, with no delay: a page that opens owes it to its title, a layer that
// invariant: closes to its opener. A page draws its title new when its data comes, and a control opens again when its act
// invariant: ends, so what is owed is given at each change of the page, and only while nothing else holds the focus.
function owe(opener: HTMLElement | null, from: Element | null = null): void {
    document.dispatchEvent(new Event(OWED));
    const listening = new AbortController();
    const owed: Owed = {
        end: () => {
            listening.abort();
            changes.disconnect();
        },
        from,
        giving: false,
        opener,
    };
    const changes = new MutationObserver(() => {
        settle(owed);
    });
    heard(owed, listening.signal);
    changes.observe(document.body, {
        attributeFilter: ['disabled'],
        childList: true,
        subtree: true,
    });
    settle(owed);
}

// invariant: the title of a page just opened takes the focus from whatever opened it, as soon as it is drawn.
export function focusHeading(): void {
    owe(null, document.activeElement);
}

// invariant: a closed overlay gives the focus back to its opener, or leaves it to the title of the page it opened.
export function returned(opener: HTMLElement | null): void {
    owe(titleHeld() ? null : opener);
}
