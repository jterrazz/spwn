import { planning } from '@spwn/core/kernel/call/call';
import { given } from '@spwn/core/kernel/confirmation/confirmation';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';
import { from } from '@spwn/core/kernel/failure/mode';
import { build } from '@spwn/core/machine/image/contract/images';

import { holds } from '../held.ts';
import { Operations, targetOf } from '../operations.ts';
import { labelOf } from '../stepped.ts';
import { conditional } from './__setup__/conditional.ts';
import { store } from './__setup__/kept.ts';
import {
    asker,
    engine,
    fieldOf,
    found,
    lasting,
    made,
    quick,
    reached,
    reading,
    states,
    stubborn,
} from './__setup__/lasting.ts';
import { names, settled } from './__setup__/specimens.ts';

describe('operations', () => {
    test('the first operation line is written before the act waits for its keys, queued, and holds a random id', async () => {
        // Given - an act that holds the turn, and a fetch of an image built here, which keeps the turn
        const registry = new Operations({ now: () => 7 });
        const holder = lasting('machines.stop', false, made);
        const fetch = lasting('images.update', false, made);
        const calls = engine([holder.handler, fetch.handler], registry, {});
        const holding = found(calls, 'machines.stop').invoke(background(), '{"name":"a"}');
        await holder.started;
        const lines: unknown[] = [];

        // When - the fetch is asked while the turn is held
        const fetching = found(calls, 'images.update').invoke(
            asker(lines, reading),
            '{"image":"ubuntu"}',
        );
        const first = lines.map((line) => [
            fieldOf(line, 'state'),
            /^[0-9a-f]{32}$/u.test(fieldOf(line, 'id')),
        ]);
        holder.release();
        await holding;
        await fetch.started;
        fetch.release();
        await fetching;

        // Then - one line came before the turn was free, queued, with a random id and the image as its target
        expect(first).toStrictEqual([['queued', true]]);
        expect(lines[0]).toMatchObject({
            call: 'images.update',
            target: { kind: 'image', name: 'ubuntu' },
        });
        expect(lines.map((line) => fieldOf(line, 'state'))).toStrictEqual([
            'queued',
            'running',
            'done',
        ]);
    });

    test('an operation stays queued behind a long holder, where a quick act is refused at the bound', async () => {
        // Given - an act that holds the turn, a fetch and a quick act, on a turn bound to 1 ms
        const registry = new Operations({ now: () => 7 });
        const holder = lasting('machines.stop', false, made);
        const fetch = lasting('images.update', false, made);
        const calls = engine([holder.handler, fetch.handler, quick], registry, {});
        const holding = found(calls, 'machines.stop').invoke(background(), '{"name":"a"}');
        await holder.started;

        // When - the fetch and the quick act are asked while the turn is held, then the holder ends
        const fetching = found(calls, 'images.update').invoke(
            asker([], reading),
            '{"image":"ubuntu"}',
        );
        const refused = await settled(found(calls, 'machines.start').invoke(background(), '{}'));
        holder.release();
        await holding;
        await fetch.started;
        fetch.release();

        // Then - the quick act is refused busy, the fetch waited and ran to its end
        expect([from(refused).mode.code, await fetching]).toStrictEqual(['engine.busy', made]);
    });

    test('an update asked at a terminal is refused at the bound by the name of what runs, and never runs after', async () => {
        // Given - an act that holds the turn, on a turn bound to 1 ms
        const registry = new Operations({ now: () => 7 });
        const holder = lasting('machines.stop', false, made);
        const update = lasting('plugins.update', false, made);
        const calls = engine([holder.handler, update.handler], registry, {});
        const holding = found(calls, 'machines.stop').invoke(background(), '{"name":"a"}');
        await holder.started;

        // When - an update is asked while the turn is held, then the holder ends
        const refused = await settled(
            found(calls, 'plugins.update').invoke(asker([], reading), '{"machine":"a"}'),
        );
        holder.release();
        await holding;

        // Then - it is refused busy, says what runs, and did not run
        expect([from(refused).mode.code, update.ran()]).toStrictEqual(['engine.busy', false]);
        expect(from(refused).subject).toMatch(/^machines\.stop holds the engine since /u);
        expect(states(registry)).toContain('plugins.update failed');
    });

    test('an operation cancelled while it is queued never runs, and reads cancelled', async () => {
        // Given - a delete of ubuntu that holds its guest, and an update of it queued behind it
        const registry = new Operations({ now: () => 1 });
        const holder = lasting('images.delete', false, made);
        const fetch = lasting('images.update', false, made);
        const calls = engine([holder.handler, fetch.handler], registry, {});
        const holding = found(calls, 'images.delete').invoke(background(), '{"image":"ubuntu"}');
        await holder.started;
        const fetching = settled(
            found(calls, 'images.update').invoke(asker([], reading), '{"image":"ubuntu"}'),
        );
        const { id } = await reached(registry, 'queued');

        // When - it is cancelled, then the holder ends
        await found(calls, 'operations.cancel').invoke(given(background()), JSON.stringify({ id }));
        const refused = await fetching;
        holder.release();
        await holding;

        // Then - it never ran, and reads cancelled
        expect([fetch.ran(), from(refused).mode.code, registry.find(id).state]).toStrictEqual([
            false,
            'engine.cancelled-queued',
            'cancelled',
        ]);
    });

    test('an operation the engine ends under it reads interrupted, never cancelled', async () => {
        // Given - a make running in an engine whose context ends
        const registry = new Operations({ now: () => 1 });
        const make = lasting('machines.create', false, made);
        const [ending, end] = withCancel(background());
        const calls = engine([make.handler], registry, { ending });
        const making = settled(
            found(calls, 'machines.create').invoke(asker([], reading), '{"name":"web"}'),
        );
        await make.started;

        // When - the engine ends
        end();
        await making;

        // Then - the make reads interrupted
        expect(states(registry)).toStrictEqual(['machines.create interrupted']);
    });

    test('a cancel asked of a work that then ends well reads done', async () => {
        // Given - a make that ends well once its context ends
        const registry = new Operations({ now: () => 1 });
        const calls = engine([stubborn], registry, {});
        const making = found(calls, 'machines.create').invoke(asker([], reading), '{"name":"web"}');
        const { id } = await reached(registry, 'running');

        // When - it is cancelled, and ends well
        registry.cancel(id);
        await making;

        // Then - what was made reads done
        expect(states(registry)).toStrictEqual(['machines.create done']);
    });

    test('an operation survives the hang-up of its asker, and operations.list lists it once it ended', async () => {
        // Given - a make whose asker hangs up once the first line was written
        const kept = store();
        const registry = new Operations({ kept, now: () => 1 });
        const make = lasting('machines.create', false, made);
        const calls = engine([make.handler], registry, {});
        const gone = { hung: false };

        // When - the asker goes, then the make ends, then a new connection lists the operations
        const making = settled(
            found(calls, 'machines.create').invoke(
                asker([], gone),
                '{"name":"Dev","image":"ubuntu"}',
            ),
        );
        gone.hung = true;
        await make.started;
        make.release();
        await making;
        const listed = await found(calls, 'operations.list').invoke(background(), '{}');

        // Then - it ran to its end, and the list says it done, its target the id the name derives
        expect(listed).toMatchObject({
            operations: [
                {
                    call: 'machines.create',
                    state: 'done',
                    target: { kind: 'machine', name: 'dev' },
                },
            ],
        });
        expect([...kept.rows.values()].map((one) => one.state)).toStrictEqual(['done']);
    });

    test('ordinary and confirmed choices both run as operations', async () => {
        // Given - the ordinary choice runs without a yes
        const { call, name, operations, running, green, amber } = conditional();
        await call.invoke(background(), green);
        await call.invoke(given(background()), amber);

        // Then - each operation was already running when the extension received it
        expect(running).toStrictEqual([[`${name} running`], [`${name} done`, `${name} running`]]);
        expect(states(operations)).toStrictEqual([`${name} done`, `${name} done`]);
    });

    test('neither a plan request nor an unanswered prompt registers work', async () => {
        // Given - the extension has no plan and amber needs a yes
        const { call, operations, running, green, amber } = conditional();
        const preview = planning(background());
        const plan = await settled(call.invoke(preview, green));
        const prompt = await settled(call.invoke(background(), amber));

        // Then - both requests stop before registration and execution
        expect([from(plan).mode.code, from(prompt).mode.code]).toStrictEqual([
            'call.bad-input',
            'confirmation.needed',
        ]);
        expect([states(operations), running]).toStrictEqual([[], []]);
    });

    test('a call that waits for its word registers no operation', async () => {
        // Given - a fetch that asks its word
        const registry = new Operations({ now: () => 1 });
        const fetch = lasting('images.update', true, made);
        const calls = engine([fetch.handler], registry, {});

        // When - it is asked with no word
        const refused = await settled(
            found(calls, 'images.update').invoke(background(), '{"image":"macos"}'),
        );

        // Then - it is refused for its word, and nothing is registered
        expect([from(refused).mode.code, registry.list()]).toStrictEqual([
            'confirmation.needed',
            [],
        ]);
    });

    test('the store keeps the state, the steps and the failure of an operation, never its answer', async () => {
        // Given - a make that answers a document
        const kept = store();
        const registry = new Operations({ kept, now: () => 1 });
        const make = lasting('machines.create', false, { secret: 'the-answer' });
        const calls = engine([make.handler], registry, {});

        // When - it ends
        const making = found(calls, 'machines.create').invoke(
            asker([], reading),
            '{"name":"web","image":"ubuntu"}',
        );
        make.release();
        const answered = await making;

        // Then - the asker has the answer, the store holds no byte of it
        expect(answered).toStrictEqual({ secret: 'the-answer' });
        expect(JSON.stringify([...kept.rows.values()])).not.toContain('the-answer');
    });

    test('the journal keeps one line of an operation, once it ended, never at its start', async () => {
        // Given - a make
        const journal: string[] = [];
        const registry = new Operations({ now: () => 1 });
        const make = lasting('machines.create', false, made);
        const calls = engine([make.handler], registry, { journal });

        // When - it runs, then ends
        const making = found(calls, 'machines.create').invoke(
            asker([], reading),
            '{"name":"web","image":"ubuntu"}',
        );
        await make.started;
        const during = [...journal];
        make.release();
        await making;

        // Then - no line while it ran, one once it ended
        expect([during, journal]).toStrictEqual([[], ['machines.create']]);
    });

    test.each([
        ['plugins.install', 'Installing plugins on dev'],
        ['plugins.update', 'Updating plugins on dev'],
    ])(
        '%s is an operation of the machine it is asked on, so the tray and that machine draw it (LA-L8 F3)',
        (call, label) => {
            // Given - the keys the lock table names for it on dev
            const keys = holds(names)(call, { machine: 'dev', plugin: '@spwn/git' });

            // Then - its operation's target is the machine dev, named in words, and it keeps the turn
            const target = targetOf(call, keys);
            expect([
                target,
                labelOf(call, target),
                keys.some((key) => key.name === 'turn'),
            ]).toStrictEqual([{ kind: 'machine', name: 'dev' }, label, true]);
        },
    );

    test('a build of images is an operation, named in words, so its steps are told while it works', () => {
        // Given - the keys the lock table names for a build of a Machinefile, and of every one
        const target = targetOf('images.build', holds(names)('images.build', {}));

        // Then - it is said a build of images, and of an image once one is named
        expect([
            build.lasts,
            labelOf('images.build', target),
            labelOf('images.build', { kind: 'image', name: 'dev' }),
        ]).toStrictEqual(['operation', 'Building images', 'Building dev']);
    });

    test('a fetch of an image is journaled once it ended, as a make is (LA-L8 F10)', async () => {
        // Given - a fetch of ubuntu, which asks no word
        const journal: string[] = [];
        const registry = new Operations({ now: () => 1 });
        const fetch = lasting('images.update', false, made);
        const calls = engine([fetch.handler], registry, { journal });

        // When - it runs, then ends
        const fetching = found(calls, 'images.update').invoke(
            asker([], reading),
            '{"image":"ubuntu"}',
        );
        await fetch.started;
        const during = [...journal];
        fetch.release();
        await fetching;

        // Then - no line while it ran, one once it ended
        expect([during, journal]).toStrictEqual([[], ['images.update']]);
    });
});
