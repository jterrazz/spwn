import { useEffect, useRef, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';

import { verbOf } from '../../../../../application/fleet/commands.ts';
import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { Call, Need, Operation } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { needsOf } from '../../../../../application/fleet/rules.ts';
import { parsed } from '../../../../../application/routes/route.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import { Icon } from '../../parts/icons.tsx';
import { heldOf, NeedRow, ResolvedNeed } from '../../parts/need.tsx';
import type { Verb } from '../../parts/need.tsx';
import { usePage } from '../../shell/context.tsx';

// value: how long a need met stays drawn, its dot a check, before its row folds away (UI-SPEC §6).
export const GONE_MS = 900;

export type Around = {
    readonly act: (call: Call) => void;
    readonly names: Readonly<Record<string, string>>;
    readonly open: (route: Route) => void;
    readonly operations: readonly Operation[];
};

const nameOf = (around: Around, id: string): string => around.names[id] ?? id;

function verbOfNeed(need: Need, around: Around, fleet: Fleet): Verb {
    const { resolution } = need;
    if (resolution.kind === 'place') {
        return { place: resolution.where };
    }
    if (resolution.kind === 'go') {
        return {
            label: resolution.verb,
            press: () => {
                around.open(parsed(resolution.route).route);
            },
        };
    }
    const busy =
        need.machine !== undefined &&
        around.operations.some((one) => one.target === need.machine && one.ended === undefined);
    return {
        disabled: busy,
        held: heldOf(fleet, resolution.call),
        label: servedOf(resolution.verb) ?? verbOf(resolution.call) ?? resolution.call.name,
        press: () => {
            around.act(resolution.call);
        },
    };
}

function Subject({ around, need }: { readonly around: Around; readonly need: Need }): ReactNode {
    const { machine } = need;
    if (machine === undefined) {
        return need.text;
    }
    return (
        <>
            <button
                className="nbtn plain"
                onClick={() => {
                    around.open({ machine, page: 'machine', tab: 'overview' });
                }}
                style={{ display: 'inline-flex', height: 'auto' }}
                type="button"
            >
                <span className="nm">{nameOf(around, machine)}</span>
            </button>
            {`: ${need.text}`}
        </>
    );
}

export function NeedLine({
    around,
    need,
}: {
    readonly around: Around;
    readonly need: Need;
}): ReactElement {
    const { fleet } = usePage();
    const { alternative } = need;
    return (
        <NeedRow
            alternative={
                alternative === undefined
                    ? undefined
                    : {
                          label: alternative.label,
                          press: () => {
                              around.open(parsed(alternative.route).route);
                          },
                      }
            }
            now={need.band === 'now'}
            sentence={need.sentence}
            subject={<Subject around={around} need={need} />}
            verb={verbOfNeed(need, around, fleet)}
            why={`Why: ${need.text}`}
        />
    );
}

// invariant: what can wait folds into one line, "and N later"; unfolded it shows Soon, then Can wait, each band only
// when it holds a need.
export function Later({
    around,
    needs,
}: {
    readonly around: Around;
    readonly needs: readonly Need[];
}): null | ReactElement {
    const [shown, show] = useState(false);
    const ordered = needsOf(needs);
    if (ordered.later === 0) {
        return null;
    }
    const toggle = (): void => {
        show((was) => !was);
    };
    if (!shown) {
        return (
            <button aria-expanded="false" className="later" onClick={toggle} type="button">
                <Icon name="chev" />
                {`${String(ordered.later)} later`}
            </button>
        );
    }
    const bands = [
        ['Soon', ordered.soon],
        ['Can wait', ordered.wait],
    ] as const;
    return (
        <>
            <button aria-expanded="true" className="later" onClick={toggle} type="button">
                <Icon name="down" />
                Hide what can wait
            </button>
            {bands.map(([title, list]) =>
                list.length === 0 ? null : (
                    <div key={title}>
                        <div className="band">{title}</div>
                        {list.map((need) => (
                            <NeedLine around={around} key={need.id} need={need} />
                        ))}
                    </div>
                ),
            )}
        </>
    );
}

// invariant: a need of now that leaves the list while the page is drawn stays GONE_MS as a check, then folds; one that
// was never drawn never shows as met.
export function useGone(now: readonly Need[] | undefined): readonly Need[] {
    const last = useRef<readonly Need[] | undefined>(undefined);
    const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
    const [gone, setGone] = useState<readonly Need[]>([]);
    useEffect(() => {
        const before = last.current;
        last.current = now;
        if (before === undefined || now === undefined) {
            return;
        }
        const left = before.filter((one) => !now.some((still) => still.id === one.id));
        if (left.length === 0) {
            return;
        }
        setGone((was) => [...was, ...left]);
        const timer = globalThis.setTimeout(() => {
            timers.current.delete(timer);
            setGone((was) => was.filter((one) => !left.includes(one)));
        }, GONE_MS);
        timers.current.add(timer);
    }, [now]);
    useEffect(() => {
        const held = timers.current;
        return () => {
            for (const timer of held) {
                globalThis.clearTimeout(timer);
            }
        };
    }, []);
    return gone;
}

export function GoneLine({
    around,
    need,
}: {
    readonly around: Around;
    readonly need: Need;
}): ReactElement {
    const subject =
        need.machine === undefined ? need.text : `${nameOf(around, need.machine)}: ${need.text}`;
    return <ResolvedNeed subject={subject} />;
}
