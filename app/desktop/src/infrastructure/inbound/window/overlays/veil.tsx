import { useState } from 'react';
import type { ReactElement } from 'react';

import { veiled } from '../../../../application/fleet/veiled.ts';

// value: a value of the act nobody should read over a shoulder: hidden in every sentence until the owner asks to see it.
export type Veil = {
    readonly hides: boolean;
    readonly over: (said: string) => string;
    readonly shown: boolean;
    readonly toggle: () => void;
};

export function useVeil(secret: string | undefined): Veil {
    const [shown, show] = useState(false);
    return {
        hides: secret !== undefined,
        over: (said) => (secret === undefined || shown ? said : veiled(said, secret)),
        shown,
        toggle: () => {
            show((was) => !was);
        },
    };
}

// value: under the command: that its value is hidden, that Copy still takes the exact line, and the way to look at it.
export function Veiled({ veil }: { readonly veil: Veil }): null | ReactElement {
    return veil.hides ? (
        <p className="hint">
            {veil.shown
                ? 'The value is shown. '
                : 'The value is hidden. Copy takes the exact command. '}
            <button className="lnk" onClick={veil.toggle} type="button">
                {veil.shown ? 'Hide' : 'Show'}
            </button>
        </p>
    ) : null;
}
