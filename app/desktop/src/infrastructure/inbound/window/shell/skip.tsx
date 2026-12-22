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

export function focusHeading(): void {
    globalThis.setTimeout(() => {
        const heading = document.querySelector<HTMLElement>('.in h1');
        if (heading !== null) {
            heading.tabIndex = -1;
            heading.classList.add('pgfoc');
            heading.focus({ preventScroll: true });
        }
    }, 0);
}
