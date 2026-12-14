import { Section, ShareBar } from '@spwn/components/graphite';
import type { Slot } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import { servedOf, UNSERVED } from '../../../../../application/fleet/read.ts';
import { freeMemory } from '../../../../../application/fleet/rules.ts';
import { gb } from '../../../../../application/fleet/said.ts';
import { capital, powerOf, Unserved } from './here.tsx';
import type { Here } from './here.tsx';

function awakeOf(
    value: string,
    answers: boolean,
): { readonly figure: string; readonly rest: string; readonly until: boolean } {
    const until = /^(?<figure>Until \d\d:\d\d), then (?<rest>.+)$/u.exec(value)?.groups;
    if (until?.figure !== undefined && until.rest !== undefined) {
        return { figure: until.figure, rest: capital(until.rest), until: true };
    }
    return answers
        ? { figure: 'Awake now', rest: value, until: false }
        : { figure: '—', rest: '', until: false };
}

export function Awake({ here }: { readonly here: Here }): ReactElement {
    const value = here.resolved?.value ?? '';
    const answers = powerOf(here) === 'on';
    const { figure, rest, until } = awakeOf(value, answers);
    return (
        <Section pad title="Now">
            <div className={answers ? 'fig' : 'fig none'} style={{ font: 'var(--f-verdict)' }}>
                {figure}
            </div>
            {rest === '' ? null : <div className="mt">{rest}</div>}
            {until ? (
                <button
                    className="btn sm foot"
                    onClick={() => {
                        here.held.run({
                            inputs: { bare: 'yes', for: here.spot.id, name: 'awake', value: 'off' },
                            name: 'settings.set',
                        });
                    }}
                    style={{ alignSelf: 'flex-start' }}
                    type="button"
                >
                    Stop keeping awake…
                </button>
            ) : null}
        </Section>
    );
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
