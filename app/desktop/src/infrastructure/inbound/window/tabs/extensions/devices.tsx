import { Section, ShareBar } from '@spwn/components/graphite';
import type { Slot } from '@spwn/components/graphite';
import { useMemo } from 'react';
import type { ReactElement } from 'react';

import { lineAt } from '../../../../../application/fleet/commands.ts';
import type {
    Awake as AwakeRead,
    Kept as KeptOf,
} from '../../../../../application/fleet/exposed.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import { servedOf, UNSERVED } from '../../../../../application/fleet/read.ts';
import { freeMemory } from '../../../../../application/fleet/rules.ts';
import { gb } from '../../../../../application/fleet/said.ts';
import { agedOf, useNow } from '../../parts/aged.ts';
import { Icon } from '../../parts/icons.tsx';
import { CommandLine } from '../../parts/line.tsx';
import { useRead } from '../../shell/context.tsx';
import { DASH } from './exposed.tsx';
import { capital, powerOf, Unread, Unserved } from './here.tsx';
import type { Here } from './here.tsx';

// value: what is said under the figure: what the setting's value says comes after it ("Until 18:00, then while
// value: machines run"), the whole value under "Awake now", and otherwise how the device is powered, when a call says
// value: it.
function restOf(figure: string, awake: KeptOf | undefined, value: string, power: string): string {
    const then = `${figure}, then `;
    if (value.startsWith(then)) {
        return capital(value.slice(then.length));
    }
    return awake?.kind === 'awake' ? value : power;
}

function figureOf(kept: KeptOf | undefined): string {
    if (kept === undefined) {
        return DASH;
    }
    if (kept.kind === 'until') {
        return `Until ${kept.at}`;
    }
    return kept.kind === 'awake' ? 'Awake now' : 'May sleep';
}

// value: the line that keeps the device awake for a while, or the one that lets it sleep again.
function Hold({ kept, place }: { readonly kept: boolean; readonly place: string }): ReactElement {
    return (
        <>
            <p className="t2">
                {kept
                    ? 'Let it sleep again from a terminal:'
                    : 'Spwn is not keeping it awake. Hold it for a while from a terminal:'}
            </p>
            <CommandLine
                line={lineAt(kept ? 'awake off --on {place}' : 'awake keep 4h --on {place}', place)}
            />
        </>
    );
}

// value: what the owner can do about it: the act where the engine carries it, the line to run where it does not.
function Way({
    here,
    kept,
}: {
    readonly here: Here;
    readonly kept: KeptOf['kind'];
}): null | ReactElement {
    const stopping: Call = {
        inputs: { bare: 'yes', for: here.spot.id, name: 'awake', value: 'off' },
        name: 'settings.set',
    };
    if (!here.held.fleet.built(stopping.name, stopping)) {
        return <Hold kept={kept !== 'may-sleep'} place={here.spot.id} />;
    }
    return kept === 'until' ? (
        <button
            className="btn sm foot"
            onClick={() => {
                here.held.run(stopping);
            }}
            style={{ alignSelf: 'flex-start' }}
            type="button"
        >
            Stop keeping awake…
        </button>
    ) : null;
}

function Kept({
    awake,
    here,
    stamp,
}: {
    readonly awake: AwakeRead | undefined;
    readonly here: Here;
    readonly stamp: string | undefined;
}): ReactElement {
    const figure = figureOf(awake?.kept);
    const power = awake === undefined ? undefined : servedOf(awake.power);
    const rest = restOf(figure, awake?.kept, here.resolved?.value ?? '', power ?? '');
    return (
        <Section pad title="Keep awake">
            <span className="awake-mark">
                <Icon name="sun" />
            </span>
            <div
                className={awake === undefined ? 'fig none' : 'fig'}
                style={{ font: 'var(--f-verdict)' }}
            >
                {figure}
            </div>
            {rest === '' ? null : <div className="mt">{rest}</div>}
            {stamp === undefined ? null : <div className="mt mono">{stamp}</div>}
            {awake === undefined ? null : <Way here={here} kept={awake.kept.kind} />}
        </Section>
    );
}

// invariant: whether a device is kept awake is said from its own read and from nothing else: bones while it has not
// invariant: answered, the engine's sentence when it could not be read, and a dash when no call serves it, never
// invariant: "Awake now" on a device nobody asked.
export function Awake({ here }: { readonly here: Here }): ReactElement {
    const { fleet } = here.held;
    const follow = useMemo(() => fleet.awake(here.spot.id), [fleet, here.spot.id]);
    const read = useRead(follow);
    const now = useNow();
    if (read.kind === 'waiting') {
        return <div aria-busy="true" className="bones" />;
    }
    if (read.kind === 'unread') {
        return <Unread said={read.said} />;
    }
    return <Kept awake={servedOf(read.value)} here={here} stamp={agedOf(read, now)} />;
}

const SLOTS: Readonly<Record<string, Slot>> = {
    '--k1': 'k1',
    '--k2': 'k2',
    '--k3': 'k3',
    '--k4': 'k4',
    '--rest': 'rest',
};

const slotOf = (colour: string | undefined): Slot => SLOTS[colour ?? ''] ?? 'rest';

type Holder = {
    readonly colour: string | undefined;
    readonly id: string;
    readonly memory: number | undefined;
};

// invariant: the machines that hold memory on a device, those running and those an operation is starting; a memory
// invariant: no read serves stays undefined, never a zero.
function holdersOf(here: Here): readonly Holder[] {
    const device = (here.held.devices ?? []).find((one) => one.id === here.spot.id);
    const busy = (id: string): boolean =>
        here.held.operations.some((run) => run.target === id && run.ended === undefined);
    return (servedOf(device?.machines ?? UNSERVED) ?? [])
        .filter((one) => one.power === 'running' || busy(one.id))
        .map((one) => ({
            colour: servedOf(one.colour),
            id: one.id,
            memory: servedOf(one.memory),
        }));
}

function Legend({
    holders,
    kept,
}: {
    readonly holders: readonly Holder[];
    readonly kept: number;
}): ReactElement {
    return (
        <div className="legend">
            {holders.map((one) => (
                <span key={one.id}>
                    <i style={{ background: `var(${one.colour ?? '--rest'})` }} />
                    {one.id} <b>{one.memory === undefined ? '—' : gb(one.memory)}</b>
                </span>
            ))}
            <span>
                <i className="rs" style={{ backgroundColor: 'var(--s3)' }} />
                macOS <b>{gb(kept)}</b>
            </span>
        </div>
    );
}

export function Virtual({ here }: { readonly here: Here }): ReactElement {
    const device = (here.held.devices ?? []).find((one) => one.id === here.spot.id);
    const total = servedOf(device?.memory ?? UNSERVED);
    const kept = servedOf(device?.kept ?? UNSERVED);
    const free = device === undefined ? undefined : freeMemory(device, here.held.operations);
    if (total === undefined || kept === undefined) {
        return <Unserved sentence={`The memory of ${here.spot.name} is not read yet.`} />;
    }
    const answers = powerOf(here) === 'on' && free !== undefined;
    const holders = holdersOf(here);
    const parts = holders.flatMap((one) =>
        one.memory === undefined
            ? []
            : [
                  {
                      name: `${one.id}: ${gb(one.memory)}`,
                      share: one.memory / total,
                      slot: slotOf(one.colour),
                  },
              ],
    );
    return (
        <Section pad title="Memory">
            <div className="fig">
                {answers ? free : '—'}
                <small>{answers ? `GB free of ${gb(total)}` : ''}</small>
            </div>
            <ShareBar
                kept={{ name: `macOS: ${gb(kept)}`, share: kept / total }}
                parts={parts}
                size="big"
            />
            <Legend holders={holders} kept={kept} />
        </Section>
    );
}
