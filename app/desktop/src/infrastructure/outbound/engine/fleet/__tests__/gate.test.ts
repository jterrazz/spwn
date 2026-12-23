import { describe, expect, test } from 'vitest';

import { windowed } from '../../__tests__/windowed.ts';
import { ABSENT, FLEET, heard, last, line } from './bench.ts';

const FAILED = line({ failure: { code: 'machine.host-failed', when: 'the list broke' } });
const REFUSED = line({
    failure: { code: 'machine.no-hypervisor', type: 'refused', when: 'the list broke' },
});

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
    { name: 'checks.run', inputs: { machine: 'm1' } },
    { name: 'accounts.sign-in', inputs: { account: 'gh', on: 'm1' } },
    { name: 'settings.set', inputs: { for: 'm1', name: 'git', value: 'on' } },
    { name: 'machinefile.apply', inputs: { machines: ['m2', 'm1'], seen: ['a', 'b'] } },
] as const;

describe('gate', () => {
    test('a list that fails while the engine answers keeps its long backoff', () => {
        // Given - ten minutes of an engine whose hypervisor cannot list its guests
        const { engine, fleet, timer } = windowed();
        heard(fleet.devices);
        let answered = 0;
        for (let second = 0; second < 600; second += 1) {
            for (const one of engine.of('machines.watch').slice(answered)) {
                one.tell(FAILED);
            }
            answered = engine.of('machines.watch').length;
            timer.pass(1000);
        }

        // Then - at 0, 1, 3, 7, 15, 31 and 63 seconds, then once a minute
        expect(answered).toBe(15);
    });

    test.each([
        ['failed', FAILED],
        ['refused', REFUSED],
    ])('a list that keeps being %s holds only the acts that name a guest', async (_, broken) => {
        // Given - a fleet once read, then ten minutes of the list alone failing
        const { engine, fleet, timer } = windowed();
        const reads = heard(fleet.devices);
        engine.of('machines.watch')[0]?.tell(line({ each: FLEET }));
        const open = OPEN.map((call) => fleet.built(call.name, call));
        const closed = GUESTS.map((call) => fleet.built(call.name, call));
        engine.of('machines.watch')[0]?.tell(broken);
        let answered = 1;
        for (let second = 0; second < 600; second += 1) {
            for (const one of engine.of('machines.watch').slice(answered)) {
                one.tell(broken);
            }
            answered = engine.of('machines.watch').length;
            timer.pass(1000);
        }
        const kept = last(reads);
        const ran = GUESTS.map(async (call) => await fleet.run(call, { kind: 'yes' }));
        const held = await Promise.all(ran);
        const [cancel] = OPEN;
        const cancelled = fleet.run(cancel, { kind: 'yes' });
        engine.of('operations.cancel')[0]?.tell(line({ answer: {} }));
        const done = await cancelled;

        // Then - every act was open before, the ones that name no guest still are, and one reaches the engine
        expect([
            ...open,
            ...closed,
            ...OPEN.map((call) => fleet.built(call.name, call)),
        ]).not.toContain(false);
        expect(GUESTS.map((call) => fleet.built(call.name, call))).not.toContain(true);
        expect([...held, done].map((one) => one.kind)).toStrictEqual([
            ...GUESTS.map(() => 'refused'),
            'done',
        ]);
        expect(GUESTS.flatMap((call) => engine.of(call.name))).toStrictEqual([]);
        expect(kept).toMatchObject({
            at: Date.parse('2026-12-13T10:00:00Z'),
            kept: true,
            refresh: { kind: 'unread', said: 'the list broke' },
        });
    });

    test('a retry asks a failing list at once and a fresh list reopens its guests', () => {
        // Given - a refused list, which would wait a minute on its own
        const { engine, fleet } = windowed();
        const reads = heard(fleet.devices);
        engine.of('machines.watch')[0]?.tell(line({ each: FLEET }));
        engine.of('machines.watch')[0]?.tell(REFUSED);
        const [start] = GUESTS;
        const read = last(reads);
        const tryAgain = read?.kind === 'read' ? read.refresh?.retry : undefined;
        tryAgain?.();
        const asked = last(reads);
        const waiting = fleet.built(start.name, start);
        engine.of('machines.watch')[1]?.tell(line({ each: FLEET }));

        // Then - one new watch, a waiting list still held, then a current one
        expect(asked).toMatchObject({ kept: true, refresh: { kind: 'waiting' } });
        expect(engine.of('machines.watch')).toHaveLength(2);
        expect([waiting, fleet.built(start.name, start)]).toStrictEqual([false, true]);
        expect(last(reads)).toMatchObject({ kept: false });
        expect(last(reads)).not.toHaveProperty('refresh');
    });

    test('a first list that fails offers one retry, silent until it answers', () => {
        // Given - a list never read, refused, then asked again by a press
        const { engine, fleet, timer } = windowed();
        const reads = heard(fleet.devices);
        engine.of('machines.watch')[0]?.tell(FAILED);
        timer.pass(1000);
        const automatic = last(reads);
        const tryAgain = automatic?.kind === 'unread' ? automatic.retry : undefined;
        tryAgain?.();
        tryAgain?.();
        const pressed = last(reads);
        engine.of('machines.watch')[1]?.tell(line({ each: { machines: [] } }));
        engine.of('machines.watch')[2]?.tell(line({ each: FLEET }));

        // Then - the window's own try changes nothing on screen, two presses ask once, the late answer is dropped
        expect(automatic).toMatchObject({ kind: 'unread', said: 'the list broke' });
        expect(pressed).toStrictEqual({ kind: 'waiting' });
        expect(engine.of('machines.watch').map((one) => one.hung())).toStrictEqual([
            true,
            true,
            false,
        ]);
        expect(fleet.built('machines.start', GUESTS[0])).toBe(true);
    });

    test('the first failure after a long outage is tried again within two seconds', () => {
        // Given - ten minutes with no engine, then one whose first list fails
        const { engine, fleet, timer } = windowed();
        heard(fleet.devices);
        const watches = () => engine.of('machines.watch');
        let answered = 0;
        for (let second = 0; second < 600; second += 1) {
            for (const one of watches().slice(answered)) {
                one.tell(ABSENT);
            }
            answered = watches().length;
            timer.pass(1000);
        }
        timer.pass(4000);
        const before = watches().length;
        watches().at(-1)?.tell(FAILED);
        timer.pass(1000);

        // Then - one more try, not a minute away
        expect(watches()).toHaveLength(before + 1);
    });

    test('a list silent after a reveal expires, says so and is asked again on its own', () => {
        // Given - a fleet once read, hidden, then a watch that neither answers nor fails
        const { engine, fleet, show, timer } = windowed();
        const reads = heard(fleet.devices);
        engine.of('machines.watch')[0]?.tell(line({ each: FLEET }));
        show(false);
        show(true);
        const early = last(reads);
        timer.pass(32_000);
        const expired = last(reads);
        const late = engine.of('machines.watch')[1];
        late?.tell(line({ each: FLEET }));
        const held = fleet.built('machines.start', GUESTS[0]);
        timer.pass(1000);
        engine.of('machines.watch')[2]?.tell(line({ each: FLEET }));

        // Then - refreshing, then failed with the kept fleet, the late answer dropped, and the next one read
        expect(early).toMatchObject({ kept: true, refresh: { kind: 'waiting' } });
        expect(expired).toMatchObject({
            kept: true,
            refresh: { kind: 'unread', said: 'No response.' },
        });
        expect([late?.hung(), held]).toStrictEqual([true, false]);
        expect(last(reads)).toMatchObject({ kept: false });
    });

    test('a failing list leaves the linked devices to their own list', async () => {
        // Given - a linked device read, the machine list broken, then an act that asks both again
        const { acts, engine, fleet } = windowed();
        const unlink = { name: 'devices.forget', inputs: { device: 'lab' } };
        const lab = line({ answer: { devices: [], linked: [{ name: 'lab' }] } });
        heard(fleet.devices);
        engine.of('machines.watch')[0]?.tell(line({ each: FLEET }));
        engine.of('devices.list')[0]?.tell(lab);
        engine.of('machines.watch')[0]?.tell(FAILED);
        const listed = fleet.built(unlink.name, unlink);
        acts.answered();
        const unverified = fleet.built(unlink.name, unlink);
        const refused = await fleet.run(unlink, { kind: 'typed', name: 'lab' });
        engine.of('devices.list')[1]?.tell(lab);

        // Then - the unlink is open only while the list of the devices is fresh
        expect([listed, unverified, fleet.built(unlink.name, unlink)]).toStrictEqual([
            true,
            false,
            true,
        ]);
        expect(refused.kind).toBe('refused');
        expect(engine.of('devices.forget')).toStrictEqual([]);
    });

    test('hidden and refreshing devices cannot accept actions', async () => {
        // Given - an action that was available before suspension
        const { fleet, engine, show } = windowed();
        const reads = heard(fleet.devices);
        const call = { name: 'machines.start', inputs: { name: 'm2' } };
        engine.of('machines.watch')[0]?.tell(line({ each: FLEET }));
        const before = fleet.built(call.name, call);
        show(false);
        const hidden = fleet.built(call.name, call);
        show(true);

        // Then - no preview or confirmed action while the old target is all we have
        expect([before, hidden, fleet.built(call.name, call)]).toStrictEqual([true, false, false]);
        expect(last(reads)).toMatchObject({ kind: 'read', kept: true });
        await expect(fleet.preview?.('m2', 'apps', false)).rejects.toThrow('Select a change');
        const result = await fleet.run(call, { kind: 'yes' });
        expect(result.kind).toBe('refused');
        expect(engine.of('machines.start')).toHaveLength(0);
    });

    test('a hidden window waits for its list without a limit', async () => {
        // Given - a list to read again, and a window hidden for a minute before it comes back
        const { acts, fleet, engine, show, timer } = windowed();
        heard(fleet.devices);
        engine.of('machines.watch')[0]?.tell(line({ each: FLEET }));
        acts.answered();
        const fresh = fleet.fresh?.();
        show(false);
        timer.pass(60_000);
        show(true);
        engine
            .of('machines.watch')
            .at(-1)
            ?.tell(line({ each: FLEET }));

        // Then - being out of sight is no failure
        await expect(fresh).resolves.toBe(true);
    });

    test('a broken reply after suspension cannot revalidate a missing machine', () => {
        // Given - the previous watch answers late, then the new one breaks
        const { fleet, engine, show } = windowed();
        const reads = heard(fleet.devices);
        const call = { name: 'machines.start', inputs: { name: 'm2' } };
        engine.of('machines.watch')[0]?.tell(line({ each: FLEET }));
        show(false);
        show(true);
        engine.of('machines.watch')[0]?.tell(line({ each: FLEET }));
        engine.of('machines.watch')[1]?.tell(ABSENT);

        // Then - keep the target unavailable through the failure and the new empty list
        expect(last(reads)).toMatchObject({ kind: 'read', kept: true });
        expect(fleet.built(call.name, call)).toBe(false);
        show(false);
        show(true);
        engine
            .of('machines.watch')
            .at(-1)
            ?.tell(line({ each: { machines: [] } }));
        expect(fleet.built(call.name, call)).toBe(false);
    });

    test('late detail and pairing answers cannot revalidate a broken watch', () => {
        // Given - the watch breaks while the additional reads are outstanding
        const { fleet, engine } = windowed();
        const reads = heard(fleet.devices);
        const watch = engine.of('machines.watch')[0];
        watch?.tell(line({ each: FLEET }));
        watch?.tell(ABSENT);
        engine.of('machines.show')[0]?.tell(line({ answer: { cpus: 2 } }));
        engine.of('devices.list')[0]?.tell(line({ answer: { devices: [] } }));

        // Then - only the next watch can enable actions
        expect(last(reads)).toMatchObject({ kind: 'read', kept: true });
        expect(fleet.built('machines.start')).toBe(false);
    });
});
