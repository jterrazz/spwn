import { bind, isPlanning, planning } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { steppingOf } from '@spwn/core/kernel/call/stepping';
import { background, exclusiveMaintenance } from '@spwn/core/kernel/confirmation/context';
import { wire } from '@spwn/core/kernel/schema/schema';

import { guarded, One } from '../guarded.ts';
import { holds } from '../held.ts';
import { beat, maintenance } from '../maintained.ts';
import { signing } from '../signing.ts';
import { spelled } from '../spelled.ts';
import type { Identified } from '../spelled.ts';
import { names, settled } from './__setup__/specimens.ts';
import { boxed, fleetOf, unread } from './__setup__/spelled.ts';
import { gate } from './__setup__/staged.ts';
import type { Gate } from './__setup__/staged.ts';

// value: an act of a Machinefile that reads, runs one step inside its machine, held at the machine's gate, then records.
function filing(name: string, gates: Readonly<Record<string, Gate>>, ran: string[]): Handler {
    const handler = bind(
        {
            answers: wire.any(),
            errors: [],
            example: name.replace('.', ' '),
            inputs: { machine: { help: 'machine', how: 'flag' } },
            mark: 'acts',
            name,
            summary: `Change ${name}.`,
        },
        async (context, { machine }) => {
            ran.push(`read ${machine}`);
            const step = steppingOf(context)(async () => {
                ran.push(`step ${machine}`);
                await gates[machine]?.through();
                if (machine === 'broken') {
                    throw new Error('the step failed');
                }
            });
            await step.catch(() => undefined);
            ran.push(`record ${machine}`);
            return machine;
        },
    );
    return {
        invoke: async (context, input) =>
            isPlanning(context)
                ? await Promise.resolve('planned')
                : await handler.invoke(context, input),
        meta: () => handler.meta(),
    };
}

// value: an engine over one lock table with the acts of a Machinefile and one other act, waits bounded to 50 ms.
function ground(gates: Readonly<Record<string, Gate>>, ...[identified, creation]: Identified[]) {
    const one = new One();
    const ran: string[] = [];
    const calls = guarded(one, background(), {
        calls: [
            'accounts.sign-in',
            'machinefile.apply',
            'machinefile.follow',
            'machinefile.update',
            'machines.exec',
            'machines.ssh',
            'machines.stop',
            'machines.wake',
            'plugins.install',
        ].map((name) => filing(name, gates, ran)),
        keyed: holds(names),
        log: { write: () => undefined },
        now: () => 0,
        spelled: spelled({ creation, identified, idOf: names.idOf }),
        turn: {
            grace: 50,
            wait: async (ms) => {
                await Bun.sleep(ms);
            },
        },
    });
    const ask = async (name: string, machine: string, context = background()): Promise<unknown> => {
        const called = calls.find((call) => call.meta().name === name);
        const answer = await settled(called?.invoke(context, JSON.stringify({ machine })));
        return answer instanceof Error ? answer.message : answer;
    };
    return { ask, one, ran };
}

// value: what an act that waited its bound for a machine an act holds is refused with.
function busyOf(machine: string, name = 'machinefile.apply'): string {
    return `engine.busy: ${name} holds ${machine} since 1970-01-01T00:00:00Z, and this call waited 50 ms for it`;
}

// value: what an act that needs the whole engine is refused with while an apply runs, whichever machine it is of.
const underWay = (machine: string): string =>
    `engine.busy: machinefile.apply of ${machine} is under way since 1970-01-01T00:00:00Z, and this call waited 50 ms for it`;

// invariant: a second machine waits for none of the commands an apply runs inside the first, and everything else an
// act of a Machinefile does it does alone, as every act that takes the turn.
describe('foreseen', () => {
    test('two applies asked at once on two machines run their steps at the same time, and each records alone', async () => {
        // Given - two machines whose steps are held
        const gates = { a: gate(), b: gate() };
        const { ask, ran } = ground(gates);

        // When - both are applied, and both steps are reached before either ends
        const both = [ask('machinefile.apply', 'a'), ask('machinefile.apply', 'b')];
        await gates.a.reached;
        await gates.b.reached;
        const during = [...ran];
        gates.b.letGo();
        gates.a.letGo();

        // Then - each answered, and recorded once its own step ended
        expect([during, await Promise.all(both), ran.slice(4).toSorted()]).toStrictEqual([
            ['read a', 'step a', 'read b', 'step b'],
            ['a', 'b'],
            ['record a', 'record b'],
        ]);
    });

    test('a machine is followed while a step of another runs, and a second act on the same machine is refused by the first', async () => {
        // Given - an apply of a held in its step
        const gates = { a: gate() };
        const { ask, ran } = ground(gates);
        const applying = ask('machinefile.apply', 'a');
        await gates.a.reached;

        // When - b is followed, then a updated
        const followed = await ask('machinefile.follow', 'b');
        const same = await ask('machinefile.update', 'a');
        gates.a.letGo();

        // Then - b was followed at once, a refused, and the apply ended
        expect([followed, same, await applying, ran.at(-1)]).toStrictEqual([
            'b',
            busyOf('a'),
            'a',
            'record a',
        ]);
    });

    test.each(['machines.exec', 'machines.ssh', 'machines.stop', 'plugins.install'])(
        '%s of another machine answers while a step of an apply runs, and of the same machine is refused by the apply',
        async (name) => {
            // Given - an apply of a machine, asked by its name, held in its step
            const gates = { 'Dev Box': gate() };
            const { ask, ran } = ground(gates, fleetOf(boxed));
            const applying = ask('machinefile.apply', 'Dev Box');
            await gates['Dev Box'].reached;

            // When - the act is asked of another machine, then of the same one by its id
            const other = await ask(name, 'other');
            const same = await ask(name, 'dev-1');
            gates['Dev Box'].letGo();

            // Then - the other answered, the same was refused and did nothing
            expect([other, same, await applying]).toStrictEqual([
                'other',
                busyOf('dev-1'),
                'Dev Box',
            ]);
            expect(ran).not.toContain('read dev-1');
        },
    );

    test('two installs on two machines run their steps at the same time, and two on one machine do not', async () => {
        // Given - two machines whose steps are held
        const gates = { a: gate(), b: gate() };
        const { ask, ran } = ground(gates);

        // When - both are installed on, and the first a second time
        const both = [ask('plugins.install', 'a'), ask('plugins.install', 'b')];
        await gates.a.reached;
        await gates.b.reached;
        const again = await ask('plugins.install', 'a');
        const during = [...ran];
        gates.a.letGo();
        gates.b.letGo();

        // Then - both stepped together, and the second on one machine was refused by its first
        expect([during, await Promise.all(both), again]).toStrictEqual([
            ['read a', 'step a', 'read b', 'step b'],
            ['a', 'b'],
            busyOf('a', 'plugins.install'),
        ]);
    });

    test.each([
        ['machines.wake', 'b'],
        ['machines.stop', 'This Mac'],
        ['plugins.install', 'This Mac'],
        ['machines.exec', ''],
        ['machinefile.apply', 'This Mac'],
        ['machinefile.apply', ''],
    ])(
        '%s of « %s » waits for the whole of an apply, its steps included',
        async (name, machine) => {
            // Given - an apply of a held in its step
            const gates = { a: gate() };
            const { ask, ran } = ground(gates);
            const applying = ask('machinefile.apply', 'a');
            await gates.a.reached;

            // When - the act is asked
            const refused = await ask(name, machine);
            gates.a.letGo();
            await applying;

            // Then - it was refused by the apply, and did nothing
            expect([refused, ran]).toStrictEqual([underWay('a'), ['read a', 'step a', 'record a']]);
        },
    );

    test.each([
        ['machines.wake', 'b', underWay('a')],
        ['machines.stop', 'a', busyOf('a')],
    ])(
        '%s of « %s » refused after its wait holds back no act that follows, and never runs, even once the apply ended',
        async (name, machine, said) => {
            // Given - an act refused after its whole wait for an apply of a, held in its step
            const gates = { a: gate() };
            const { ask, ran } = ground(gates);
            const applying = ask('machinefile.apply', 'a');
            await gates.a.reached;
            const refused = await ask(name, machine);

            // When - an act of b is asked while the apply still runs, then the apply ends
            const next = await ask('machines.ssh', 'b');
            gates.a.letGo();
            await applying;
            await Bun.sleep(100);

            // Then - the act of b answered at once, and the refused one had no effect
            expect([refused, next, ran]).toStrictEqual([
                said,
                'b',
                ['read a', 'step a', 'read b', 'step b', 'record b', 'record a'],
            ]);
        },
    );

    test('a plan asked while an apply runs a step of the same machine answers at once', async () => {
        // Given - an apply of a held in its step, and an act of the whole turn that waits for it
        const held = gate();
        const { ask } = ground({ a: held });
        const applying = ask('machinefile.apply', 'a');
        await held.reached;
        const stopping = ask('machines.wake', 'c');

        // When - a plan of b is asked behind an act that waits
        const planned = await ask('machinefile.update', 'b', planning(background()));
        held.letGo();

        // Then - the plan answered while both held
        expect([planned, await applying, typeof (await stopping)]).toStrictEqual([
            'planned',
            'a',
            'string',
        ]);
    });

    test('an act takes the turn back before it records, past the bound of a wait, and records after a step that failed', async () => {
        // Given - an apply whose step is held, then a follow of b that holds the turn while it reads
        const gates = { b: gate(), broken: gate() };
        const { ask, one, ran } = ground(gates);
        const applying = ask('machinefile.apply', 'broken');
        await gates.broken.reached;
        const turned = one.tried([{ name: 'turn', shared: false }], 'machinefile.follow')?.release;

        // When - the step fails while the turn is held for longer than a wait
        gates.broken.letGo();
        await Bun.sleep(120);
        const waiting = [...ran];
        turned?.();

        // Then - it recorded only once it held the turn again
        expect([typeof turned, waiting, await applying, ran.at(-1)]).toStrictEqual([
            'function',
            ['read broken', 'step broken'],
            'broken',
            'record broken',
        ]);
    });

    test('a step of a machine leaves the beats of the others running, skips its own, and holds the upkeep of the engine', async () => {
        // Given - an apply of a held in its step
        const gates = { a: gate() };
        const { ask, one } = ground(gates);
        const applying = ask('machinefile.apply', 'a');
        await gates.a.reached;

        // When - each machine is beaten
        const beats = ['a', 'b'].map((machine) => {
            const ended = beat(one, machine);
            ended?.();
            return typeof ended;
        });
        const upkeep = exclusiveMaintenance(maintenance(background(), one));
        gates.a.letGo();
        await applying;

        // Then - a alone was skipped, and the upkeep found the engine held
        expect([beats, upkeep]).toStrictEqual([['undefined', 'function'], undefined]);
    });

    test.each([
        ['Dev Box', 'dev-1'],
        ['dev-1', 'Dev Box'],
    ])(
        'one machine asked as « %s » then as « %s » has one key: the second act is refused by the first, another machine by neither',
        async (first, second) => {
            // Given - an apply of a machine, asked by one of its two words, held in its step
            const gates = { [first]: gate() };
            const { ask } = ground(gates, fleetOf(boxed));
            const applying = ask('machinefile.apply', first);
            await gates[first]?.reached;

            // When - the same machine is applied by its other word, then another machine
            const same = await ask('machinefile.apply', second);
            const other = await ask('machinefile.apply', 'other');
            gates[first]?.letGo();

            // Then - the machine was refused, the other answered
            expect([same, other, await applying]).toStrictEqual([busyOf('dev-1'), 'other', first]);
        },
    );

    test('an act whose machine took another id while it waited takes the key of the machine its word names now', async () => {
        // Given - a follow of a machine that waits for the turn, then a word that names a machine being applied
        const gates = { held: gate() };
        const fleet: Record<string, string> = { held: 'held', moving: 'old' };
        const { ask, one, ran } = ground(gates, fleetOf(fleet));
        const applying = ask('machinefile.apply', 'held');
        await gates.held.reached;
        const letGo = one.tried([{ name: 'turn', shared: false }], 'machines.edit')?.release;
        const following = ask('machinefile.follow', 'moving');
        await Bun.sleep(10);

        // When - the word is moved to the machine being applied, and the turn let go
        fleet.moving = 'held';
        letGo?.();
        const followed = await following;
        gates.held.letGo();
        await applying;

        // Then - the follow was refused by the apply, and did nothing
        expect([typeof letGo, followed, ran]).toStrictEqual([
            'function',
            busyOf('held'),
            ['read held', 'step held', 'record held'],
        ]);
    });

    test.each([
        ['accounts.sign-in', 'dev-1@2', 'engine.machine-changed: Dev Box', []],
        ['machines.stop', 'dev-1@2', 'engine.machine-changed: Dev Box', []],
        ['accounts.sign-in', 'dev-1@1', 'Dev Box', ['read Dev Box']],
        ['accounts.sign-in', '', 'Dev Box', ['read Dev Box']],
    ])(
        '%s that waited for a machine made as dev-1@1 and finds « %s » there answers « %s »',
        async (name, now, said, does) => {
            // Given - an act held on a machine, and another asked of it by its name, which waits behind it
            const fleet = { 'Dev Box': 'dev-1@1' };
            const { ask, one, ran } = ground({}, fleetOf(boxed), async (context, word) => {
                const read = await fleetOf(fleet)(context, word);
                return read === '' ? await unread(context, word) : read;
            });
            const keys = ['turn', signing('dev-1')].map((key) => ({ name: key, shared: false }));
            const letGo = one.tried(keys, 'machines.edit')?.release;
            const waiting = ask(name, 'Dev Box');
            await Bun.sleep(10);

            // When - the machine is what the fleet says now, and its turn is let go
            fleet['Dev Box'] = now;
            letGo?.();

            // Then - it acts on the machine it was asked for alone, or on one nobody can read
            expect([await waiting, ran.slice(0, 1)]).toStrictEqual([said, does]);
        },
    );

    test.each([
        ['a fleet that cannot be read', 'b', unread],
        ['another spelling of This Mac', 'THIS MAC', fleetOf(boxed)],
    ])('%s takes the turn whole', async (_case, machine, identified) => {
        // Given - an apply of a machine the fleet names, held in its step
        const gates = { 'dev-1': gate() };
        const { ask } = ground(gates, identified);
        const applying = ask('machinefile.apply', 'dev-1');
        await gates['dev-1'].reached;

        // When - the act is asked
        const refused = await ask('machinefile.follow', machine);
        gates['dev-1'].letGo();
        await applying;

        // Then - it waited for the whole apply
        expect(refused).toBe(underWay('dev-1'));
    });
});
