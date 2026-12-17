import { useMemo, useState } from 'react';
import type { ReactElement } from 'react';

import type { Fleet } from '../../../../application/fleet/gateway.ts';

// invariant: a renewed read or navigation cannot remove the latest answer. A digest challenge
// belongs to the next question, which already displays its words.
export function useResults(source: Fleet): readonly [Fleet, null | ReactElement] {
    const [said, show] = useState('');
    const fleet = useMemo<Fleet>(
        () => ({
            ...source,
            run: async (call, answer) => {
                const ran = await source.run(call, answer);
                if (ran.kind === 'done' || ran.seen === undefined) {
                    show(ran.said);
                }
                return ran;
            },
        }),
        [source],
    );
    return [
        fleet,
        said === '' ? null : (
            <aside aria-label="Action result" className="act-result">
                <span>{said}</span>
                <button
                    className="btn sm"
                    onClick={() => {
                        show('');
                    }}
                    type="button"
                >
                    Dismiss
                </button>
            </aside>
        ),
    ];
}
