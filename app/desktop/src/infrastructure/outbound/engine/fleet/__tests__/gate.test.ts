import { describe, expect, test } from 'vitest';

import { windowed } from '../../__tests__/windowed.ts';
import { ABSENT, changed, FLEET, heard, last, line } from './bench.ts';

const FAILURE = { failure: { code: 'machine.host-failed', when: 'the list broke' } };
const REFUSAL = {
    failure: { code: 'machine.no-hypervisor', type: 'refused', when: 'the list broke' },
};
const FAILED = line(FAILURE);

// value: acts that name no guest of the list, the first of them run to its end.
const OPEN = [
    { name: 'operations.cancel', inputs: { id: 'o1' } },
    { name: 'machines.start', inputs: { name: 'm2', need: 'n1' } },
    { name: 'rules.disable', inputs: { rule: 'nightly' } },
    { name: 'upkeep.set', inputs: { at: '03:00' } },
    { name: 'checks.run', inputs: { machine: 'This Mac' } },
    { name: 'settings.set', inputs: { for: 'This Mac', name: 'git', value: 'on' } },
] as const;

// value: acts that name a guest, by its id or its name.
const GUESTS = [
    { name: 'machines.start', inputs: { name: 'm2' } },
    { name: 'machines.stop', inputs: { names: ['domekitchen-linux'] } },
    { name: 'machines.keep', inputs: { machine: 'm2' } },
    { name: 'machines.edit', inputs: { machine: 'm2', name: 'Lab' } },
    { name: 'checks.run', inputs: { machine: 'm1' } },
    { name: 'accounts.sign-in', inputs: { account: 'gh', on: 'm1' } },
    { name: 'settings.set', inputs: { for: 'm1', name: 'git', value: 'on' } },
    { name: 'machinefile.apply', inputs: { machines: ['m2', 'm1'], seen: ['a', 'b'] } },
] as const;

describe('gate', () => {
    test('a list that fails while the engine answers is left to the watch, never asked in a loop', async () => {
        // Given - ten minutes of an engine whose hypervisor cannot list its guests
        const { engine, fleet, timer } = windowed();
        const reads = heard(fleet.devices);
        engine.of('machines.list')[0]?.tell(FAILED);
        await changed(engine, 'machines.list', FAILURE);
        for (let second = 0; second < 600; second += 1) {
            timer.pass(1000);
        }

        // Then - asked once, one watch, and the reason still said
        expect(
            [engine.of('machines.list'), engine.of('facts.watch')].map((all) => all.length),
        ).toStrictEqual([1, 1]);
        expect(last(reads)).toMatchObject({ kind: 'unread', said: 'the list broke' });
    });

    test.each([
        ['failed', FAILURE],
        ['refused', REFUSAL],
    ])('a list that %s holds only the acts that name a guest', async (_, broken) => {
        // Given - a fleet once read, then the list alone failing, again at each press
        const { engine, fleet } = windowed();
        const reads = heard(fleet.devices);
        engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
        const before = [...OPEN, ...GUESTS].map((call) => fleet.held?.(call));
        await changed(engine, 'machines.list', broken);
        const kept = last(reads);
        const during = [...OPEN, ...GUESTS].map((call) => fleet.held?.(call));
        const ran = GUESTS.map(async (call) => await fleet.run(call, { kind: 'yes' }));
        await Promise.resolve();
        engine.of('machines.list').at(-1)?.tell(line(broken));
        const refused = await Promise.all(ran);
        const [cancel] = OPEN;
        const cancelled = fleet.run(cancel, { kind: 'yes' });
        engine.of('operations.cancel')[0]?.tell(line({ answer: {} }));

        // Then - each guest's act says why at the answer, and nothing was sent; the others were never held
        const free = OPEN.map(() => false);
        expect([before, during]).toStrictEqual([
            [...free, ...GUESTS.map(() => false)],
            [...free, ...GUESTS.map(() => true)],
        ]);
        expect([
            refused.every((one) => one.kind === 'refused' && one.old === true),
            GUESTS.flatMap((call) => engine.of(call.name)),
        ]).toStrictEqual([true, []]);
        await expect(cancelled).resolves.toMatchObject({ kind: 'done' });
        expect(kept).toMatchObject({
            at: Date.parse('2026-12-13T10:00:00Z'),
            kept: true,
            refresh: { kind: 'unread', said: 'the list broke' },
        });
    });

    test('a retry asks a failing list at once and a fresh list reopens its guests', async () => {
        // Given - a list the watch says is refused
        const { engine, fleet } = windowed();
        const reads = heard(fleet.devices);
        engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
        await changed(engine, 'machines.list', REFUSAL);
        const [start] = GUESTS;
        const read = last(reads);
        const tryAgain = read?.kind === 'read' ? read.refresh?.retry : undefined;
        tryAgain?.();
        const asked = last(reads);
        const waiting = fleet.held?.(start);
        engine.of('machines.list')[1]?.tell(line({ answer: FLEET }));

        // Then - one new read, a waiting list still held, then a current one
        expect(asked).toMatchObject({ kept: true, refresh: { kind: 'waiting' } });
        expect(engine.of('machines.list')).toHaveLength(2);
        expect([waiting, fleet.held?.(start)]).toStrictEqual([true, false]);
        expect(last(reads)).toMatchObject({ kept: false });
        expect(last(reads)).not.toHaveProperty('refresh');
    });

    test('a first list that fails offers one retry, silent until it answers', () => {
        // Given - a list never read, refused, then asked again by a press
        const { engine, fleet, timer } = windowed();
        const reads = heard(fleet.devices);
        engine.of('machines.list')[0]?.tell(FAILED);
        timer.pass(1000);
        const automatic = last(reads);
        const tryAgain = automatic?.kind === 'unread' ? automatic.retry : undefined;
        tryAgain?.();
        tryAgain?.();
        const pressed = last(reads);
        engine.of('machines.list')[1]?.tell(line({ answer: FLEET }));

        // Then - the window tries nothing on its own, and two presses ask once
        expect(automatic).toMatchObject({ kind: 'unread', said: 'the list broke' });
        expect(pressed).toStrictEqual({ kind: 'waiting' });
        expect(engine.of('machines.list')).toHaveLength(2);
        expect(fleet.held?.(GUESTS[0])).toBe(false);
    });

    test('a list silent after a reveal expires, says so and is asked again on its own', () => {
        // Given - a fleet once read, hidden, then a watch that neither answers nor fails
        const { engine, fleet, show, timer } = windowed();
        const reads = heard(fleet.devices);
        engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
        show(false);
        show(true);
        const early = last(reads);
        timer.pass(32_000);
        const expired = last(reads);
        const late = engine.of('machines.list')[1];
        late?.tell(line({ answer: FLEET }));
        const held = fleet.held?.(GUESTS[0]);
        timer.pass(1000);
        engine.of('machines.list')[2]?.tell(line({ answer: FLEET }));

        // Then - refreshing, then failed with the kept fleet, the late answer dropped, and the next one read
        expect(early).toMatchObject({ kept: true, refresh: { kind: 'waiting' } });
        expect(expired).toMatchObject({
            kept: true,
            refresh: { kind: 'unread', said: 'No response.' },
        });
        expect([late?.hung(), held]).toStrictEqual([true, true]);
        expect(last(reads)).toMatchObject({ kept: false });
    });

    test('a failing list leaves the linked devices to their own list', async () => {
        // Given - a linked device read, the machine list broken, then an act that asks both again
        const { acts, engine, fleet } = windowed();
        const unlink = { name: 'devices.forget', inputs: { device: 'lab' } };
        const lab = line({ answer: { devices: [], linked: [{ name: 'lab' }] } });
        heard(fleet.devices);
        engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
        engine.of('devices.list')[0]?.tell(lab);
        await changed(engine, 'machines.list', FAILURE);
        const listed = fleet.built(unlink.name, unlink);
        const free = fleet.held?.(unlink);
        acts.answered();
        const waiting = fleet.held?.(unlink);
        engine.of('devices.list')[1]?.tell(lab);

        // Then - the unlink waits only for the list of the devices
        expect([listed, free, waiting, fleet.held?.(unlink)]).toStrictEqual([
            true,
            false,
            true,
            false,
        ]);
    });

    test('an act pressed while the list is read again waits for it, and nothing goes to a machine that left', async () => {
        // Given - an action that was available before suspension
        const { fleet, engine, show } = windowed();
        const reads = heard(fleet.devices);
        const call = { name: 'machines.start', inputs: { name: 'm2' } };
        engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
        const before = fleet.held?.(call);
        show(false);
        const hidden = fleet.held?.(call);
        show(true);

        // Then - no preview or confirmed action while the old target is all we have
        expect([before, hidden, fleet.held?.(call)]).toStrictEqual([false, true, true]);
        expect(last(reads)).toMatchObject({ kind: 'read', kept: true });
        await expect(fleet.preview?.('m2', 'apps', false)).rejects.toThrow('Select a change');
        const ran = fleet.run(call, { kind: 'yes' });
        engine
            .of('machines.list')[1]
            ?.tell(line({ answer: { machines: FLEET.machines.slice(0, 2) } }));
        await expect(ran).resolves.toStrictEqual({
            kind: 'refused',
            said: 'This Mac does not list tmp-bench9. It may have been renamed or deleted. Nothing was sent.',
        });
        expect(engine.of('machines.start')).toHaveLength(0);
    });

    test('a hidden window waits for its list without a limit', async () => {
        // Given - a list to read again, and a window hidden for a minute before it comes back
        const { acts, fleet, engine, show, timer } = windowed();
        heard(fleet.devices);
        engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
        acts.answered();
        const fresh = fleet.fresh?.();
        show(false);
        timer.pass(60_000);
        show(true);
        engine
            .of('machines.list')
            .at(-1)
            ?.tell(line({ answer: FLEET }));

        // Then - being out of sight is no failure
        await expect(fresh).resolves.toBe(true);
    });

    test('a broken reply after suspension cannot revalidate a missing machine', () => {
        // Given - the previous watch answers late, then the new one breaks
        const { fleet, engine, show } = windowed();
        const reads = heard(fleet.devices);
        const call = { name: 'machines.start', inputs: { name: 'm2' } };
        engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
        show(false);
        show(true);
        engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
        engine.of('machines.list')[1]?.tell(ABSENT);

        // Then - keep the target unavailable through the failure and the new empty list
        expect(last(reads)).toMatchObject({ kind: 'read', kept: true });
        expect(fleet.held?.(call)).toBe(true);
        show(false);
        show(true);
        engine
            .of('machines.list')
            .at(-1)
            ?.tell(line({ answer: { machines: [] } }));
        expect(fleet.built(call.name, call)).toBe(false);
    });

    test('late detail and pairing answers cannot revalidate a broken watch', async () => {
        // Given - the watch breaks while the additional reads are outstanding
        const { fleet, engine } = windowed();
        const reads = heard(fleet.devices);
        engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
        await Promise.resolve();
        engine.of('facts.watch')[0]?.tell(ABSENT);
        engine.of('machines.show')[0]?.tell(line({ answer: { cpus: 2 } }));
        engine.of('devices.list')[0]?.tell(line({ answer: { devices: [] } }));

        // Then - only the next list can let an act go
        expect(last(reads)).toMatchObject({ kind: 'read', kept: true });
        expect(fleet.held?.(GUESTS[0])).toBe(true);
    });
});
