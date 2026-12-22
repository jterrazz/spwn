import { describe, expect, test } from 'vitest';

import type { Metric } from '../../../../../../application/fleet/model.ts';
import { servedOf, UNSERVED } from '../../../../../../application/fleet/read.ts';
import { fleetOf, NOW, once } from '../../../pages/machine/__tests__/fixture.tsx';
import { seatOf, stateOf } from '../../../pages/machine/machine.ts';
import { cpuOf } from '../vitals.ts';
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
    widgets(id).map(({ body, title }) => {
        const line = body.line === undefined ? '' : ` (${body.line})`;
        return `${title}: ${body.kind === 'said' ? body.text : (body.figure ?? '—')}${line}`;
    });

describe('widgets', () => {
    test('show what its extensions expose, as the demo says it', () => {
        // Given - development-linux, running
        const id = 'development-linux';

        // Then - a running machine
        expect(figures(id)).toStrictEqual([
            `CPU: 21 (8 cores)`,
            'Memory: 7 (held for it on Mac mini)',
            'Disk: 49 (59% used)',
            'Accounts: Its own GitHub sign-in (Changed here)',
        ]);
        expect(widgets(id).map((one) => one.by ?? '')).toStrictEqual([
            'Usage',
            'Usage',
            'Storage',
            '',
        ]);
    });

    test('give way to the need that says a full disk, and keep a device awake until its hour', () => {
        // Given - the Mac mini, its disk 86% full
        const id = 'mac-mini';

        // Then - the Mac mini
        expect(figures(id)).toStrictEqual([
            'CPU: 28 (14 cores)',
            'Memory: 50 (In use)',
            'Disk: 140',
            'Capacity: 19',
            'Accounts: GitHub and npm, from the vault (From All machines)',
            'Awake: Until 18:00 (Then while machines run)',
        ]);
    });

    test('date the accounts and the ports of an unreachable device, and call neither fine', () => {
        // Given - the old Mac mini, unreachable, with what it last said
        const fleet = fleetOf('drawn');
        const seat = seatOf(once(fleet.devices), 'mac-mini-old');
        if (seat === undefined) {
            throw new Error('the fixture holds mac-mini-old');
        }
        const shown = widgetsOf({
            cpu: undefined,
            accounts: [{ id: 'github', name: 'GitHub', said: 'Signed in', signedIn: true }],
            extensions: once(fleet.extensions),
            needs: [],
            memory: undefined,
            network: { ports: [], signIn: UNSERVED },
            now: NOW,
            operations: [],
            seat,
            state: stateOf(seat, undefined),
        }).filter((one) => ['accounts', 'ports'].includes(one.key));

        // Then - each says when it was checked
        expect(shown.length).toBeGreaterThan(0);
        expect(
            shown.map(({ body }) =>
                body.kind === 'said' ? [body.tone, body.line.startsWith('Last checked')] : [],
            ),
        ).toStrictEqual(shown.map(() => ['off', true]));
    });

    test.each([
        [14, undefined],
        [undefined, true],
    ])(
        'with %s cores, a load draws the line of a full machine only when it is known',
        (cores, unscaled) => {
            // Given - the Mac mini, its load read with that count of cores
            const fleet = fleetOf('drawn');
            const seat = seatOf(once(fleet.devices), 'mac-mini');
            const { cores: _, ...load } = servedOf(once(fleet.usage('mac-mini', 'cpu', '1h'))) ?? {
                bars: [],
                max: 100,
            };
            if (seat === undefined) {
                throw new Error('the fixture holds mac-mini');
            }

            // When - its Overview is drawn
            const body = cpuOf({
                cpu: { ...load, ...(cores === undefined ? {} : { cores }) },
                extensions: once(fleet.extensions),
                memory: undefined,
                needs: [],
                now: NOW,
                operations: [],
                seat,
                state: stateOf(seat, undefined),
            });

            // Then - no line without a count
            expect('spark' in body && body.spark !== undefined).toBe(true);
            expect('unscaled' in body ? body.unscaled : undefined).toBe(unscaled);
        },
    );

    test('draw an unreachable device unmeasured, with when it was last read', () => {
        // Given - the old Mac mini, unreachable
        const id = 'mac-mini-old';

        // Then - the old Mac mini
        expect(figures(id)).toStrictEqual([
            'CPU: — (Last checked Dec 10, 10:00)',
            'Disk: — (Last checked Dec 10, 10:00)',
            'Capacity: — (Last checked Dec 10, 10:00)',
            'Accounts: GitHub and npm, from the vault (From All machines)',
            'Awake: — (Last checked Dec 10, 10:00)',
        ]);
    });

    test('a machine on a Mac that is away dates its memory and its disk, and is not said stopped', () => {
        // Given - the machine of the old Mac mini
        const said = figures('studio-infrastructure');

        // Then - both carry the day they were read
        expect(said.filter((one) => /^(?:Memory|Disk)/u.test(one))).toStrictEqual([
            'Memory: 8 (Last checked Dec 10, 10:00)',
            'Disk: 25 (Last checked Dec 10, 10:00)',
        ]);
    });

    test('a setting alone proves neither a device awake nor an account signed in', () => {
        // Given - every device of the demo, with its settings and no reading of its power or its sign-ins
        const drawn = once(fleetOf().devices).flatMap((device) => widgets(device.id));

        // Then - no present state is said, and no account carries the dot of a working sign-in
        expect(
            drawn.filter((one) => one.body.kind === 'figure' && one.body.figure === 'Awake now'),
        ).toStrictEqual([]);
        expect(
            drawn.filter(
                (one) =>
                    one.title === 'Accounts' && one.body.kind === 'said' && one.body.tone === 'ok',
            ),
        ).toStrictEqual([]);
    });

    test('show none when the source serves neither readings nor levels, never the fixture', () => {
        // Given - the engine-shaped fixture
        const id = 'development-linux';

        // Then - the engine-shaped fixture
        expect(widgets(id, 'unserved')).toStrictEqual([]);
    });
});
