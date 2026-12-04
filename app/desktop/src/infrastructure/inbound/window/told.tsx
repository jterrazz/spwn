import type { ReactElement } from 'react';

import type { Told as Said } from './desk.ts';

/**
 * What the last call became, in the words it was answered with, drawn at the root of the window, after the Guide and
 * every sheet and on a layer above their veil, so neither its blur nor its inertness ever hides it (amendment 136 (c)).
 * A refusal stays until the next act, or until it is dismissed by the button beside it (QA-REAL part 3, R13), which
 * is no word of what it says.
 */
export function Told({
    dismiss,
    told,
}: {
    readonly dismiss?: () => void;
    readonly told: Said;
}): ReactElement {
    return (
        <>
            <span className="told" data-state={told.state} role="status">
                {told.says}
            </span>
            {told.state === 'refused' && dismiss !== undefined ? (
                <button
                    aria-label="Dismiss"
                    className="told-x"
                    onClick={() => {
                        dismiss();
                    }}
                    type="button"
                >
                    ×
                </button>
            ) : undefined}
        </>
    );
}
