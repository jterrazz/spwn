import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactElement } from 'react';

import type { Answer, Fleet, Ran } from '../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import { working } from '../../../../application/gateway/work.ts';

type Asked = { readonly answer: Answer; readonly call: Call };

// invariant: each check has its own request, so none ends another and leaving a page ends none. One asked again
// invariant: answers whoever pressed first, and the retry of one that got no answer leaves with its page.
function checksOf(source: Fleet, begin: (work: () => Promise<void>) => void) {
    const over = new Set<AbortController>();
    async function run({ answer, call }: Asked, show: (said: string) => void): Promise<Ran> {
        const { promise, reject, resolve } = Promise.withResolvers<Ran>();
        let current: AbortController | undefined;
        function ask() {
            current?.abort();
            const mine = new AbortController();
            current = mine;
            begin(async () => {
                try {
                    const ran = await source.run(call, answer, {
                        reopen: ask,
                        signal: mine.signal,
                    });
                    if (!mine.signal.aborted) {
                        over.add(mine);
                        show(ran.said);
                        resolve(ran);
                    }
                } catch (error) {
                    reject(error);
                }
            });
        }
        ask();
        return await promise;
    }
    function left() {
        for (const one of over) {
            one.abort();
        }
        over.clear();
    }
    return { left, run };
}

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
    const checks = useMemo(() => checksOf(source, begin), [begin, source]);
    useEffect(() => {
        globalThis.addEventListener('hashchange', checks.left);
        return () => {
            globalThis.removeEventListener('hashchange', checks.left);
        };
    }, [checks]);
    const fleet = useMemo<Fleet>(
        () => ({
            ...source,
            run: async (call, answer, given, progress) => {
                if (progress) {
                    return await source.run(call, answer, given, progress);
                }
                if (call.name === 'checks.run' || call.name === 'devices.reach') {
                    return await checks.run({ answer, call }, show);
                }
                const ran = await source.run(call, answer);
                if (
                    ran.kind === 'done' ||
                    (ran.seen === undefined && call.name !== 'machines.create')
                ) {
                    show(ran.said);
                }
                return ran;
            },
        }),
        [checks, source],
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
