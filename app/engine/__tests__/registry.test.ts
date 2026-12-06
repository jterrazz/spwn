import { readBack, stored } from '@spwn/core/engine/engine/contract/operations';
import { given } from '@spwn/core/kernel/confirmation/confirmation';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';
import { FailureError, refused } from '@spwn/core/kernel/failure/failure';
import { from, Mode } from '@spwn/core/kernel/failure/mode';

import { Operations, week } from '../registry.ts';
import type { Operation } from '../registry.ts';
import { store } from './__setup__/kept.ts';
import {
    asker,
    engine,
    fieldOf,
    found,
    lasting,
    made,
    reached,
    reading,
    states,
} from './__setup__/lasting.ts';
import { settled } from './__setup__/specimens.ts';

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

describe('registry', () => {
    test('an operation still running when the engine stopped reads interrupted once it opens again', async () => {
        // Given - a store that holds an operation left running and one done
        const kept = store();
        await kept.put(left);
        await kept.put({ ...left, ended: 2, id: 'b'.repeat(32), state: 'done' });
        const said: string[] = [];

        // When - the engine opens over that store
        const registry = new Operations({ kept, now: () => 9 });
        await registry.opened((one) => {
            said.push(one.call);
        });

        // Then - the one left running reads interrupted, ended when the engine opened, in the store too, and is told once
        expect(registry.list().map((one) => [one.id[0], one.state, one.ended])).toStrictEqual([
            ['a', 'interrupted', 9],
            ['b', 'done', 2],
        ]);
        expect([kept.rows.get(left.id)?.state, said]).toStrictEqual([
            'interrupted',
            ['images.update'],
        ]);
    });

    test('an operation whose cancel was asked reads interrupted when the engine ended under it', () => {
        // Given - a fetch registered, and its cancel asked
        const registry = new Operations({ now: () => 4 });
        const { id } = registry.begun({
            call: 'images.update',
            cancel: () => undefined,
            target: { kind: 'image', name: 'macos' },
        });
        registry.cancel(id);

        // When - its work throws because the engine ended
        const ended = registry.ended(id, {
            by: 'engine',
            error: new Error('ended'),
            kind: 'threw',
        });

        // Then - it reads interrupted, never cancelled
        expect([ended?.state, ended?.ended]).toStrictEqual(['interrupted', 4]);
    });

    // invariant: LA-L4B read finding 3: a claim that comes after its make ended retargets nothing: the make keeps the
    // invariant: target and label it ended with, and no watcher is told it again.
    test('a claim heard after its make ended changes nothing of it', () => {
        // Given - a make registered before its claim, then ended by the engine
        const registry = new Operations({ now: () => 4 });
        const { id } = registry.begun({
            call: 'machines.create',
            cancel: () => undefined,
            target: { kind: 'machine', name: '' },
        });
        registry.ended(id, { by: 'engine', error: new Error('ended'), kind: 'threw' });
        const told: string[] = [];
        registry.watched((one) => {
            told.push(one.state);
        });

        // When - its claim takes dev
        const claimed = registry.claimed(id, { kind: 'machine', name: 'dev' });

        // Then - nothing was retargeted or told
        const { label, state, target } = registry.find(id);
        expect([claimed, label, state, target.name, told]).toStrictEqual([
            undefined,
            'Making a new machine',
            'interrupted',
            '',
            [],
        ]);
    });

    test('a failed operation keeps the words of its failure beside its code, in the memory and read back by the next engine', async () => {
        // Given - a make registered over a store
        const kept = store();
        const registry = new Operations({ kept, now: () => 1 });
        const { id } = registry.begun({
            call: 'machines.create',
            cancel: () => undefined,
            target: { kind: 'machine', name: 'dev' },
        });

        // When - it fails on a refusal of the engine, and a new registry opens over the same store
        registry.ended(id, {
            by: 'work',
            error: new FailureError(
                new Mode({
                    code: 'machine.no-image',
                    repair: 'fetch it',
                    type: refused,
                    when: 'no image of that name is on this Mac',
                }),
                'ubuntu-24.04',
            ),
            kind: 'threw',
        });
        await Bun.sleep(20);
        const next = new Operations({ kept, now: () => 2 });
        await next.opened(() => undefined);

        // Then - both say its code and its words, never its code alone
        const words = 'no image of that name is on this Mac: ubuntu-24.04';
        expect([
            registry.find(id).failure,
            registry.find(id).said,
            next.find(id).failure,
            next.find(id).said,
        ]).toStrictEqual(['machine.no-image', words, 'machine.no-image', words]);
    });

    test('an operation the memory kept is read back as it was registered, with nothing kept beside it', () => {
        // Given - an operation that ended, as the memory keeps it, its kind written first
        const kept = {
            ...left,
            ended: 2,
            failure: 'images.unpulled',
            said: 'the image could not be fetched',
            state: 'failed',
        };
        const row = { kind: 'operation', ...stored(kept) };

        // When - it is read back
        const back = readBack(row);

        // Then - it is the operation, its moments numbers again, and no kind
        expect(back).toStrictEqual(kept);
    });

    test('a registry handed no randomness never gives an operation the id of one the store holds', async () => {
        // Given - a store that holds a fetch that ended under the first id a registry numbers
        const kept = store();
        const first = '1'.padStart(32, '0');
        await kept.put({ ...left, ended: 2, id: first, state: 'done' });
        const registry = new Operations({ kept, now: () => 3 });
        await registry.opened(() => undefined);

        // When - a fetch is registered
        const begun = registry.begun({
            call: 'images.update',
            cancel: () => undefined,
            target: { kind: 'image', name: 'macos' },
        });

        // Then - it takes the next id, and the one that ended still reads done
        expect([begun.id, registry.find(first).state]).toStrictEqual([
            '2'.padStart(32, '0'),
            'done',
        ]);
    });

    test('an operation that ended more than 7 days ago is let go, in the store too', async () => {
        // Given - a store that holds one operation ended 8 days ago, and one ended yesterday
        const kept = store();
        const now = 10 * week;
        await kept.put({ ...left, ended: now - week - 1, id: 'old', state: 'done' });
        await kept.put({ ...left, ended: now - week + 1, id: 'recent', started: 2, state: 'done' });

        // When - the engine opens over that store
        const registry = new Operations({ kept, now: () => now });
        await registry.opened(() => undefined);

        // Then - the old one is gone from both
        expect([registry.list().map((one) => one.id), [...kept.rows.keys()]]).toStrictEqual([
            ['recent'],
            ['recent'],
        ]);
    });

    test('the registry keeps the last 100 operations that ended, in the store too', async () => {
        // Given - a store that holds 110 operations ended today
        const kept = store();
        for (let at = 0; at < 110; at += 1) {
            await kept.put({
                ...left,
                ended: 5,
                id: `today-${String(at)}`,
                started: at,
                state: 'done',
            });
        }

        // When - the engine opens over that store
        const registry = new Operations({ kept, now: () => 5 });
        await registry.opened(() => undefined);

        // Then - the last 100 are kept, in the store too
        const ids = registry.list().map((one) => one.id);
        expect([ids.length, ids[0], ids.at(-1), kept.rows.size]).toStrictEqual([
            100,
            'today-10',
            'today-109',
            100,
        ]);
    });

    test('operations.cancel ends an operation that can be cancelled, which reads cancelled', async () => {
        // Given - a fetch running
        const registry = new Operations({ now: () => 1 });
        const fetch = lasting('images.update', false, made);
        const calls = engine([fetch.handler], registry, {});
        const fetching = settled(
            found(calls, 'images.update').invoke(asker([], reading), '{"image":"macos"}'),
        );
        await fetch.started;
        const { id } = await reached(registry, 'running');

        // When - it is cancelled, with a plain yes
        const said = await found(calls, 'operations.cancel').invoke(
            given(background()),
            JSON.stringify({ id }),
        );
        await fetching;

        // Then - the cancel answers the operation cancelling, and it ends cancelled
        expect(said).toMatchObject({ id, state: 'cancelling' });
        expect(states(registry)).toStrictEqual(['images.update cancelled']);
    });

    test('operations.cancel asks its word, and refuses an id no operation holds and an operation that ended', async () => {
        // Given - a registry that holds one fetch that ended
        const kept = store();
        await kept.put({ ...left, ended: 2, state: 'done' });
        const registry = new Operations({ kept, now: () => 3 });
        await registry.opened(() => undefined);
        const calls = engine([], registry, {});
        const worded = given(background());

        // When - a cancel is asked with no word, then of an unknown id, then of the fetch that ended
        const unasked = await settled(
            found(calls, 'operations.cancel').invoke(background(), '{"id":"x"}'),
        );
        const unknown = await settled(
            found(calls, 'operations.cancel').invoke(worded, '{"id":"x"}'),
        );
        const ended = await settled(
            found(calls, 'operations.cancel').invoke(worded, JSON.stringify({ id: left.id })),
        );

        // Then - each is refused, by its code, and the fetch still reads done
        expect([
            from(unasked).mode.code,
            from(unknown).mode.code,
            from(ended).mode.code,
            registry.find(left.id).state,
        ]).toStrictEqual([
            'confirmation.needed',
            'engine.no-operation',
            'engine.uncancellable',
            'done',
        ]);
    });

    test('operations.watch tells each operation held, then each change', async () => {
        // Given - a fetch running, and a watch asked in a context that ends once the fetch ended
        const registry = new Operations({ now: () => 1 });
        const fetch = lasting('images.update', false, made);
        const calls = engine([fetch.handler], registry, {});
        const fetching = found(calls, 'images.update').invoke(
            asker([], reading),
            '{"image":"macos"}',
        );
        await fetch.started;
        const [watching, stop] = withCancel(background());
        const seen: unknown[] = [];

        // When - the watch runs while the fetch ends
        const watch = found(calls, 'operations.watch').invoke(watching, '{}', (one) => {
            seen.push(one);
        });
        fetch.release();
        await fetching;
        stop();
        await watch;

        // Then - the fetch held, running, then its end
        expect(seen.map((one) => fieldOf(one, 'state'))).toStrictEqual(['running', 'done']);
    });

    test('operations.follow hands each change of one operation, and ends once it ended', async () => {
        // Given - a fetch running
        const registry = new Operations({ now: () => 1 });
        const fetch = lasting('images.update', false, made);
        const calls = engine([fetch.handler], registry, {});
        const fetching = found(calls, 'images.update').invoke(
            asker([], reading),
            '{"image":"macos"}',
        );
        await fetch.started;
        const { id } = await reached(registry, 'running');
        const followed: unknown[] = [];

        // When - it is followed, then ends
        const following = found(calls, 'operations.follow').invoke(
            background(),
            JSON.stringify({ id }),
            (one) => {
                followed.push(one);
            },
        );
        fetch.release();
        await fetching;
        await following;

        // Then - the follow saw it running, then done
        expect(followed.map((one) => fieldOf(one, 'state'))).toStrictEqual(['running', 'done']);
    });
});
