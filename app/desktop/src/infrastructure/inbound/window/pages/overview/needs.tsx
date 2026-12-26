import { useEffect, useRef, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';

import { verbOf } from '../../../../../application/fleet/commands.ts';
import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { Call, Need, Operation } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { heldBy } from '../../../../../application/fleet/rules.ts';
import { aboutOf, needAround, needLine } from '../../../../../application/fleet/said.ts';
import { parsed } from '../../../../../application/routes/route.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import { heldOf, NeedRow, ResolvedNeed } from '../../parts/need.tsx';
import type { Verb } from '../../parts/need.tsx';
import { usePage } from '../../shell/context.tsx';

// value: how long a need met stays drawn, its dot a check, before its row folds away.
export const GONE_MS = 900;

export type Around = {
    readonly act: (call: Call) => void;
    readonly named: (id: string) => string;
    readonly open: (route: Route) => void;
    readonly operations: readonly Operation[];
};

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
        need.machine !== undefined && heldBy(around.operations, need.machine) !== undefined;
    return {
        disabled: busy,
        held: heldOf(fleet, resolution.call),
        label: servedOf(resolution.verb) ?? verbOf(resolution.call) ?? resolution.call.name,
        otherwise: resolution.otherwise,
        press: () => {
            around.act(resolution.call);
        },
    };
}

function Subject({ around, need }: { readonly around: Around; readonly need: Need }): ReactNode {
    const { machine } = need;
    const names = aboutOf(need, around.named);
    if (names === undefined) {
        return need.text;
    }
    const { after, before } = needAround(names, need.text);
    const name = <span className="nm">{names[0]}</span>;
    return machine === undefined ? (
        <>
            {before}
            {name}
            {after}
        </>
    ) : (
        <>
            {before}
            <button
                className="nbtn plain"
                onClick={() => {
                    around.open({ machine, page: 'machine', tab: 'overview' });
                }}
                style={{ display: 'inline-flex', height: 'auto' }}
                type="button"
            >
                {name}
            </button>
            {after}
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
    return (
        <NeedRow
            sentence={need.sentence}
            subject={<Subject around={around} need={need} />}
            verb={verbOfNeed(need, around, fleet)}
            why={`Why: ${need.text}`}
        />
    );
}

// invariant: a need that leaves the list while the page is drawn stays GONE_MS as a check, then folds; one that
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
    const names = aboutOf(need, around.named);
    const subject = names === undefined ? need.text : needLine(names, need.text);
    return <ResolvedNeed subject={subject} />;
}
