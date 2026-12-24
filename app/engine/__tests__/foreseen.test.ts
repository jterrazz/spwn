import { bind, isPlanning, planning } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { steppingOf } from '@spwn/core/kernel/call/stepping';
import { background, exclusiveMaintenance } from '@spwn/core/kernel/confirmation/context';
import { wire } from '@spwn/core/kernel/schema/schema';

import { beat, guarded, maintenance, One } from '../guarded.ts';
import { holds } from '../held.ts';
import { names, settled } from './__setup__/specimens.ts';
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
function ground(gates: Readonly<Record<string, Gate>>) {
    const one = new One();
    const ran: string[] = [];
    const calls = guarded(one, background(), {
        calls: [
            'machinefile.apply',
            'machinefile.follow',
            'machinefile.update',
            'machines.stop',
        ].map((name) => filing(name, gates, ran)),
        keyed: holds(names),
        log: { write: () => undefined },
        now: () => 0,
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
            'engine.busy: machinefile.apply holds the engine since 1970-01-01T00:00:00Z, and this call waited 50 ms for it',
            'a',
            'record a',
        ]);
    });

    test.each([
        ['machines.stop', 'b'],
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
            expect([refused, ran]).toStrictEqual([
                'engine.busy: machinefile.apply holds the engine since 1970-01-01T00:00:00Z, and this call waited 50 ms for it',
                ['read a', 'step a', 'record a'],
            ]);
        },
    );

    test('a plan asked while an apply runs a step of the same machine answers at once', async () => {
        // Given - an apply of a held in its step, and a stop of c that waits for it
        const held = gate();
        const { ask } = ground({ a: held });
        const applying = ask('machinefile.apply', 'a');
        await held.reached;
        const stopping = ask('machines.stop', 'c');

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
        const turned = one.tried([{ name: 'turn', shared: false }], 'machinefile.follow');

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
});
