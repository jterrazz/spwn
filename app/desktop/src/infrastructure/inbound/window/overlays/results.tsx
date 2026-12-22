import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactElement } from 'react';

import type { Answer, Fleet, Offer, Ran } from '../../../../application/fleet/gateway.ts';
import type { Call, Image } from '../../../../application/fleet/model.ts';
import { working } from '../../../../application/gateway/work.ts';
import { CommandLine } from './command.tsx';
import { Offered } from './offered.tsx';
import { useRoom } from './room.ts';

// value: what leads on from a result: an act of the window, or a line to run in a terminal.
type Next = { readonly command?: string | undefined; readonly offer?: Offer | undefined };
type Report = (said: string, next?: Next) => void;
// value: `count` tells one result from the next, though both say the same.
type Told = Next & { readonly count: number; readonly said: string };
type Leading = {
    readonly copy: (line: string) => void;
    readonly images: readonly Image[] | undefined;
    readonly perform: (call: Call) => void;
};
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

// value: what the last act became, with the act that leads on from it when there is one.
function Notice({
    copy,
    images,
    perform,
    show,
    source,
    told: { command, count, offer, said },
}: Leading & {
    readonly show: Report;
    readonly source: Fleet;
    readonly told: Told;
}): null | ReactElement {
    const room = useRoom();
    return said === '' ? null : (
        <aside aria-label="Action result" className="act-result" ref={room}>
            <span>{said}</span>
            {command === undefined ? null : <CommandLine command={{ line: command }} copy={copy} />}
            {offer === undefined ? null : (
                <Offered
                    images={images}
                    key={count}
                    offer={offer}
                    perform={perform}
                    show={show}
                    source={source}
                />
            )}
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
    );
}

// invariant: a renewed read or navigation cannot remove the latest answer. A digest challenge
// belongs to the next question. The Spawn sheet shows its refusal with retry details.
export function useResults(
    source: Fleet,
): readonly [Fleet, (leading: Leading) => ReactElement, Report, (message: string) => void] {
    const [told, setTold] = useState<Told>({ count: 0, said: '' });
    const show = useCallback<Report>((said, next) => {
        setTold(({ count }) => ({ ...next, count: count + 1, said }));
    }, []);
    const withdraw = useCallback((message: string) => {
        setTold((now) => (now.said === message ? { count: now.count, said: '' } : now));
    }, []);
    const { begin } = useMemo(
        () =>
            working((error) => {
                show(error instanceof Error ? error.message : String(error));
            }),
        [show],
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
                    show(ran.said, {
                        command: ran.kind === 'refused' ? ran.command : undefined,
                        offer: ran.offer,
                    });
                }
                return ran;
            },
        }),
        [checks, show, source],
    );
    return [
        fleet,
        (leading) => <Notice {...leading} show={show} source={source} told={told} />,
        show,
        withdraw,
    ];
}
