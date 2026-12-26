import type { ReactElement } from 'react';

import { focusHeading } from './holding.ts';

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
