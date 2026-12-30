import { describe, expect, test } from 'vitest';

import { actOf } from '../../../../../application/fleet/acts.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { foundIn, verbOn } from '../found.ts';
import { menuOf } from '../items.ts';
import { aroundIn, fleetOf } from './world.ts';

const fleet = fleetOf();
const { needs, view } = aroundIn(fleet);

const labels = (id: string): readonly string[] => menuOf(view, id).map((one) => one.label);

// value: the confirmations of the v9 proof, each by its call.
const CONFIRMED: readonly Call[] = [
    { inputs: { names: ['domekitchen-linux'] }, name: 'machines.stop' },
    { inputs: { name: 'tmp-bench9' }, name: 'machines.start' },
    { inputs: { name: 'tmp-desktop7-build' }, name: 'machines.restart' },
    { inputs: { machine: 'domekitchen-macos' }, name: 'machines.rebuild' },
    { inputs: { name: 'tmp-bench9' }, name: 'machines.delete' },
    { inputs: { machine: 'mac-mini' }, name: 'checks.run' },
    { inputs: { device: 'mac-mini-old' }, name: 'devices.reach' },
];

function visibleWords(call: Call): number {
    const act = actOf(call, view, fleet.built);
    const shown = act.diagram === undefined ? act.body : act.sentence;
    return `${act.title} ${shown}`.split(/\s+/u).filter(Boolean).length;
}

function ambiguous() {
    // Given - a paired computer and a linked route both answer to desk
    const remote = view.devices.find((device) => !device.local);
    if (remote === undefined) {
        throw new Error('Missing device');
    }
    const paired = { ...remote, id: 'desk', name: 'desk' };
    const route = { ...paired, id: 'linked:desk', linked: true };
    const both = { ...view, devices: [paired, route] };

    // When - look up unlink desk in the palette
    const rows = foundIn(both, [], 'unlink desk');

    const actions = rows.map(({ doing }) =>
        doing.kind === 'act'
            ? [doing.call.inputs, actOf(doing.call, both, fleet.built).blocked]
            : undefined,
    );

    // Then - neither entry can send the ambiguous unlink request
    expect(actions).toStrictEqual([
        [{ device: 'desk' }, true],
        [{ device: 'desk' }, true],
    ]);
}

describe('found', () => {
    test('a stop chosen in the palette is sent with the id of its machine, and said with its name', () => {
        // Given - a running machine whose name is not its id
        const first = view.devices.find((one) => one.local);
        const machine = (servedOf(first?.machines) ?? []).find(
            (one) => one.id === 'domekitchen-linux',
        );
        if (first === undefined || machine === undefined) {
            throw new Error('The demo has no running machine.');
        }
        const named = { ...first, machines: [{ ...machine, id: 'vm-1', name: 'renamed' }] };

        // When - search for Stop by the visible name
        const rows = foundIn({ ...view, devices: [named], operations: [] }, [], 'stop renamed');

        // Then - one row names the guest but sends its ID
        expect(rows.map(({ doing, label }) => [label, doing])).toStrictEqual([
            [
                'Stop renamed…',
                { kind: 'act', call: { inputs: { names: ['vm-1'] }, name: 'machines.stop' } },
            ],
        ]);
    });

    test.each([
        ['its host cannot read', { power: 'unread' }],
        ['another made', { proof: 'other' as const }],
    ])('a machine %s is offered no question of deletion, in the menu or the palette', (_, is) => {
        // Given - a stopped guest of the demo that no word deletes
        const devices = view.devices.map((device) => ({
            ...device,
            machines: (servedOf(device.machines) ?? []).map((one) =>
                one.id === 'tmp-bench9' ? { ...one, ...is } : one,
            ),
        }));
        const unread = { ...view, devices };

        // When - look for Delete from each entry point
        const doings = [
            ...menuOf(unread, 'tmp-bench9').filter(({ label }) => label === 'Delete…'),
            ...foundIn(unread, [], 'delete tmp-bench9'),
        ].map(({ doing }) => doing.kind);

        // Then - each says why instead
        expect(doings).toStrictEqual(['unavailable', 'unavailable']);
    });

    test('a search by display name opens the renamed guest by its stable ID', () => {
        // Given - the Linux guest has a display name unrelated to its ID
        const devices = view.devices.map((device) => ({
            ...device,
            machines: (servedOf(device.machines) ?? []).map((one) =>
                one.id === 'domekitchen-linux' ? { ...one, name: 'Studio Box' } : one,
            ),
        }));

        // When - search for the display name in reverse word order and mixed case
        const results = foundIn({ ...view, devices }, [], 'BOX studio');

        // Then - the machine row shows the new name and still opens the original guest
        expect(results.filter((row) => row.group === 'Machines')).toMatchObject([
            {
                label: 'Studio Box',
                doing: { kind: 'go', route: 'machine/domekitchen-linux/overview' },
            },
        ]);
    });

    test('an admission and a route of the same name both block unlink', ambiguous);

    test('a running machine offers Restart, Stop, Rename, Rebuild, its history and Delete', () => {
        // Given - the Linux guest is running
        // Then - power actions precede the management and history entries
        expect(labels('domekitchen-linux')).toStrictEqual([
            'Restart…',
            'Stop…',
            'Rename…',
            'Rebuild from its Machinefile…',
            'Its history',
            'Delete…',
        ]);
    });

    test('a stopped machine offers no Stop nor Restart', () => {
        // Given - tmp-bench9 is stopped
        // Then - Keep targets the stopped guest and replaces the power controls
        expect(menuOf(view, 'tmp-bench9', 'engine')[0]?.doing).toStrictEqual({
            kind: 'act',
            call: { name: 'machines.keep', inputs: { machine: 'tmp-bench9' } },
        });
        expect(labels('tmp-bench9')).toStrictEqual([
            'Keep it…',
            'Rename…',
            'Rebuild from its Machinefile…',
            'Its history',
            'Delete…',
        ]);
    });

    test('a machine that does not answer offers no Stop nor Restart, as the demo menu', () => {
        // Given - the fleet of the demo, whose tmp-desktop7-build runs and does not answer
        // Then - an unresponsive guest can be kept but cannot be stopped or restarted here
        expect(labels('tmp-desktop7-build')).toStrictEqual([
            'Keep it…',
            'Rename…',
            'Rebuild from its Machinefile…',
            'Its history',
            'Delete…',
        ]);
    });

    test('an unreachable device offers Try again, and a machine on it only its history', () => {
        // Given - the old Mac mini and its guest are unreachable
        // Then - the owner can retry or unlink the device and only read the guest history
        expect(labels('mac-mini-old')).toStrictEqual([
            'Try again',
            'Its history',
            'Unlink this device…',
        ]);
        expect(labels('strand-superstructure')).toStrictEqual(['Its history']);
    });

    test('the Mac the app runs on offers no Unlink, in its menu or in Find', () => {
        // Given - the fleet of the demo, whose local device is the MacBook Pro
        const local = aroundIn(fleetOf()).view.devices.find((one) => one.local);

        // Then - neither its menu nor a query for it holds Unlink, and Find lists it as a place to go
        expect(labels(local?.id ?? '')).not.toContain('Unlink this device…');
        const found = foundIn(aroundIn(fleetOf()).view, [], local?.name ?? '');
        expect(found.map((one) => one.label)).not.toContain(`Unlink ${local?.name ?? ''}…`);
        expect(found.some((one) => one.group === 'Machines' && one.label === local?.name)).toBe(
            true,
        );
    });

    test('during an operation Rebuild is closed and Delete becomes Stop and delete', async () => {
        // Given - a start running on tmp-bench9, which is stopped
        const busy = fleetOf();
        const running = busy.run(
            { inputs: { name: 'tmp-bench9' }, name: 'machines.start' },
            { kind: 'yes' },
        );
        const items = menuOf(aroundIn(busy).view, 'tmp-bench9');
        await running;

        // Then - the menu holds the row's rules
        expect(items.find((one) => one.label.startsWith('Rebuild'))?.disabled).toBe(true);
        expect(items.at(-1)?.label).toBe('Stop and delete…');
    });

    test('a machine that runs offers no Delete, and says to stop it first; one that is stopped does', () => {
        // Given - the fleet of the demo, one machine running and one stopped
        const [runs, stopped] = ['domekitchen-linux', 'tmp-bench9'].map((id) =>
            menuOf(view, id).find((one) => one.label === 'Delete…'),
        );

        // Then - the first is closed with the way there, before any name is typed
        expect(runs).toMatchObject({
            doing: { kind: 'unavailable', reason: 'It is running. Stop it first.' },
        });
        expect(stopped?.doing.kind).toBe('act');
    });

    test('a sign-in that waits at its page closes no act on its machine', async () => {
        // Given - a sign-in on domekitchen-linux whose code waits for its owner
        const asked = fleetOf();
        const running = asked.run(
            {
                inputs: { machine: 'domekitchen-linux', provider: 'gh' },
                name: 'accounts.sign-in',
            },
            { kind: 'yes' },
        );
        const { view: seen } = aroundIn(asked);
        const items = menuOf(seen, 'domekitchen-linux');
        await running;

        // Then - it is under way, and the machine can be stopped and restarted
        expect(seen.operations.some((one) => one.shown !== undefined)).toBe(true);
        const open = items.filter((one) => one.disabled !== true).map((one) => one.label);
        expect(open).toStrictEqual(expect.arrayContaining(['Restart…', 'Stop…']));
    });

    test('an empty query lists the needs first, then the pages', () => {
        // Given - the owner opens Find with outstanding needs and no query
        const found = foundIn(view, needs, '');
        // Then - needs precede navigation and the palette fits within sixteen rows
        expect(found[0]?.group).toBe('Needs you');
        expect(found.at(-1)?.group).toBe('Go to');
        expect(found.length).toBeLessThanOrEqual(16);
    });

    test('rebuild offers an explanation and no act in the menu and palette', () => {
        // Given - the machine is idle on either source
        const menu = menuOf(view, 'domekitchen-linux', 'engine');
        const fixture = menuOf(view, 'domekitchen-linux');
        const options = foundIn(view, [], 'rebuild domekitchen-linux', 'domekitchen-linux');
        const closed = {
            kind: 'unavailable',
            reason: 'Not available yet.',
        };
        // Then - neither menu nor palette carries a command to dispatch
        const rows = [menu, fixture].map((items) =>
            items.find((item) => item.label.startsWith('Rebuild')),
        );
        const expected = { disabled: true, doing: closed };
        expect(rows).toMatchObject([expected, expected]);
        expect(options.map((row) => row.doing)).toStrictEqual([closed]);
    });

    test('a need names its device by its name, and a need met in a place is not listed', () => {
        // Given - the fleet of the demo
        const listed = foundIn(view, needs, '')
            .filter((one) => one.group === 'Needs you')
            .map((one) => one.label);

        // Then - the device reads "Mac mini", and the macOS update met in System Settings is left out
        expect(listed).toContain('Mac mini: its disk is 86% full');
        expect(listed.filter((label) => label.startsWith('mac-mini:'))).toStrictEqual([]);
        expect(listed.filter((label) => label.includes('macOS 26.2'))).toStrictEqual([]);
    });

    test('on a machine, an empty query lists its acts', () => {
        // Given - the owner opens Find from the Linux guest
        const found = foundIn(view, [], '', 'domekitchen-linux');
        // Then - the open guest has a Stop action in its own group
        expect(
            found.filter((one) => one.group === 'domekitchen-linux').map((one) => one.label),
        ).toContain('Stop domekitchen-linux…');
    });

    test('a query keeps the rows that hold every word typed', () => {
        // Given - two active machines share the domekitchen prefix
        // Then - only the two matching Stop actions remain, Linux first
        expect(foundIn(view, needs, 'stop dome').map((one) => one.label)).toStrictEqual([
            'Stop domekitchen-linux…',
            'Stop domekitchen-macos…',
        ]);
    });

    test("the demo's hand-written Free space and system image rows are not listed (a decided difference)", () => {
        // Given - the fleet of the demo, searched for both
        const listed = [
            ...foundIn(view, needs, 'free space'),
            ...foundIn(view, needs, 'update the macos'),
        ].map((one) => one.label);

        // Then - no Actions row says either: the palette lists only acts formed from what the source serves
        expect(listed).toStrictEqual([]);
    });

    test('⌘Enter on a machine runs the verb its state calls for', () => {
        // Given - one guest is stopped and the other no longer responds
        // Then - the stopped guest starts and the unresponsive guest restarts by its own ID
        expect(verbOn(view, 'tmp-bench9')).toStrictEqual({
            call: { inputs: { name: 'tmp-bench9' }, name: 'machines.start' },
            kind: 'act',
        });
        expect(verbOn(view, 'tmp-desktop7-build')).toStrictEqual({
            call: { name: 'machines.restart', inputs: { name: 'tmp-desktop7-build' } },
            kind: 'act',
        });
    });

    test.each(CONFIRMED)('$name says itself in at most 20 visible words with its title', (call) => {
        // Given - a command requires confirmation
        // Then - the title and the visible explanation together fit in twenty words
        expect(visibleWords(call)).toBeLessThanOrEqual(20);
    });
});
