import { bind } from '@spwn/core/kernel/call/call';
import { progressOf } from '@spwn/core/kernel/call/progress';
import { wire } from '@spwn/core/kernel/schema/schema';

import { Operations } from '../registry.ts';
import { store } from './__setup__/kept.ts';
import { asker, engine, fieldOf, found, made, reading } from './__setup__/lasting.ts';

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

// invariant: LONG-ACTIONS section 3.3 ("No fake progress", "Progress port") as JUDGEMENT-2026-12-05 section 1.4 keeps
// it: an operation's steps are begun by its work, each one running until the next begins and done or failed with the
// operation; a measure is the running step's alone, told to the watchers when it changes and never written to the
// store, which keeps the steps without it.
describe('stepped', () => {
    test('a step and its measure are told to the watchers, and the store keeps the step without its measure', async () => {
        // Given - a registry over a store, a fetch registered, and a watcher
        const kept = store();
        const registry = new Operations({ kept, now: () => 1 });
        const { id } = registry.begun({ ...fetchOf, cancel: () => undefined });
        const told = watching(registry);
        await registry.written();
        const puts = kept.rows.get(id);

        // When - a step begins, is measured at 4 % of 3.1 GB twice, then at 11 %, and the fetch ends well
        registry.stepped(id, 'fetch macos');
        await registry.written();
        const stepped = kept.rows.get(id);
        registry.measured(id, { kind: 'percent', size: 3_100_000_000, value: 4 });
        registry.measured(id, { kind: 'percent', size: 3_100_000_000, value: 4 });
        registry.measured(id, { kind: 'percent', size: 3_100_000_000, value: 11 });
        await registry.written();
        const measuredRow = kept.rows.get(id);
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
            kept.rows.get(id)?.steps,
        ]).toStrictEqual([
            [],
            [{ name: 'fetch macos', state: 'running' }],
            [{ name: 'fetch macos', state: 'running' }],
            [{ name: 'fetch macos', state: 'done' }],
        ]);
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

    test('a measure with no step running, or of an operation that ended, changes nothing and is told to nobody', () => {
        // Given - a fetch registered with no step, and one that ended after its step
        const registry = new Operations({ now: () => 1 });
        const bare = registry.begun({ ...fetchOf, cancel: () => undefined });
        const done = registry.begun({ ...fetchOf, cancel: () => undefined });
        registry.stepped(done.id, 'fetch macos');
        registry.ended(done.id, { kind: 'returned' });
        const told = watching(registry);

        // When - each is measured
        registry.measured(bare.id, { kind: 'percent', value: 50 });
        registry.measured(done.id, { kind: 'percent', value: 50 });

        // Then - nothing was told, and neither holds a measure
        expect([told, registry.find(bare.id).steps, registry.find(done.id).steps]).toStrictEqual([
            [],
            [],
            [{ name: 'fetch macos', state: 'done' }],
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

    test('a context no operation runs is handed a progress that tells nothing', () => {
        // Given - a context of no operation
        // When - its progress steps and measures
        // Then - nothing throws
        expect(() => {
            progressOf(asker([], reading)).step('fetch macos');
            progressOf(asker([], reading)).measure({ kind: 'percent', value: 1 });
        }).not.toThrow();
    });
});
