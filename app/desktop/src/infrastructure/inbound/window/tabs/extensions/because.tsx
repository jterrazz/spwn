import { Button } from '@spwn/components/graphite';
import { useMemo, useState } from 'react';
import type { ReactElement } from 'react';

import type { Cause } from '../../../../../application/fleet/gateway.ts';
import type { Follow, Read } from '../../../../../application/fleet/read.ts';
import { capital, hm, percent } from '../../../../../application/fleet/said.ts';
import { Worded } from '../../parts/worded.tsx';
import { usePage, useRead } from '../../shell/context.tsx';
import type { Spot } from './spots.ts';

// value: what a cause says: a sentence for anyone, and under it the engine's words or the exact figures.
export type Because = {
    readonly engine?: string;
    readonly figures?: string;
    readonly said: string;
};

// value: a share of the processors in plain words, from the least percent each is said for.
const PARTS = [
    [90, 'almost all'],
    [72, 'three quarters'],
    [60, 'two thirds'],
    [45, 'half'],
    [30, 'a third'],
    [20, 'a quarter'],
    [0, 'a part'],
] as const;

const partOf = (share: number): string => PARTS.find(([least]) => share >= least)?.[1] ?? 'a part';

const listed = (names: readonly string[]): string =>
    names.length < 2
        ? names.join('')
        : `${names.slice(0, -1).join(', ')} and ${names.at(-1) ?? ''}`;

// value: a cause read over about a minute, or over a few seconds, in the words of a person.
const spanOf = (over: number | undefined): string =>
    over === undefined ? '' : over >= 45 ? ' for the last minute' : ' right now';

// value: what the page is about, as its sentences call it: a Mac by its name, a machine as this one.
export const whoseOf = (spot: Pick<Spot, 'isDevice' | 'name'>): string =>
    spot.isDevice ? spot.name : 'this machine';

function named({ over, programs }: Cause, whose: string): string {
    const [first] = programs;
    const all = programs.reduce((sum, one) => sum + one.share, 0);
    if (first !== undefined && first.share * 2 >= all) {
        return `Mostly ${first.name}, using ${partOf(first.share)} of ${whose}'s power${spanOf(over)}.`;
    }
    const names = listed(programs.map((one) => one.name));
    return `${names}, together using ${partOf(all)} of ${whose}'s power${spanOf(over)}.`;
}

function figuresOf({ over, programs }: Cause, at: number): string {
    const shares = programs.map((one) => `${one.name} ${percent(one.share)}`).join(', ');
    const span = over === undefined ? '' : ` over ${String(over)} s`;
    return `${shares} of its processors, read${span} at ${hm(at)}`;
}

// invariant: a cause read before the last sample of the graph is not said: the graph may show another overload.
export function becauseOf(
    read: Read<Cause>,
    sampled: number,
    whose: string,
): 'older' | Because | undefined {
    const asked = read.kind === 'read' ? read.refresh : read;
    if (asked?.kind === 'waiting') {
        return { said: 'Looking for what overloads it…' };
    }
    if (asked?.kind === 'unread') {
        return { engine: asked.said, said: 'What overloads it could not be read.' };
    }
    if (read.kind !== 'read' || read.at < sampled) {
        return 'older';
    }
    const { programs, unknown, why } = read.value;
    if (programs.length > 0) {
        return { figures: figuresOf(read.value, read.at), said: named(read.value, whose) };
    }
    return why === undefined
        ? undefined
        : {
              engine: `${capital(why)}.`,
              said: unknown
                  ? 'What overloads it is not known yet.'
                  : 'No single program explains it.',
          };
}

function Said({
    again,
    follow,
    look,
    sampled,
    whose,
}: {
    readonly again: () => void;
    readonly follow: Follow<Cause>;
    readonly look: number;
    readonly sampled: number;
    readonly whose: string;
}): null | ReactElement {
    const because = becauseOf(useRead(follow, look), sampled, whose);
    if (because === undefined) {
        return null;
    }
    if (because === 'older') {
        return (
            <Button press={again} small>
                See what overloads it now
            </Button>
        );
    }
    return (
        <div className="because">
            <p>
                <Worded said={because.said} />
            </p>
            {because.engine === undefined ? null : (
                <p className="t3 small">
                    <Worded said={because.engine} />
                </p>
            )}
            {because.figures === undefined ? null : (
                <details>
                    <summary className="disc">Exact figures</summary>
                    <p className="t3 small">{because.figures}</p>
                </details>
            )}
        </div>
    );
}

// invariant: drawn only on the page of one overloaded machine: drawing it, or its button, is what asks the engine.
export function Why({
    machine,
    sampled,
    whose,
}: {
    readonly machine: string;
    readonly sampled: number;
    readonly whose: string;
}): null | ReactElement {
    const { fleet } = usePage();
    const [look, setLook] = useState(0);
    const follow = useMemo(() => fleet.cause?.(machine), [fleet, machine]);
    return follow === undefined ? null : (
        <Said
            again={() => {
                setLook((was) => was + 1);
            }}
            follow={follow}
            look={look}
            sampled={sampled}
            whose={whose}
        />
    );
}
