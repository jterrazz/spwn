import { describe, expect, test } from 'vitest';

import type { Metric } from '../../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../../application/fleet/read.ts';
import { NB } from '../../../../../../application/fleet/said.ts';
import { fleetOf, NOW, once } from '../../../pages/machine/__tests__/fixture.tsx';
import { seatOf, stateOf } from '../../../pages/machine/machine.ts';
import { widgetsOf } from '../widgets.ts';

function widgets(id: string, variant: 'drawn' | 'unserved' = 'drawn') {
    const fleet = fleetOf(variant);
    const seat = seatOf(once(fleet.devices), id);
    if (seat === undefined) {
        throw new Error(`the fixture holds ${id}`);
    }
    const usage = (metric: Metric) => servedOf(once(fleet.usage(id, metric, '1h')));
    return widgetsOf({
        cpu: usage('cpu'),
        extensions: once(fleet.extensions),
        memory: usage('memory'),
        needs: once(fleet.needs),
        now: NOW,
        operations: once(fleet.operations),
        seat,
        state: stateOf(seat, undefined),
    });
}

const figures = (id: string) =>
    widgets(id).map((one) =>
        one.body.kind === 'said'
            ? `${one.title}: ${one.body.text} (${one.body.line})`
            : `${one.title}: ${one.body.figure ?? '—'}${one.body.kind === 'figure' && one.body.line !== undefined ? ` (${one.body.line})` : ''}`,
    );

describe('widgets', () => {
    test('show what its extensions expose, as the demo says it, a backup unmeasured', () => {
        // Given - development-linux, running
        const id = 'development-linux';

        // Then - a running machine
        expect(figures(id)).toStrictEqual([
            `CPU: 21 (8 cores)`,
            'Memory: 7 (held for it on Mac mini)',
            `Disk: 49 (59${NB}% used)`,
            'Accounts: Its own GitHub sign-in (Changed here)',
            'Last backup: — (Every night at 03:00, 7 kept)',
        ]);
        expect(widgets(id).map((one) => one.by ?? '')).toStrictEqual([
            'Usage',
            'Usage',
            'Storage',
            '',
            'Backups',
        ]);
    });

    test('give way to the need that says a full disk, and keep a device awake until its hour', () => {
        // Given - the Mac mini, its disk 86 % full
        const id = 'mac-mini';

        // Then - the Mac mini
        expect(figures(id)).toStrictEqual([
            'CPU: 28 (14 cores)',
            'Disk: 140',
            'Capacity: 19',
            'Accounts: GitHub and npm, from the vault (From All machines)',
            'Last backup: — (Time Machine, every hour)',
            'Awake: Until 18:00 (Then while machines run)',
        ]);
    });

    test('draw an unreachable device unmeasured, with when it was last read', () => {
        // Given - the old Mac mini, unreachable
        const id = 'mac-mini-old';

        // Then - the old Mac mini
        expect(figures(id)).toStrictEqual([
            'CPU: — (Last checked Dec 10, 10:00)',
            'Disk: — (Last checked Dec 10, 10:00)',
            'Capacity: —',
            'Accounts: GitHub and npm, from the vault (From All machines)',
            'Awake: — (While machines run)',
        ]);
    });

    test('show none when the source serves no extension levels, never the fixture', () => {
        // Given - the engine-shaped fixture
        const id = 'development-linux';

        // Then - the engine-shaped fixture
        expect(widgets(id, 'unserved')).toStrictEqual([]);
    });
});
