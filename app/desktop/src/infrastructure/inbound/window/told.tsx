import type { ReactElement } from 'react';

import type { Told as Said } from './desk.ts';

/**
 * What the last call became, in the words it was answered with, drawn at the root of the window, after the Guide and
 * every sheet and on a layer above their veil, so neither its blur nor its inertness ever hides it (amendment 136 (c)).
 */
export function Told({ told }: { readonly told: Said }): ReactElement {
    return (
        <span className="told" data-state={told.state} role="status">
            {told.says}
        </span>
    );
}
