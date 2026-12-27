import { background } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/extension';
import { defineSystem, macos, ubuntu } from '@spwn/test/double';
import type { SystemDefinition } from '@spwn/test/double';

import type { Meter } from '../../../internal/application/gateway/meter.ts';
import type { Reading } from '../../../internal/domain/reading.ts';

// value: a Linux machine at rest.
// value: a reading that lacks no part.
export type Whole = Required<Omit<Reading, 'missing'>>;

export const atRest: Whole = {
    busy: 0,
    cores: 4,
    disk: { total: 32 * 2 ** 30, used: 5 * 2 ** 30 },
    memory: { total: 4 * 2 ** 30, used: 2 ** 30 },
    received: 3 * 2 ** 20,
    system: 'linux',
    written: 2 ** 30,
};

// value: the readings every adapter is held to: a Linux machine at rest, one with more to run than processors, and a
// Mac at work. Each size is whole pages of a Mac, and each count written whole sectors of a disk, so every system can
// hold it exactly.
export const readings: readonly Whole[] = [
    atRest,
    {
        busy: 250,
        cores: 4,
        disk: { total: 32 * 2 ** 30, used: 31 * 2 ** 30 },
        memory: { total: 4 * 2 ** 30, used: 3 * 2 ** 30 },
        received: 0,
        system: 'linux',
        written: 8 * 2 ** 30,
    },
    {
        busy: 37,
        cores: 4,
        disk: { total: 460 * 2 ** 30, used: 100 * 2 ** 30 },
        memory: { total: 16 * 2 ** 30, used: 6 * 2 ** 30 },
        received: 900 * 2 ** 20,
        system: 'macos',
        written: 7 * 2 ** 30,
    },
];

export type Opened = { readonly machine: Machine; readonly meter: Meter };

// value: an adapter of Meter, and the machine that reads as the reading given, or, silent, says nothing.
export type Open = (reading: Whole, silent: boolean) => Opened;

// invariant: every adapter of Meter is held to the readings above: each is read whole.
export async function readEach(open: Open): Promise<readonly Reading[]> {
    const got: Reading[] = [];
    for (const want of readings) {
        const { machine, meter } = open(want, false);
        got.push(await meter.read(background(), machine));
    }
    return got;
}

// invariant: a machine that says nothing is an error that says why, never a zero.
export async function silence(open: Open): Promise<string> {
    const { machine, meter } = open(atRest, true);
    return await meter
        .read(background(), machine)
        .then(() => '')
        .catch((error: unknown) => (error instanceof Error ? error.message : String(error)));
}

export function hardware(
    system: SystemDefinition,
): NonNullable<SystemDefinition['ground']['hardware']> {
    const held = system.ground.hardware;
    if (held === undefined) {
        throw new Error(`${system.name} holds no hardware`);
    }
    return held;
}

// value: the system whose kernel reports the reading: four processors under the load that keeps them that busy, the
// memory, the disk its data is on, and what it wrote and received.
export function reporting(reading: Whole): SystemDefinition {
    const base = reading.system === 'macos' ? macos : ubuntu;
    const disk = { size: reading.disk.total, used: reading.disk.used };
    const memory = {
        available: reading.memory.total - reading.memory.used,
        total: reading.memory.total,
    };
    return defineSystem({
        ...base,
        ground: {
            ...base.ground,
            hardware: {
                ...hardware(base),
                ...(reading.system === 'macos' ? { data: disk } : { root: disk }),
                load: [(reading.busy * 4) / 100, 0, 0],
                memory,
                processors: 4,
                received: reading.received,
                written: reading.written,
            },
        },
    });
}
