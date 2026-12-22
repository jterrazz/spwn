import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import type { Metric, Series } from '../../../../../../application/fleet/model.ts';
import type { Follow, Read } from '../../../../../../application/fleet/read.ts';
import { servedOf } from '../../../../../../application/fleet/read.ts';
import { fixtureFleet } from '../../../../../outbound/fixture/fleet.ts';
import type { Variant } from '../../../../../outbound/fixture/world.ts';
import { cardsOf, matches } from '../cards.ts';
import { cpuOf } from '../load.ts';
import type { Load } from '../load.ts';
import { countOf, rowsOf } from '../rows.ts';
import type { Seen } from '../rows.ts';

const NOW = Date.parse('2026-12-13T10:00:00Z');

const NB = ' ';

function once<T>(follow: Follow<T>): T | undefined {
    const heard: { last: Read<T> } = { last: { kind: 'waiting' } };
    follow((read) => {
        heard.last = read;
    })();
    return heard.last.kind === 'read' ? heard.last.value : undefined;
}

function seenOf(variant: Variant): Seen {
    const fleet: Fleet = fixtureFleet({ timer: { after: () => () => undefined }, variant });
    return {
        devices: once(fleet.devices) ?? [],
        health: once(fleet.health),
        library: once(fleet.library) ?? [],
        now: NOW,
        operations: once(fleet.operations) ?? [],
        usage: (id: string, metric: Metric): Series | undefined => {
            const answered = once(fleet.usage(id, metric, '1h'));
            return answered === undefined ? undefined : servedOf(answered);
        },
    };
}

const DRAWN = rowsOf(seenOf('drawn'));

function loadOf(id: string): Load | undefined {
    return DRAWN.find((one) => one.id === id)?.load;
}

const said = (load: Load | undefined): readonly (string | undefined)[] => [
    load?.cpu === undefined ? undefined : 'cpu',
    load?.memory?.text,
    load?.disk?.text,
];

const shown = (query: Readonly<Record<string, string>>): readonly (readonly string[])[] =>
    cardsOf(DRAWN, query).map((card) => card.rows.map((row) => row.id));

describe('rows', () => {
    test('a missing sample keeps its space without repeating an amber bar', () => {
        // Given - the reader carries the last number through separate unread minutes
        const series = {
            bars: [180, 180, 180, 60, 60, 60, 90],
            cores: 4,
            sample: { at: NOW, value: 90 },
            high: [1],
            gaps: [2, 5],
            max: 300,
        };
        // Then - a gap is never drawn as a measurement
        expect(cpuOf(series)?.bars).toStrictEqual([
            { height: 60, high: true },
            { height: 0, high: false },
            { height: 0, high: false },
            { height: 30, high: false },
        ]);
    });

    test('every device heads its machines, each with its kind, its state and the verb that state allows', () => {
        // Given - the demo's fleet
        const rows = DRAWN.map((row) => [
            row.id,
            row.head,
            row.kind,
            row.state.key,
            row.verb?.word,
        ]);

        // Then - nine rows in the demo's order
        expect(rows).toStrictEqual([
            ['mac-mini', true, 'host', 'running', undefined],
            ['development-linux', false, 'vmlin', 'running', 'Stop'],
            ['development-macos', false, 'vmmac', 'running', 'Stop'],
            ['tmp-bench4', false, 'vmlin', 'stopped', 'Start'],
            ['tmp-desktop1-build', false, 'vmmac', 'silent', 'Restart'],
            ['macbook-pro', true, 'host', 'running', undefined],
            ['web-server', false, 'vmlin', 'running', 'Stop'],
            ['mac-mini-old', true, 'host', 'away', undefined],
            ['studio-infrastructure', false, 'vmlin', 'away', undefined],
        ]);
    });

    test("a row's verb is a call the fleet names", () => {
        // Given - development-linux, running
        const verb = DRAWN.find((row) => row.id === 'development-linux')?.verb;

        // Then - its Stop names it alone
        expect(verb?.call).toStrictEqual({
            inputs: { names: ['development-linux'] },
            name: 'machines.stop',
        });
    });

    test('a load is drawn from what is measured alone', () => {
        // Given - a device, a stopped machine and an unreachable device
        const loads = ['mac-mini', 'tmp-bench4', 'mac-mini-old'].map((id) => said(loadOf(id)));

        // Then - the Mac mini holds what macOS keeps and its running machines take; a stopped machine has its disk alone; an unreachable device nothing
        expect(loads).toStrictEqual([
            ['cpu', `45 / 64${NB}GB`, `860 / 1${NB}TB`],
            [undefined, undefined, `24 / 40${NB}GB`],
            [undefined, undefined, undefined],
        ]);
    });

    test('a meter turns amber past its threshold, as the demo draws it', () => {
        // Given - every meter of the demo's fleet
        const high = DRAWN.flatMap((row) => [
            ...(row.load.memory?.high === true ? [`${row.id} memory`] : []),
            ...(row.load.disk?.high === true ? [`${row.id} disk`] : []),
        ]);

        // Then - the Mac mini's disk alone, 86 % full, and a spark of 16 bars
        expect(high).toStrictEqual(['mac-mini disk']);
        expect(loadOf('mac-mini')?.cpu?.bars).toHaveLength(16);
    });

    test('on the engine source, a field it does not serve is drawn unmeasured, never from the fixture', () => {
        // Given - the fleet shaped as the engine answers it
        const rows = rowsOf(seenOf('unserved'));

        // Then - the remote devices carry no machines, no load is measured, no check is counted
        expect(rows.map((row) => row.id)).toStrictEqual([
            'mac-mini',
            'development-linux',
            'development-macos',
            'tmp-bench4',
            'tmp-desktop1-build',
            'macbook-pro',
            'mac-mini-old',
        ]);
        expect(rows.filter((row) => said(row.load).some((one) => one !== undefined))).toStrictEqual(
            [],
        );
        expect(rows.filter((row) => row.checks.kind !== 'unmeasured')).toStrictEqual([]);
    });

    test('with no filter, every device is a card with all its machines, the first marked', () => {
        // Given - no filter
        const cards = cardsOf(DRAWN, {});

        // Then - three cards, the first one first
        expect(cards.map((card) => [card.device, card.first, card.rows.length])).toStrictEqual([
            ['mac-mini', true, 5],
            ['macbook-pro', false, 2],
            ['mac-mini-old', false, 2],
        ]);
    });

    test('a filter keeps a card when its device or a machine matches, the device row always its head', () => {
        // Given - a filter by device, by search, by state, by a failing check, and one nothing matches
        const found = [
            { host: 'macbook-pro' },
            { q: 'tmp-' },
            { state: 'stopped' },
            { state: 'away' },
            { check: 'programs' },
            { q: 'nothing like this' },
        ].map((query) => shown(query));

        // Then - each keeps its rows under their device
        expect(found).toStrictEqual([
            [['macbook-pro', 'web-server']],
            [['mac-mini', 'tmp-bench4', 'tmp-desktop1-build']],
            [['mac-mini', 'tmp-bench4']],
            [['mac-mini-old', 'studio-infrastructure']],
            [['mac-mini', 'development-macos']],
            [],
        ]);
    });

    test('the checks filter keeps a failing row for failing, and a row none of whose checks reads for unread', () => {
        // Given - the rows each filter keeps
        const failing = DRAWN.filter((row) => matches({ checks: 'fail' }, row));
        const unread = DRAWN.filter((row) => matches({ checks: 'unread' }, row));

        // Then - some fail and every one kept fails; studio-infrastructure is unread and every one kept is
        expect(failing.length).toBeGreaterThan(0);
        expect(
            failing.filter((row) => row.checks.kind !== 'count' || !row.checks.failing),
        ).toStrictEqual([]);
        expect(unread.map((row) => row.id)).toContain('studio-infrastructure');
        expect(unread.filter((row) => row.checks.kind !== 'unread')).toStrictEqual([]);
    });

    test('the Machines head counts one machine in the singular, two in the plural', () => {
        // Given - one row, then two
        const counts = [1, 2];

        // Then - the head's sub for each
        expect(counts.map((count) => countOf(count))).toStrictEqual(['1 machine', '2 machines']);
    });

    test('a load warning needs a core count and a real sample', () => {
        // Given - the meter already divides load by all processors
        const sample = { bars: [182], max: 182, sample: { at: NOW, value: 182 } };
        // Then - a legacy reading is neutral, a gap is absent, a busy Mac is marked
        expect(cpuOf(sample)?.high).toBe(false);
        const load = [90, 91, 100, 101].map(
            (value) =>
                cpuOf({ ...sample, bars: [value], sample: { at: NOW, value }, cores: 18 })?.high,
        );
        expect(load).toStrictEqual([false, false, false, false]);
        expect(
            cpuOf({ ...sample, cores: 18, sample: { at: NOW, value: 182, high: true } })?.high,
        ).toBe(true);
        expect(
            cpuOf({ ...sample, cores: 18, sample: { at: NOW, value: undefined }, gaps: [0] }),
        ).toBeUndefined();
    });
});
