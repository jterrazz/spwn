import { describe, expect, test } from 'vitest';

import { actOf } from '../../../../../application/fleet/acts.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import { foundIn, verbOn } from '../found.ts';
import { menuOf } from '../items.ts';
import { aroundIn, fleetOf } from './world.ts';

const fleet = fleetOf();
const { needs, view } = aroundIn(fleet);

const labels = (id: string): readonly string[] => menuOf(view, id).map((one) => one.label);

// value: the confirmations of the v9 proof, each by its call.
const CONFIRMED: readonly Call[] = [
    { inputs: { names: ['development-linux'] }, name: 'machines.stop' },
    { inputs: { name: 'tmp-bench4' }, name: 'machines.start' },
    { inputs: { name: 'tmp-desktop1-build' }, name: 'machines.restart' },
    { inputs: { name: 'development-macos' }, name: 'machines.rebuild' },
    { inputs: { name: 'tmp-bench4' }, name: 'machines.delete' },
    { inputs: { machine: 'mac-mini' }, name: 'checks.run' },
    { inputs: { device: 'mac-mini-old' }, name: 'devices.reach' },
    { inputs: { name: 'development-linux' }, name: 'machines.backup' },
];

function visibleWords(call: Call): number {
    const act = actOf(call, view, fleet.built);
    const shown = act.diagram === undefined ? act.body : act.sentence;
    return `${act.title} ${shown}`.split(/\s+/u).filter(Boolean).length;
}

describe('found', () => {
    test('a running machine offers Restart, Stop, Rebuild, its history and Delete', () => {
        // Given - the fleet of the demo
        // Then - it holds
        expect(labels('development-linux')).toStrictEqual([
            'Restart…',
            'Stop…',
            'Rebuild from its Machinefile…',
            'Its history',
            'Delete…',
        ]);
    });

    test('a stopped machine offers no Stop nor Restart', () => {
        // Given - the fleet of the demo
        // Then - it holds
        expect(labels('tmp-bench4')).toStrictEqual([
            'Rebuild from its Machinefile…',
            'Its history',
            'Delete…',
        ]);
    });

    test('an unreachable device offers Try again now, and a machine on it only its history', () => {
        // Given - the fleet of the demo
        // Then - it holds
        expect(labels('mac-mini-old')).toStrictEqual([
            'Try again now…',
            'Its history',
            'Unlink this device…',
        ]);
        expect(labels('studio-infrastructure')).toStrictEqual(['Its history']);
    });

    test('during an operation Rebuild is closed and Delete becomes Stop and delete', async () => {
        // Given - a stop running on development-linux
        const busy = fleetOf();
        const running = busy.run(
            { inputs: { names: ['development-linux'] }, name: 'machines.stop' },
            { kind: 'yes' },
        );
        const items = menuOf(aroundIn(busy).view, 'development-linux');
        await running;

        // Then - the menu holds the row's rules
        expect(items.find((one) => one.label.startsWith('Rebuild'))?.disabled).toBe(true);
        expect(items.at(-1)?.label).toBe('Stop and delete…');
    });

    test('an empty query lists the needs first, then the pages', () => {
        // Given - the fleet of the demo
        const found = foundIn(view, needs, '');
        // Then - it holds
        expect(found[0]?.group).toBe('Needs you');
        expect(found.at(-1)?.group).toBe('Go to');
        expect(found.length).toBeLessThanOrEqual(16);
    });

    test('on a machine, an empty query lists its acts', () => {
        // Given - the fleet of the demo
        const found = foundIn(view, [], '', 'development-linux');
        // Then - it holds
        expect(
            found.filter((one) => one.group === 'development-linux').map((one) => one.label),
        ).toContain('Stop development-linux…');
    });

    test('a query keeps the rows that hold every word typed', () => {
        // Given - the fleet of the demo
        // Then - it holds
        expect(foundIn(view, needs, 'stop dev').map((one) => one.label)).toStrictEqual([
            'Stop development-linux…',
            'Stop development-macos…',
        ]);
    });

    test('⌘Enter on a machine runs the verb its state calls for', () => {
        // Given - the fleet of the demo
        // Then - it holds
        expect(verbOn(view, 'tmp-bench4')).toStrictEqual({
            call: { inputs: { name: 'tmp-bench4' }, name: 'machines.start' },
            kind: 'act',
        });
        expect(verbOn(view, 'tmp-desktop1-build')).toMatchObject({
            call: { name: 'machines.restart' },
        });
    });

    test.each(CONFIRMED)('$name says itself in at most 20 visible words with its title', (call) => {
        // Given - the fleet of the demo
        // Then - it holds
        expect(visibleWords(call)).toBeLessThanOrEqual(20);
    });
});
