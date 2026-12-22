import { useMemo, useState } from 'react';
import type { ReactElement } from 'react';

import type { Fleet } from '../../../../application/fleet/gateway.ts';

// invariant: a renewed read or navigation cannot remove the latest answer. A digest challenge
// belongs to the next question. The Spawn sheet shows its refusal with retry details.
export function useResults(
    source: Fleet,
): readonly [Fleet, null | ReactElement, (message: string) => void] {
    const [said, show] = useState('');
    const fleet = useMemo<Fleet>(
        () => ({
            ...source,
            run: async (call, answer, progress) => {
                const ran = await source.run(call, answer, progress);
                if (progress) {
                    return ran;
                }
                if (
                    ran.kind === 'done' ||
                    (ran.seen === undefined && call.name !== 'machines.create')
                ) {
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
        show,
    ];
}
