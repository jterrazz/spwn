import { describe, expect, test } from 'vitest';

import type { Fed, Operation } from '../../../../application/operations/state.ts';
import { nextEngine } from '../engine.ts';
import { lined } from '../fleet/__tests__/bench.ts';
import type { Lined } from '../fleet/__tests__/bench.ts';
import type { Heard, Timer } from '../watched.ts';

type Held = { call: string; hung: boolean; tell: (heard: Heard) => void };

// value: a clock moved by hand, and an engine whose every call is held until a proof tells it what to say.
function bench(): {
    readonly asked: Held[];
    readonly move: (ms: number) => void;
    readonly timer: Timer;
    readonly transport: Lined;
} {
    let now = 0;
    const waits: { at: number; run: () => void; stopped: boolean }[] = [];
    const asked: Held[] = [];
    return {
        asked,
        move: (ms) => {
            now += ms;
            for (const wait of waits.filter((each) => !each.stopped && each.at <= now)) {
                wait.stopped = true;
                wait.run();
            }
        },
        timer: {
            after: (ms, run) => {
                const wait = { at: now + ms, run, stopped: false };
                waits.push(wait);
                return () => {
                    wait.stopped = true;
                };
            },
        },
        transport: lined((call, _input, tell) => {
            const held = { call, hung: false, tell };
            asked.push(held);
            return () => {
                held.hung = true;
            };
        }),
    };
}

function line(value: unknown): Heard {
    return { kind: 'line', line: JSON.stringify(value) };
}

const MAKING: Operation = {
    by: 'owner',
    call: 'machines.create',
    cancellable: true,
    id: '9a',
    label: 'Making web',
    started: 7,
    state: 'queued',
    steps: [],
    target: { kind: 'machine', name: 'web' },
};

describe('operations', () => {
    // invariant: a call that lasts is acked at its first operation line (LONG-ACTIONS section 5.1, 2): its caller is
    // invariant: told the operation at once and once, the call stays open for its outcome, and lines it does not know are
    // invariant: passed over.
    test('a call that lasts is acked at its first operation line, and answers its outcome when it ends', async () => {
        // Given - New machine asked of the engine
        const on = bench();
        const begun: Operation[] = [];
        const outcome = nextEngine(on.transport, on.timer, 'Spwn').act(
            {
                arguments: { image: 'ubuntu', name: 'web' },
                call: 'machines.create',
                confirmed: { kind: 'name', name: 'web' },
            },
            (operation) => {
                begun.push(operation);
            },
        );
        const make = on.asked.find((one) => one.call === 'machines.create');

        // When - the engine tells its operation queued, then running, a line of a kind unknown, then its answer
        make?.tell(line({ operation: MAKING }));
        const acked = [...begun];
        make?.tell(line({ operation: { ...MAKING, state: 'running' } }));
        make?.tell(line({ progress: 1 }));
        const settledEarly = make?.hung;
        make?.tell(line({ answer: { name: 'web' } }));

        // Then - acked at the first line alone, not hung up before its answer, and done at the end
        expect([acked.map((one) => one.state), begun.length, settledEarly]).toStrictEqual([
            ['queued'],
            1,
            false,
        ]);
        const ended = await outcome;
        expect(ended.state).toBe('done');
    });

    test('a call refused before any operation line is refused, and acks nothing', async () => {
        // Given - New machine asked of the engine
        const on = bench();
        const begun: Operation[] = [];
        const outcome = nextEngine(on.transport, on.timer, 'Spwn').act(
            { arguments: { name: 'web' }, call: 'machines.create', confirmed: { kind: 'none' } },
            (operation) => {
                begun.push(operation);
            },
        );

        // When - the engine refuses it at once
        on.asked[0]?.tell(
            line({ failure: { code: 'machine.taken', when: 'the name web is taken' } }),
        );

        // Then - refused in its words, nothing begun
        expect([await outcome, begun]).toStrictEqual([
            { state: 'refused', why: 'the name web is taken' },
            [],
        ]);
    });

    // invariant: the window holds one feed for its life: it lists first, then watches each change; a break opens it
    // invariant: again from the list after `FIRST_BREAK`, so a reload or a restarted engine is drawn from what it holds.
    test('the feed lists first, then watches each change, and starts again from the list after a break', () => {
        // Given - the feed of the operations followed
        const on = bench();
        const fed: Fed[] = [];
        const stop =
            nextEngine(on.transport, on.timer, 'Spwn').operations?.((one) => {
                fed.push(one);
            }) ?? (() => undefined);

        // When - the list answers one, the watch tells a change, then the engine goes, then the list answers again
        on.asked
            .find((one) => one.call === 'operations.list')
            ?.tell(line({ answer: { operations: [MAKING] } }));
        const watch = on.asked.find((one) => one.call === 'operations.watch');
        watch?.tell(line({ each: { ...MAKING, state: 'running' } }));
        watch?.tell({ kind: 'lost', said: 'the engine stopped' });
        const before = on.asked.length;
        on.move(1000);
        on.asked.at(-1)?.tell(line({ answer: { operations: [] } }));
        stop();

        // Then - listed, changed, then listed again from a new list, and everything hung up once stopped
        expect(fed.map((one) => one.kind)).toStrictEqual(['listed', 'changed', 'listed']);
        expect(on.asked.slice(before).map((one) => one.call)).toStrictEqual([
            'operations.list',
            'operations.watch',
        ]);
        expect(on.asked.at(-1)?.hung).toBe(true);
    });

    test('a line of the feed that is no operation is passed over, and a list it cannot read is a break', () => {
        // Given - the feed followed
        const on = bench();
        const fed: Fed[] = [];
        nextEngine(on.transport, on.timer, 'Spwn').operations?.((one) => {
            fed.push(one);
        });

        // When - the list answers something that is not a list, and after the break a list whose watch tells junk
        on.asked[0]?.tell(line({ answer: { operations: 'none' } }));
        on.move(1000);
        on.asked.at(-1)?.tell(line({ answer: { operations: [] } }));
        on.asked.at(-1)?.tell(line({ each: { id: 1 } }));

        // Then - one list drawn, and the junk passed over
        expect(fed).toStrictEqual([{ kind: 'listed', operations: [] }]);
    });
});
