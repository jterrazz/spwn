import { describe, expect, test } from 'vitest';

import type { Metric } from '../../../../../../application/fleet/model.ts';
import { servedOf, UNSERVED } from '../../../../../../application/fleet/read.ts';
import { gb } from '../../../../../../application/fleet/said.ts';
import { fleetOf, NOW, once } from '../../../pages/machine/__tests__/fixture.tsx';
import { seatOf, stateOf } from '../../../pages/machine/machine.ts';
import { levelled } from '../../extensions/__tests__/levelled.ts';
import type { Body } from '../body.ts';
import { cpuOf } from '../vitals.ts';
import { widgetsOf } from '../widgets.ts';

// value: the demo, the demo over an engine that serves the levels of its extensions, or an engine's own reads.
type Source = 'drawn' | 'levelled' | 'unserved';

function widgets(id: string, variant: Source = 'drawn') {
    const fleet = variant === 'levelled' ? levelled() : fleetOf(variant);
    const seat = seatOf(once(fleet.devices), id);
    if (seat === undefined) {
        throw new Error(`the fixture holds ${id}`);
    }
    const usage = (metric: Metric) =>
        variant === 'unserved' ? undefined : servedOf(once(fleet.usage(id, metric, '1h')));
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

function figureOf(body: Body): string {
    if (body.kind === 'said') {
        return body.text;
    }
    return (body.kind === 'room' ? body.sum?.figure : body.figure) ?? '—';
}

const figures = (id: string, source: Source = 'levelled') =>
    widgets(id, source).map(({ body, title }) => {
        const line = 'line' in body && body.line !== undefined ? ` (${body.line})` : '';
        return `${title}: ${figureOf(body)}${line}`;
    });

const capacity = (variant: 'drawn' | 'unserved') =>
    widgets('mac-mini', variant).find((one) => one.key === 'capacity');

describe('widgets', () => {
    test('show what its extensions expose, and in the demo nothing no engine would say', () => {
        // Given - development-linux, running
        const id = 'development-linux';

        // Then - a running machine, in the demo without the settings nothing serves
        expect(figures(id, 'drawn')).toStrictEqual([
            'CPU: 21 (8 cores)',
            'Memory: 7 (held for it on Mac mini)',
            'Disk: 49 (59% used)',
        ]);
        expect(figures(id)).toStrictEqual([
            'CPU: 21 (8 cores)',
            'Memory: 7 (held for it on Mac mini)',
            'Disk: 49 (59% used)',
            'Accounts: Its own GitHub sign-in (Changed here)',
        ]);
        expect(widgets(id, 'levelled').map((one) => one.by ?? '')).toStrictEqual([
            'Activity',
            'Activity',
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
            'Capacity: 36',
            'Accounts: GitHub and npm, from the vault (From All machines)',
            'Awake: Until 18:00 (Then while machines run)',
        ]);
    });

    test('say what an unreachable device last said, dimmed, and call none of it fine', () => {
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

        // Then - each keeps its words, with no dot of a present state and no date of its own
        expect(
            shown.map(({ body, dim }) => [
                dim,
                body.kind === 'said' ? [body.tone, body.text, body.line] : [],
            ]),
        ).toStrictEqual([
            [true, ['off', 'GitHub', 'Signed in']],
            [true, ['off', 'No listeners', 'No external listeners']],
        ]);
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

    test('draw of an unreachable device only what was known, and the room its machines were given', () => {
        // Given - the old Mac mini, unreachable
        const id = 'mac-mini-old';

        // Then - the old Mac mini
        expect(figures(id)).toStrictEqual([
            'Capacity: 8',
            'Accounts: GitHub and npm, from the vault (From All machines)',
            'Awake: While machines run',
            'CPU: —',
            'Disk: —',
        ]);
        expect(
            widgets(id, 'levelled').map(({ body }) => (body.kind === 'room' ? body.sum?.unit : '')),
        ).toContain(`GB given of ${gb(16)}`);
    });

    test('draw the memory of a device whole, with no tab to open, and nothing where it is not served', () => {
        // Given - the Mac mini of the demo, then the one of an engine that says no memory
        const drawn = capacity('drawn');

        // Then - the whole row, its machines named with their sizes, no link; no card on the engine
        expect([drawn?.w, drawn?.wm, drawn?.wp, drawn?.tab, drawn?.by]).toStrictEqual([
            12,
            12,
            12,
            undefined,
            undefined,
        ]);
        expect(
            drawn?.body.kind === 'room' ? drawn.body.segments.map((one) => one.name) : [],
        ).toContain('development-linux');
        expect(capacity('unserved')).toBeUndefined();
    });

    test.each([
        ['before', -60_000, '34%'],
        ['after', 60_000, undefined],
    ])(
        'a load read %s a Mac was last seen is shown only when it was a reading of it',
        (_, ms, figure) => {
            // Given - the old Mac mini, away since Dec 10
            const seat = seatOf(once(fleetOf().devices), 'mac-mini-old');
            const seen = seat === undefined ? undefined : servedOf(seat.device.lastSeen);
            if (seat === undefined || seen === undefined) {
                throw new Error('the fixture holds mac-mini-old, away');
            }

            // When - its load carries a sample of that time
            const body = cpuOf({
                cpu: { bars: [34], max: 100, sample: { at: seen + ms, value: 34 } },
                extensions: [],
                memory: undefined,
                needs: [],
                now: NOW,
                operations: [],
                seat,
                state: stateOf(seat, undefined),
            });

            // Then - it is the last value known, or none
            expect('figure' in body ? body.figure : undefined).toBe(figure);
        },
    );

    test('a machine on a Mac that is away keeps its memory and its disk, and is not said stopped', () => {
        // Given - the machine of the old Mac mini
        const said = figures('studio-infrastructure');

        // Then - both are drawn as known, the day said once above them
        expect(said.join('\n')).toMatch(/^Memory: 8$/mu);
        expect(said.join('\n')).toMatch(/^Disk: 25 \(\d+% used\)$/mu);
    });

    test('a setting alone proves neither a device awake nor an account signed in', () => {
        // Given - every device of the demo, with its settings and no reading of its power or its sign-ins
        const drawn = once(fleetOf().devices).flatMap((device) => widgets(device.id, 'levelled'));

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
