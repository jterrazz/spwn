import {
    operation,
    readBack,
    stored,
    unmeasured,
} from '@spwn/core/engine/engine/contract/operations';
import { answered, stopped, unanswered } from '@spwn/core/engine/link/contract';
import { bind } from '@spwn/core/kernel/call/call';
import { progressOf } from '@spwn/core/kernel/call/progress';
import { unexpected } from '@spwn/core/kernel/failure/mode';
import { describe as described, wire } from '@spwn/core/kernel/schema/schema';
import { cancelledCopy } from '@spwn/core/machine/machine/contract/cancelled';
import { notEnded } from '@spwn/extensions/accounts/contract/signins';

import { Operations } from '../registry.ts';
import { runningIn } from '../running.ts';
import { endedAs } from '../stepped.ts';
import { store } from './support/kept.ts';
import { asker, engine, fieldOf, found, made, reading } from './support/lasting.ts';

const fetchOf = { call: 'images.update', target: { kind: 'image', name: 'macos' } } as const;

// value: the steps an operation line told, none when it told none.
function stepsOf(line: unknown): unknown {
    return typeof line === 'object' && line !== null && 'steps' in line ? line.steps : undefined;
}

// value: each operation told to a watcher of the registry, as its steps and their measures.
function watching(registry: Operations): unknown[] {
    const told: unknown[] = [];
    registry.watched((one) => {
        told.push(one.steps);
    });
    return told;
}

// invariant: no progress is made up: an operation's steps are begun by its work, each one running until the next begins
// and done or failed with the operation; a measure is the running step's alone, told to the watchers when it changes
// and never written to the store, which keeps the steps without it.
describe('stepped', () => {
    test('a step and its measure are told to the watchers, and the store keeps the step without its measure', async () => {
        // Given - a registry over a store that counts its writes, a fetch registered, and a watcher
        const kept = store();
        let writes = 0;
        const counted = {
            ...kept,
            put: async (one: Parameters<typeof kept.put>[0]) => {
                writes += 1;
                await kept.put(one);
            },
        };
        const registry = new Operations({ kept: counted, now: () => 1 });
        const { id } = registry.begun({ ...fetchOf, cancel: () => undefined });
        const told = watching(registry);
        await registry.written();
        const puts = kept.rows.get(id);

        // When - a step begins, is measured at 4 % of 3.1 GB twice, then at 11 %, and the fetch ends well
        registry.stepped(id, 'fetch macos');
        await registry.written();
        const stepped = kept.rows.get(id);
        const writtenOnceStepped = writes;
        registry.measured(id, { kind: 'percent', size: 3_100_000_000, value: 4 });
        registry.measured(id, { kind: 'percent', size: 3_100_000_000, value: 4 });
        registry.measured(id, { kind: 'percent', size: 3_100_000_000, value: 11 });
        await registry.written();
        const measuredRow = kept.rows.get(id);
        const writtenByMeasures = writes - writtenOnceStepped;
        registry.ended(id, { kind: 'returned' });
        await registry.written();

        // Then - each change was told once, the measures with their step; the store never held a measure
        expect(told).toStrictEqual([
            [{ name: 'fetch macos', state: 'running' }],
            [
                {
                    measure: { kind: 'percent', size: 3_100_000_000, value: 4 },
                    name: 'fetch macos',
                    state: 'running',
                },
            ],
            [
                {
                    measure: { kind: 'percent', size: 3_100_000_000, value: 11 },
                    name: 'fetch macos',
                    state: 'running',
                },
            ],
            [
                {
                    measure: { kind: 'percent', size: 3_100_000_000, value: 11 },
                    name: 'fetch macos',
                    state: 'done',
                },
            ],
        ]);
        expect([
            puts?.steps,
            stepped?.steps,
            measuredRow?.steps,
            writtenByMeasures,
            kept.rows.get(id)?.steps,
        ]).toStrictEqual([
            [],
            [{ name: 'fetch macos', state: 'running' }],
            [{ name: 'fetch macos', state: 'running' }],
            0,
            [{ name: 'fetch macos', state: 'done' }],
        ]);
    });

    test('what the memory keeps of an operation has neither a measure nor what a step shows', () => {
        // Given - an operation whose step holds both
        const shown = { address: 'https://example.com/device', code: '1A2B-3C4D' };
        const registry = new Operations({ now: () => 1 });
        const one = registry.begun({
            call: 'accounts.sign-in',
            cancel: () => undefined,
            target: { kind: 'machine', name: 'dev' },
        });
        const measure = { kind: 'percent', value: 40 } as const;

        // When - it is made ready for the memory
        const kept = unmeasured({
            ...one,
            steps: [{ measure, name: 'wait', shown, state: 'running' }],
        });

        // Then - the step is its name and its state alone
        expect(kept.steps).toStrictEqual([{ name: 'wait', state: 'running' }]);
    });

    // invariant: a code shown to a person is told to the watchers alone, and gone once its step or its operation ends.
    test('what a step shows is told while it runs, is never written, and is gone at its end and at a cancel', async () => {
        // Given - two sign-ins that show a code, on a registry that keeps what it writes
        const kept = store();
        const registry = new Operations({ kept, now: () => 1 });
        const signing = {
            call: 'accounts.sign-in',
            cancel: () => undefined,
            target: { kind: 'machine', name: 'dev' },
        } as const;
        const shown = { address: 'https://example.com/device', code: '1A2B-3C4D' };
        const [used, left] = [registry.begun(signing), registry.begun(signing)];
        const told = watching(registry);
        for (const { id } of [used, left]) {
            registry.stepped(id, 'wait');
            registry.shown(id, shown);
        }
        await registry.written();
        const rows = JSON.stringify([...kept.rows.values()]);

        // When - the first goes on to its next step, and the second is cancelled
        registry.stepped(used.id, 'read');
        registry.cancel(left.id);
        registry.shown(left.id, shown);
        await registry.written();

        // Then - the watchers saw each code once, and nothing holds it after
        expect(told.filter((steps) => JSON.stringify(steps).includes(shown.code))).toStrictEqual([
            [{ name: 'wait', shown, state: 'running' }],
            [{ name: 'wait', shown, state: 'running' }],
        ]);
        expect(rows).not.toContain(shown.code);
        expect(
            JSON.stringify([...kept.rows.values(), registry.find(used.id), registry.find(left.id)]),
        ).not.toContain(shown.code);
    });

    test('a step that begins ends the one before, and the step running when its operation fails reads failed', () => {
        // Given - a make registered, two steps begun in turn
        const registry = new Operations({ now: () => 1 });
        const { id } = registry.begun({
            call: 'machines.create',
            cancel: () => undefined,
            target: { kind: 'machine', name: 'dev' },
        });
        registry.stepped(id, 'fetch macos');
        registry.stepped(id, 'make dev');

        // When - the make throws
        const ended = registry.ended(id, { by: 'work', error: new Error('no'), kind: 'threw' });

        // Then - the first step is done, the second failed
        expect(ended?.steps).toStrictEqual([
            { name: 'fetch macos', state: 'done' },
            { name: 'make dev', state: 'failed' },
        ]);
    });

    test('a measure with no step running, a measure or a step of an operation that ended, change nothing and are told to nobody', () => {
        // Given - a fetch registered with no step, and one that ended after its step
        const registry = new Operations({ now: () => 1 });
        const bare = registry.begun({ ...fetchOf, cancel: () => undefined });
        const done = registry.begun({ ...fetchOf, cancel: () => undefined });
        registry.stepped(done.id, 'fetch macos');
        registry.ended(done.id, { kind: 'returned' });
        const told = watching(registry);

        // When - each is measured, and the one that ended is given a step
        registry.measured(bare.id, { kind: 'percent', value: 50 });
        registry.measured(done.id, { kind: 'percent', value: 50 });
        registry.stepped(done.id, 'fetch base');

        // Then - nothing was told, neither holds a measure, and the one that ended keeps its one step
        expect([told, registry.find(bare.id).steps, registry.find(done.id).steps]).toStrictEqual([
            [],
            [],
            [{ name: 'fetch macos', state: 'done' }],
        ]);
    });

    test('the wire describes a step’s measure: a closed kind, percent, its value, and a size it may leave out', () => {
        // Given - the document an operation line carries, as the wire describes it to every reader
        const shape = described(operation);
        const step = shape.fields.find((one) => one.key === 'steps')?.shape.of;
        const measure = step?.fields.find((one) => one.key === 'measure');

        // Then - a step may carry a measure, of these fields
        expect([
            measure?.presence,
            measure?.shape.fields.map((one) => [one.key, one.shape.form, one.presence]),
        ]).toStrictEqual([
            'optional',
            [
                ['kind', 'word', 'required'],
                ['size', 'number', 'optional'],
                ['value', 'number', 'required'],
            ],
        ]);
    });

    test('the work of an operation is handed its progress: what it steps and measures is told on its lines', async () => {
        // Given - a fetch whose work begins a step and measures it, through the engine
        const registry = new Operations({ now: () => 1 });
        const fetch = bind(
            {
                answers: wire.any(),
                errors: [],
                example: 'images update',
                inputs: { image: { help: 'image', how: 'flag' } },
                lasts: 'operation',
                mark: 'acts',
                name: 'images.update',
                summary: 'Fetch.',
            },
            async (context) => {
                progressOf(context).step('fetch macos');
                progressOf(context).measure({ kind: 'percent', value: 52 });
                return await Promise.resolve(made);
            },
        );
        const calls = engine([fetch], registry, {});
        const lines: unknown[] = [];

        // When - it is asked
        await found(calls, 'images.update').invoke(asker(lines, reading), '{"image":"macos"}');

        // Then - its lines told the step, then its measure, then its end, the step done
        expect(lines.map((line) => [fieldOf(line, 'state'), stepsOf(line)])).toStrictEqual([
            ['queued', []],
            ['running', []],
            ['running', [{ name: 'fetch macos', state: 'running' }]],
            [
                'running',
                [
                    {
                        measure: { kind: 'percent', value: 52 },
                        name: 'fetch macos',
                        state: 'running',
                    },
                ],
            ],
            [
                'done',
                [{ measure: { kind: 'percent', value: 52 }, name: 'fetch macos', state: 'done' }],
            ],
        ]);
    });

    test('an operation says how much of its call it does while it runs, and its store keeps it', async () => {
        // Given - an operation whose work says its part, and one that ended before it did
        const kept = store();
        const registry = new Operations({ kept, now: () => 1 });
        const { id } = registry.begun({ ...fetchOf, cancel: () => undefined });
        const over = registry.begun({ ...fetchOf, cancel: () => undefined });
        registry.ended(over.id, { kind: 'returned' });
        const context = runningIn(asker([], reading), registry, {
            claimed: () => undefined,
            id,
            marks: () => true,
        });

        // When - they say it
        progressOf(context).part?.('@spwn/jq');
        registry.parted(over.id, '@spwn/jq');
        await registry.written();

        // Then - the one that runs alone holds it, in the answer and in the store, which reads it back
        const held = registry.find(id);
        expect([held.part, kept.rows.get(id)?.part, readBack(stored(held)).part]).toStrictEqual([
            '@spwn/jq',
            '@spwn/jq',
            '@spwn/jq',
        ]);
        expect(registry.find(over.id).part).toBeUndefined();
    });

    test('the parent of a running context cannot report progress for its child', () => {
        // Given - an operation already reporting a step to its watcher
        const registry = new Operations({ now: () => 1 });
        const { id } = registry.begun({ ...fetchOf, cancel: () => undefined });
        const parent = asker([], reading);
        const child = runningIn(parent, registry, {
            claimed: () => undefined,
            id,
            marks: () => true,
        });
        const told = watching(registry);
        progressOf(child).step('fetch macos');

        // When - unrelated work reports its progress on the parent context
        progressOf(parent).step('check disk');
        progressOf(parent).measure({ kind: 'percent', value: 1 });

        // Then - the watcher and the registry still have exactly the child's unmeasured step
        expect(told).toStrictEqual([[{ name: 'fetch macos', state: 'running' }]]);
        expect(registry.find(id).steps).toStrictEqual([{ name: 'fetch macos', state: 'running' }]);
    });

    // invariant: an operation is never said cancelled on the word of a far Mac that may have gone on, or that failed by
    // itself, nor of a machine that did not confirm the end, however deep its handler holds that word.
    test.each([
        [unanswered.of('mini'), 'failed'],
        [unexpected.because('making', unanswered.of('mini')), 'failed'],
        [new Error('making', { cause: unanswered.of('mini') }), 'failed'],
        [unexpected.because('making', answered.of('mini')), 'failed'],
        [unexpected.because('making', stopped.of('mini')), 'cancelled'],
        [notEnded.because('gh on dev', stopped.of('mini')), 'failed'],
        [new Error('cancelled'), 'cancelled'],
    ])('a cancelled operation that ended with %s is %s', (error, state) => {
        // Given - an operation whose cancel was asked
        const registry = new Operations({ now: () => 1 });
        const { id } = registry.begun({ ...fetchOf, cancel: () => undefined });
        registry.cancel(id);
        const one = registry.find(id);

        // When - its work ends with that error
        const ended = endedAs(one, { by: 'work', error, kind: 'threw' }, 2);

        // Then - it is cancelled only when nothing of it may go on
        expect(ended.state).toBe(state);
    });

    // invariant: an act that `halts` says itself that it was cancelled: any other error of its undo is its failure.
    test.each([
        [cancelledCopy.of('dev'), 'cancelled'],
        [stopped.of('mini'), 'cancelled'],
        [new Error('the disk is full'), 'failed'],
        [unanswered.of('mini'), 'failed'],
    ])('a cancelled act that halts and ended with %s is %s', (error, state) => {
        // Given - an operation whose cancel was asked
        const registry = new Operations({ now: () => 1 });
        const { id } = registry.begun({ ...fetchOf, cancel: () => undefined });
        registry.cancel(id);

        // When - its work ends with that error
        const end = { by: 'work', error, halts: true, kind: 'threw' } as const;

        // Then - it is cancelled only when it says so
        expect(endedAs(registry.find(id), end, 2).state).toBe(state);
    });

    test.each([
        ['/opt/tools/tart', 'SIGTERM', 'SIGTERM'],
        ['/Applications/Spwn Next.app/tart', 'SIGTERM', 'SIGTERM'],
        ['', '/opt/x is held by another program', '/opt/x is held by another program'],
    ])('a failed operation on %s: %s says a sentence that ends on %s', (place, why, kept) => {
        // Given - a fetch, and a failure whose cause is at a place, or says why after one
        const registry = new Operations({ now: () => 1 });
        const { id } = registry.begun({ ...fetchOf, cancel: () => undefined });
        const cause = unexpected.because(place, new Error(why));
        const error = unanswered.because('mini', cause);

        // When - its work ends with that failure
        const { said } = endedAs(registry.find(id), { by: 'work', error, kind: 'threw' }, 2);

        // Then - what failed, about what and how, from a capital to a full stop
        const { when } = unanswered;
        expect(said).toBe(`${when.charAt(0).toUpperCase()}${when.slice(1)}: mini: ${kept}.`);
    });
});
