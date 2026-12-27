import { useCallback, useEffect, useMemo } from 'react';
import type { ReactElement } from 'react';

import { failedOf } from '../../../../application/fleet/gateway.ts';
import type { Answer, Fleet, Ran } from '../../../../application/fleet/gateway.ts';
import type { Call, Image } from '../../../../application/fleet/model.ts';
import { working } from '../../../../application/gateway/work.ts';
import { Worded } from '../parts/worded.tsx';
import { Beginning } from '../shell/context.tsx';
import { Leaving } from './leaving.tsx';
import { Offered } from './offered.tsx';
import { useRoom } from './room.ts';
import { useTold } from './told.ts';
import type { Failing, Report, Told } from './told.ts';

type Leading = {
    readonly images: readonly Image[] | undefined;
    readonly perform: (call: Call) => void;
};
type Asked = { readonly answer: Answer; readonly call: Call };

// invariant: each check has its own request, so none ends another and leaving a page ends none. One asked again
// invariant: answers whoever pressed first, and the retry of one that got no answer leaves with its page.
function checksOf(source: Fleet, begin: (work: () => Promise<void>) => void) {
    const over = new Set<AbortController>();
    async function run({ answer, call }: Asked, show: Report): Promise<Ran> {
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
                        show(ran.said, { call, failed: failedOf(ran) });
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
    images,
    perform,
    show,
    source,
    told: { count, failed, offer, said },
    withdraw,
}: Leading & {
    readonly show: Report;
    readonly source: Fleet;
    readonly told: Told;
    readonly withdraw: (count: number) => void;
}): ReactElement {
    const leave = useCallback(() => {
        withdraw(count);
    }, [count, withdraw]);
    return (
        <Leaving leave={leave} leaves={failed !== true && offer === undefined}>
            <span>
                <Worded said={said} />
            </span>
            {offer === undefined ? null : (
                <Offered
                    images={images}
                    offer={offer}
                    perform={perform}
                    show={(next) => {
                        withdraw(count);
                        show(next, { failed: true });
                    }}
                    source={source}
                />
            )}
            <button className="btn sm" onClick={leave} type="button">
                Dismiss
            </button>
        </Leaving>
    );
}

// invariant: what is still to be read stands in one column, the newest first, and none covers another.
function Notices({
    all,
    ...given
}: Leading & {
    readonly all: readonly Told[];
    readonly show: Report;
    readonly source: Fleet;
    readonly withdraw: (count: number) => void;
}): null | ReactElement {
    const room = useRoom();
    return all.length === 0 ? null : (
        <section aria-label="Results" className="act-results" ref={room}>
            {all.map((told) => (
                <Notice {...given} key={told.count} told={told} />
            ))}
        </section>
    );
}

// invariant: a renewed read or navigation cannot remove the latest answer. A digest challenge
// belongs to the next question. The Spawn sheet shows its refusal with retry details.
export function useResults(
    source: Fleet,
): readonly [Fleet, (leading: Leading) => ReactElement, Failing, (message: string) => void] {
    const { all, begun, report, show, withdraw } = useTold();
    const { begin } = useMemo(
        () =>
            working((error) => {
                report(error instanceof Error ? error.message : String(error));
            }),
        [report],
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
                begun(call);
                if (progress) {
                    return await source.run(call, answer, given, progress);
                }
                if (call.name === 'checks.run' || call.name === 'devices.reach') {
                    return await checks.run({ answer, call }, show);
                }
                const ran = await source.run(call, answer);
                if (
                    ran.kind === 'done' ||
                    (ran.seen === undefined &&
                        ran.again === undefined &&
                        call.name !== 'machines.create')
                ) {
                    show(ran.said, {
                        call,
                        failed: failedOf(ran),
                        offer: ran.offer,
                    });
                }
                return ran;
            },
        }),
        [begun, checks, show, source],
    );
    return [
        fleet,
        (leading) => (
            <Beginning.Provider value={begin}>
                <Notices {...leading} all={all} show={show} source={source} withdraw={withdraw} />
            </Beginning.Provider>
        ),
        report,
        withdraw,
    ];
}
