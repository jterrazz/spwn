import type { ReactElement } from 'react';

export function Skip(): ReactElement {
    return (
        <a
            className="skip"
            href="#main"
            onClick={(event) => {
                event.preventDefault();
                focusHeading();
            }}
        >
            Skip to content
        </a>
    );
}

const titleNow = (): HTMLElement | null => document.querySelector<HTMLElement>('.in h1');

// value: whether the title of the page holds the focus, as it does once a page has just opened.
export function titleHeld(): boolean {
    const title = titleNow();
    return title !== null && document.activeElement === title;
}

function held(): boolean {
    const title = titleNow();
    if (title !== null) {
        title.tabIndex = -1;
        title.focus({ preventScroll: true });
    }
    return titleHeld();
}

// invariant: the title takes the focus at once. It takes it again a turn later only when it could not, or when the
// invariant: title was drawn new and nothing holds it: a control somebody reached since keeps it, and hears their key.
export function focusHeading(): void {
    const taken = held();
    globalThis.setTimeout(() => {
        const active = document.activeElement;
        if (!taken || active === null || active === document.body) {
            held();
        }
    }, 0);
}
