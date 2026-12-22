import { useCallback, useMemo, useState } from 'react';
import type { ReactElement } from 'react';

import type { Fleet } from '../../../../application/fleet/gateway.ts';
import { working } from '../../../../application/gateway/work.ts';
import { useAttempt } from '../parts/review.ts';

function Result({
    dismiss,
    said,
}: {
    readonly dismiss: () => void;
    readonly said: string;
}): ReactElement {
    return (
        <aside aria-label="Action result" className="act-result">
            <span>{said}</span>
            <button className="btn sm" onClick={dismiss} type="button">
                Dismiss
            </button>
        </aside>
    );
}

// invariant: a renewed read or navigation cannot remove the latest answer. A digest challenge
// belongs to the next question. The Spawn sheet shows its refusal with retry details.
export function useResults(
    source: Fleet,
): readonly [Fleet, null | ReactElement, (message: string) => void, (message: string) => void] {
    const { start } = useAttempt();
    const [said, show] = useState('');
    const withdraw = useCallback((message: string) => {
        show((now) => (now === message ? '' : now));
    }, []);
    const { begin } = useMemo(
        () =>
            working((error) => {
                show(error instanceof Error ? error.message : String(error));
            }),
        [],
    );
    const fleet = useMemo<Fleet>(
        () => ({
            ...source,
            run: async (call, answer, given, progress) => {
                if (progress) {
                    return await source.run(call, answer, given, progress);
                }
                const attempt =
                    call.name === 'checks.run' || call.name === 'devices.reach'
                        ? start(() => {
                              begin(async () => await fleet.run(call, answer));
                          })
                        : undefined;
                const ran = await source.run(call, answer, attempt);
                if (attempt?.signal.aborted === true) {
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
        [begin, source, start],
    );
    return [
        fleet,
        said === '' ? null : (
            <Result
                dismiss={() => {
                    show('');
                }}
                said={said}
            />
        ),
        show,
        withdraw,
    ];
}
