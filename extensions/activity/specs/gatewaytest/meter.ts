import type { Machine } from '@spwn/core/extension';

import type { Meter } from '../../internal/application/gateway/meter.ts';
import type { Reading } from '../../internal/domain/work.ts';
import { background } from '@spwn/core/extensiontest';

// value: the readings every adapter is held to: a Linux machine at rest, one with more to run than processors, and a
// Mac at work. Each size is whole pages of a Mac, and each count written whole sectors of a disk, so every system can
// hold it exactly.
const atRest: Reading = {
    busy: 0,
    disk: { total: 32 * 2 ** 30, used: 5 * 2 ** 30 },
    memory: { total: 4 * 2 ** 30, used: 2 ** 30 },
    received: 3 * 2 ** 20,
    system: 'linux',
    written: 2 ** 30,
};

export const readings: readonly Reading[] = [
    atRest,
    {
        busy: 250,
        disk: { total: 32 * 2 ** 30, used: 31 * 2 ** 30 },
        memory: { total: 4 * 2 ** 30, used: 3 * 2 ** 30 },
        received: 0,
        system: 'linux',
        written: 8 * 2 ** 30,
    },
    {
        busy: 37,
        disk: { total: 460 * 2 ** 30, used: 100 * 2 ** 30 },
        memory: { total: 16 * 2 ** 30, used: 6 * 2 ** 30 },
        received: 900 * 2 ** 20,
        system: 'macos',
        written: 7 * 2 ** 30,
    },
];

export type Opened = { readonly machine: Machine; readonly meter: Meter };

export type Open = (reading: Reading, silent: boolean) => Opened;

// invariant: every adapter of Meter passes this suite, the fake included. open answers a meter and a machine that
// reads as the reading given; silent, a machine that says nothing.
export function meterSuite(name: string, open: Open): void {
    test(`${name}: a machine at work is read whole: its system, how busy it is, its memory, its disk, what it wrote and received`, async () => {
        // Given - each reading, on a machine that reads as it
        for (const want of readings) {
            const { machine, meter } = open(want, false);

            // When - the machine is read
            const got = await meter.read(background(), machine);

            // Then - it is read whole
            expect(got).toStrictEqual(want);
        }
    });

    test(`${name}: a machine that says nothing is an error that says why, never a zero`, async () => {
        // Given - a machine that says nothing
        const { machine, meter } = open(atRest, true);

        // When - it is read
        const got = await meter.read(background(), machine).then(
            () => '',
            (error: unknown) => (error instanceof Error ? error.message : String(error)),
        );

        // Then - it fails with a reason
        expect(got).not.toBe('');
    });
}
