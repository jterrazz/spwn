import { bind } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { operatingOn } from '@spwn/core/kernel/command/wire';
import { given } from '@spwn/core/kernel/confirmation/confirmation';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { wire } from '@spwn/core/kernel/schema/schema';

import { guarded, One } from '../guarded.ts';
import { holds } from '../held.ts';
import { Operations, operationsCalls } from '../operations.ts';
import type { Kept, Operation } from '../operations.ts';
import { change, settled } from './__setup__/specimens.ts';

// value: a store of operations held in memory, as the memory's store `operations` holds them, by id.
function store(): Kept & { readonly rows: Map<string, Operation> } {
    const rows = new Map<string, Operation>();
    return {
        all: async () => await Promise.resolve([...rows.values()]),
        put: async (operation) => {
            rows.set(operation.id, operation);
            await Promise.resolve();
        },
        rows,
    };
}

// value: a call that lasts as an operation, under the name given, which runs until `release` is called, then answers
// `answer`; it ends refused when its context ends first.
function lasting(
    name: string,
    confirms: boolean,
    answer: unknown = { made: true },
): { readonly handler: Handler; readonly release: () => void; readonly ran: () => boolean } {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    let ran = false;
    const run = async (context: Context): Promise<unknown> => {
        ran = true;
        const ended = Promise.withResolvers<undefined>();
        context.signal.addEventListener('abort', () => {
            ended.reject(new Error('cancelled'));
        });
        await Promise.race([promise, ended.promise]);
        return answer;
    };
    const declared = {
        answers: wire.any(),
        errors: [],
        example: name.replace('.', ' '),
        inputs: { image: { help: 'image', how: 'flag' }, name: { help: 'name', how: 'flag' } },
        lasts: 'operation',
        name,
        summary: `Change ${name}.`,
    } as const;
    const handler = confirms
        ? bind({ ...declared, confirm: () => ({ consequence: 'it runs' }), mark: 'confirm' }, run)
        : bind({ ...declared, mark: 'acts' }, run);
    return {
        handler,
        ran: () => ran,
        release: () => {
            resolve(undefined);
        },
    };
}

// value: the engine's calls over one turn, its lock table keyed by the core's names, the registry and the journal's
// lines kept, with the calls of `operations.*` beside.
function engine(
    calls: readonly Handler[],
    registry: Operations,
    journal: string[] = [],
): readonly Handler[] {
    return guarded(new One(), background(), {
        calls: [...calls, ...operationsCalls(registry)],
        keep: async (_context, name) => {
            journal.push(name);
            await Promise.resolve();
        },
        keyed: holds({ idOf: (name) => name.toLowerCase(), pinned: ['macos'] }),
        log: { write: () => undefined },
        now: () => 0,
        operations: registry,
    });
}

function found(handlers: readonly Handler[], name: string): Handler {
    const handler = handlers.find((one) => one.meta().name === name);
    if (handler === undefined) {
        throw new Error(`no call ${name}`);
    }
    return handler;
}

// value: a context that writes each operation line it is told into `lines`, then throws once `gone` is true, as a
// connection whose asker hung up.
function asker(lines: unknown[], gone: { hung: boolean } = { hung: false }): Context {
    return operatingOn(given(background()), (document) => {
        if (gone.hung) {
            throw new Error('EPIPE');
        }
        lines.push(document);
    });
}

async function tick(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 5));
}

describe('operations', () => {
    test('the first operation line is written before the act waits for its keys, queued, and holds a random id', async () => {
        // Given - an act that holds the turn, and a fetch of an image built here, which keeps the turn
        const registry = new Operations({ now: () => 7 });
        const holder = lasting('machines.stop', false);
        const fetch = lasting('images.update', false);
        const calls = engine([holder.handler, fetch.handler], registry);
        const holding = found(calls, 'machines.stop').invoke(background(), '{"name":"a"}');
        await tick();
        const lines: unknown[] = [];

        // When - the fetch is asked while the turn is held
        const fetching = found(calls, 'images.update').invoke(asker(lines), '{"image":"ubuntu"}');
        await tick();
        const first = [...lines];
        holder.release();
        await holding;
        await tick();
        fetch.release();
        await fetching;

        // Then - one line came before the turn was free, queued, with the image as its target, then running, then done
        expect(first).toHaveLength(1);
        expect(first[0]).toMatchObject({
            call: 'images.update',
            state: 'queued',
            target: { kind: 'image', name: 'ubuntu' },
        });
        expect((first[0] as Operation).id).toMatch(/^[0-9a-f]{32}$/u);
        expect(lines.map((line) => (line as Operation).state)).toStrictEqual([
            'queued',
            'running',
            'done',
        ]);
        expect(fetch.ran()).toBe(true);
    });

    test('an operation survives the hang-up of its asker, and operations.list lists it once it ended', async () => {
        // Given - a make whose asker hangs up once the first line was written
        const kept = store();
        const registry = new Operations({ kept, now: () => 1 });
        const make = lasting('machines.create', false);
        const calls = engine([make.handler], registry);
        const gone = { hung: false };
        const lines: unknown[] = [];

        // When - the asker goes, then the make ends, then a new connection lists the operations
        const making = settled(
            found(calls, 'machines.create').invoke(asker(lines, gone), '{"name":"Dev","image":"ubuntu"}'),
        );
        await tick();
        gone.hung = true;
        make.release();
        await making;
        const listed = await found(calls, 'operations.list').invoke(background(), '{}');

        // Then - it ran to its end, and the list says it done, its target the id the name derives
        expect(listed).toMatchObject({
            operations: [{ call: 'machines.create', state: 'done', target: { kind: 'machine', name: 'dev' } }],
        });
        expect([...kept.rows.values()].map((one) => one.state)).toStrictEqual(['done']);
    });

    test('a call that waits for its word registers no operation', async () => {
        // Given - a fetch that asks its word
        const registry = new Operations({ now: () => 1 });
        const fetch = lasting('images.update', true);
        const calls = engine([fetch.handler], registry);

        // When - it is asked with no word
        const refused = await settled(found(calls, 'images.update').invoke(background(), '{"image":"macos"}'));

        // Then - it is refused for its word, and nothing is registered
        expect(refused).toBeInstanceOf(Error);
        expect(registry.list()).toStrictEqual([]);
    });

    test('the store keeps the state, the steps and the failure of an operation, never its answer', async () => {
        // Given - a make that answers a document
        const kept = store();
        const registry = new Operations({ kept, now: () => 1 });
        const make = lasting('machines.create', false, { secret: 'the-answer' });
        const calls = engine([make.handler], registry);

        // When - it ends
        const making = found(calls, 'machines.create').invoke(asker([]), '{"name":"web","image":"ubuntu"}');
        make.release();
        const answered = await making;

        // Then - the asker has the answer, the store holds no byte of it
        expect(answered).toStrictEqual({ secret: 'the-answer' });
        expect(JSON.stringify([...kept.rows.values()])).not.toContain('the-answer');
    });

    test('an operation still running when the engine stopped reads interrupted once it opens again', async () => {
        // Given - a store that holds an operation left running and one done
        const kept = store();
        const left: Operation = {
            by: 'owner',
            call: 'images.update',
            cancellable: true,
            id: 'a'.repeat(32),
            label: 'Fetching ubuntu',
            started: 1,
            state: 'running',
            steps: [],
            target: { kind: 'image', name: 'ubuntu' },
        };
        await kept.put(left);
        await kept.put({ ...left, ended: 2, id: 'b'.repeat(32), state: 'done' });
        const journal: string[] = [];

        // When - the engine opens over that store
        const registry = new Operations({ kept, now: () => 9 });
        const interrupted = await registry.opened((name) => {
            journal.push(name);
        });

        // Then - the one left running reads interrupted, ended when the engine opened, and is told once
        expect(registry.list().map((one) => [one.id[0], one.state, one.ended])).toStrictEqual([
            ['a', 'interrupted', 9],
            ['b', 'done', 2],
        ]);
        expect([interrupted, journal]).toStrictEqual([1, ['images.update']]);
    });

    test('the journal keeps one line of an operation, once it ended, never at its start', async () => {
        // Given - a make
        const journal: string[] = [];
        const registry = new Operations({ now: () => 1 });
        const make = lasting('machines.create', false);
        const calls = engine([make.handler], registry, journal);

        // When - it runs, then ends
        const making = found(calls, 'machines.create').invoke(asker([]), '{"name":"web","image":"ubuntu"}');
        await tick();
        const during = [...journal];
        make.release();
        await making;

        // Then - no line while it ran, one once it ended
        expect([during, journal]).toStrictEqual([[], ['machines.create']]);
    });

    test('operations.cancel ends an operation that can be cancelled, which reads cancelled', async () => {
        // Given - a fetch running
        const registry = new Operations({ now: () => 1 });
        const fetch = lasting('images.update', false);
        const calls = engine([fetch.handler], registry);
        const lines: unknown[] = [];
        const fetching = settled(found(calls, 'images.update').invoke(asker(lines), '{"image":"macos"}'));
        await tick();
        const { id } = lines[0] as Operation;

        // When - it is cancelled, with a plain yes
        const said = await found(calls, 'operations.cancel').invoke(given(background()), JSON.stringify({ id }));
        await fetching;

        // Then - the cancel answers the operation cancelling, and it ends cancelled
        expect(said).toMatchObject({ id, state: 'cancelling' });
        expect(registry.list().map((one) => one.state)).toStrictEqual(['cancelled']);
    });

    test('operations.cancel of an id no operation holds is refused, and asks its word', async () => {
        // Given - no operation
        const calls = engine([], new Operations({ now: () => 1 }));

        // When - a cancel is asked with no word, then of an unknown id
        const unasked = await settled(found(calls, 'operations.cancel').invoke(background(), '{"id":"x"}'));
        const unknown = await settled(found(calls, 'operations.cancel').invoke(given(background()), '{"id":"x"}'));

        // Then - each is refused, by its code
        expect([unasked, unknown].map((one) => (one as { mode?: { code: string } }).mode?.code)).toStrictEqual([
            'confirmation.needed',
            'operations.unknown',
        ]);
    });

    test('operations.watch tells each operation held, then each change', async () => {
        // Given - a fetch running, and a watch asked in a context that ends once the fetch ended
        const registry = new Operations({ now: () => 1 });
        const fetch = lasting('images.update', false);
        const calls = engine([fetch.handler], registry);
        const fetching = found(calls, 'images.update').invoke(asker([]), '{"image":"macos"}');
        await tick();
        const [watching, stop] = withCancel(background());
        const seen: unknown[] = [];

        // When - the watch runs while the fetch ends
        const watch = found(calls, 'operations.watch').invoke(watching, '{}', (one) => {
            seen.push(one);
        });
        await tick();
        fetch.release();
        await fetching;
        stop();
        await watch;

        // Then - the fetch held, running, then its end
        expect(seen.map((one) => (one as Operation).state)).toStrictEqual(['running', 'done']);
    });

    test('operations.follow hands each change of one operation, and ends once it ended', async () => {
        // Given - a fetch running
        const registry = new Operations({ now: () => 1 });
        const fetch = lasting('images.update', false);
        const calls = engine([fetch.handler, change('images.list', async () => await Promise.resolve([]))], registry);
        const lines: unknown[] = [];
        const fetching = found(calls, 'images.update').invoke(asker(lines), '{"image":"macos"}');
        await tick();
        const { id } = lines[0] as Operation;
        const followed: unknown[] = [];

        // When - it is followed, then ends
        const following = found(calls, 'operations.follow').invoke(background(), JSON.stringify({ id }), (one) => {
            followed.push(one);
        });
        await tick();
        fetch.release();
        await fetching;
        await following;

        // Then - the follow saw it running, then done
        expect(followed.map((one) => (one as Operation).state)).toStrictEqual(['running', 'done']);
    });
});
