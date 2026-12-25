import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactElement } from 'react';

import type { Answer, Fleet, Offer, Ran } from '../../../../application/fleet/gateway.ts';
import type { Call, Image } from '../../../../application/fleet/model.ts';
import { list } from '../../../../application/fleet/viewed.ts';
import { working } from '../../../../application/gateway/work.ts';
import { Offered } from './offered.tsx';
import { useRoom } from './room.ts';

// value: what leads on from a result: an act of the window, or a line to run in a terminal.
type Next = { readonly offer?: Offer | undefined; readonly on?: readonly string[] };
type Report = (said: string, next?: Next) => void;
// value: `count` tells one result from the next, though both say the same.
// value: `on`, the machines or the devices the act was on.
type Told = Next & {
    readonly count: number;
    readonly on?: readonly string[];
    readonly said: string;
};
type Leading = {
    readonly images: readonly Image[] | undefined;
    readonly perform: (call: Call) => void;
};
// value: the inputs of a call that name what it is on.
const PLACES = ['for', 'machine', 'machines', 'name', 'names'];

// value: a setting and an automation are named too, by an input that names no machine.
const placesOf = (call: Call): readonly string[] =>
    PLACES.filter((key) => key !== 'name' || call.name.startsWith('machines.')).flatMap((key) =>
        list(call, key),
    );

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
                        show(ran.said, { on: placesOf(call) });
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
    told: { count, offer, said },
}: Leading & {
    readonly show: Report;
    readonly source: Fleet;
    readonly told: Told;
}): null | ReactElement {
    const room = useRoom();
    return said === '' ? null : (
        <aside aria-label="Action result" className="act-result" ref={room}>
            <span>{said}</span>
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

// value: the last result told, and what tells one or takes it away.
function useTold() {
    const [told, setTold] = useState<Told>({ count: 0, said: '' });
    const show = useCallback<Report>((said, next) => {
        setTold(({ count }) => ({ ...next, count: count + 1, said }));
    }, []);
    // invariant: what an act became is no longer so once another begins on the same machine.
    const begun = useCallback((on: readonly string[]) => {
        setTold((now) =>
            now.on?.some((one) => on.includes(one)) === true ? { count: now.count, said: '' } : now,
        );
    }, []);
    const withdraw = useCallback((message: string) => {
        setTold((now) => (now.said === message ? { count: now.count, said: '' } : now));
    }, []);
    return { begun, show, told, withdraw };
}

// invariant: a renewed read or navigation cannot remove the latest answer. A digest challenge
// belongs to the next question. The Spawn sheet shows its refusal with retry details.
export function useResults(
    source: Fleet,
): readonly [Fleet, (leading: Leading) => ReactElement, Report, (message: string) => void] {
    const { begun, show, told, withdraw } = useTold();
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
                begun(placesOf(call));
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
                        offer: ran.offer,
                        on: placesOf(call),
                    });
                }
                return ran;
            },
        }),
        [begun, checks, show, source],
    );
    return [
        fleet,
        (leading) => <Notice {...leading} show={show} source={source} told={told} />,
        show,
        withdraw,
    ];
}
