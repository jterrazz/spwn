import type { Dialed, Link } from '@spwn/core/engine/link';
import { stopped, unanswered } from '@spwn/core/engine/link/contract';
import { bind } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { given } from '@spwn/core/kernel/confirmation/confirmation';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';
import { wire } from '@spwn/core/kernel/schema/schema';

import { Operations } from '../operations.ts';
import {
    asker,
    engine,
    found,
    halting,
    lasting,
    made,
    reached,
    reading,
    states,
} from './__setup__/lasting.ts';
import type { Lasting } from './__setup__/lasting.ts';
import { dialed, keyMade, linkOf } from './__setup__/paired.ts';
import { settled } from './__setup__/specimens.ts';

// value: two engines of this computer, each with its own registry, the first asking its make of the second over the
// link: `make` is the work at the second, `cut` cuts the line between them.
type Two = {
    readonly cut: () => void;
    readonly far: Operations;
    readonly make: Lasting;
    readonly near: Operations;
    readonly nears: readonly Handler[];
};

function peered(link: () => { readonly dialed: Dialed; readonly link: Link }): Handler {
    return bind(
        {
            answers: wire.any(),
            errors: [stopped, unanswered],
            example: 'machines create',
            inputs: { name: { help: 'name', how: 'flag' } },
            lasts: 'operation',
            mark: 'acts',
            name: 'machines.create',
            summary: 'Make a machine at the other engine.',
        },
        async (context, input) => {
            const { dialed: to, link: over } = link();
            if (to.peer === undefined) {
                throw to.refused ?? new Error('no peer');
            }
            const call = { answers: wire.any(), name: 'machines.create' };
            return await over.ask(context, to.peer, call, input);
        },
    );
}

async function two(): Promise<Two> {
    const [near, far] = [new Operations({ now: () => 1 }), new Operations({ now: () => 1 })];
    const make = lasting('machines.create', false, made);
    const [mine, theirs] = [keyMade(), keyMade()];
    const fars = engine([make.handler], far, {}).map((one) => ({
        invoke: one.invoke,
        meta: () => ({ ...one.meta(), far: true }),
    }));
    const door = linkOf(theirs, { key: mine, name: 'studio' }, fars);
    const link = linkOf(mine, { key: theirs, name: 'mini' }, fars);
    const [to, cut] = await dialed(link, door, 'mini');
    const nears = engine([peered(() => ({ dialed: to, link }))], near, {});
    return { cut, far, make, near, nears };
}

describe('stoppable', () => {
    // invariant: the cancel of an operation whose work runs at another engine cancels the operation there too.
    test('an operation cancelled at one engine is cancelled at the engine that runs it', async () => {
        // Given - a make asked at one engine runs at another
        const { cut, far, make, near, nears } = await two();
        const making = settled(
            found(nears, 'machines.create').invoke(asker([], reading), '{"name":"web"}'),
        );
        await make.started;
        const { id } = await reached(near, 'running');

        // When - it is cancelled at the first
        await found(nears, 'operations.cancel').invoke(given(background()), JSON.stringify({ id }));
        await making;
        cut();

        // Then - each engine holds it cancelled
        expect([states(near), states(far)]).toStrictEqual([
            ['machines.create cancelled'],
            ['machines.create cancelled'],
        ]);
    });

    // invariant: an operation whose cancel no longer reaches the engine that runs it is never said cancelled: it
    // failed, unanswered, and the work goes on there.
    test('an operation cancelled on a cut line is failed, never cancelled, and the work goes on', async () => {
        // Given - a make asked at one engine runs at another
        const { cut, far, make, near, nears } = await two();
        const making = settled(
            found(nears, 'machines.create').invoke(asker([], reading), '{"name":"web"}'),
        );
        await make.started;
        const { id } = await reached(near, 'running');

        // When - the line is cut as it is cancelled
        cut();
        near.cancel(id);
        await making;
        const going = states(far);
        const { failure, state } = near.find(id);
        make.release();
        await reached(far, 'done');

        // Then - the first does not know, and the second finished it
        expect([state, failure]).toStrictEqual(['failed', 'link.unanswered']);
        expect(going).toStrictEqual(['machines.create running']);
    });

    test('whoever asked an operation cancelled from elsewhere is told that it was cancelled, never why its work broke', async () => {
        // Given - an act that runs, asked at one terminal
        const registry = new Operations({ now: () => 1 });
        const one = lasting('images.build', false, made);
        const calls = engine([one.handler], registry, {});
        const asking = settled(found(calls, 'images.build').invoke(asker([], reading), '{}'));
        await one.started;

        // When - it is cancelled from another place
        const { id } = await reached(registry, 'running');
        registry.cancel(id);

        // Then - that terminal reads so
        expect(String(await asking)).toContain('engine.cancelled-running: images.build');
    });

    // invariant: an act that `halts` ends when the person who asked for it goes, and its operation reads as cancelled.
    test.each(['images.build', 'images.update', 'accounts.sign-in'])(
        '%s is cancelled when the person who asked for it goes',
        async (name) => {
            // Given - it runs, asked by a person who listens
            const registry = new Operations({ now: () => 1 });
            const one = halting(lasting(name, false, made));
            const [asked, go] = withCancel(asker([], reading));
            const calls = engine([one.handler], registry, {});
            const making = settled(found(calls, name).invoke(asked, '{"image":"dev"}'));
            await one.started;

            // When - they go
            go();
            await making;

            // Then - it is cancelled, never told as failed
            const [held] = registry.list();
            expect([held?.state, held?.failure]).toStrictEqual(['cancelled', undefined]);
        },
    );

    test('one that waits its turn leaves the queue when the person who asked for it goes', async () => {
        // Given - one build runs, and a second waits for it
        const registry = new Operations({ now: () => 1 });
        const one = halting(lasting('images.build', false, made));
        const calls = engine([one.handler], registry, {});
        const build = found(calls, 'images.build');
        const first = settled(build.invoke(asker([], reading), '{"image":"dev"}'));
        await one.started;
        const [asked, go] = withCancel(asker([], reading));
        const second = settled(build.invoke(asked, '{"image":"dev"}'));
        await reached(registry, 'queued');

        // When - the person who asked for the second goes
        go();
        await second;
        const then = states(registry);
        one.release();
        await first;

        // Then - it is out of the queue, and the first goes on to its end
        expect([...then].toSorted()).toStrictEqual([
            'images.build cancelled',
            'images.build running',
        ]);
        expect([...states(registry)].toSorted()).toStrictEqual([
            'images.build cancelled',
            'images.build done',
        ]);
    });

    test('an act that does not halt goes on when the person who asked for it goes', async () => {
        // Given - it runs, asked by a person who listens
        const registry = new Operations({ now: () => 1 });
        const one = lasting('images.build', false, made);
        const [asked, go] = withCancel(asker([], reading));
        const calls = engine([one.handler], registry, {});
        const making = settled(found(calls, 'images.build').invoke(asked, '{"image":"dev"}'));
        await one.started;

        // When - they go, and its work ends well
        go();
        const then = states(registry);
        one.release();
        await making;

        // Then - it went on to its end
        expect([then, states(registry)]).toStrictEqual([
            ['images.build running'],
            ['images.build done'],
        ]);
    });

    // invariant: the end of the engine is no cancel of the person who asked.
    test('an act that halts is never told as cancelled when the engine ends', async () => {
        // Given - it runs in an engine that can end
        const registry = new Operations({ now: () => 1 });
        const one = halting(lasting('images.build', false, made));
        const [ending, end] = withCancel(background());
        const calls = engine([one.handler], registry, { ending });
        const making = settled(
            found(calls, 'images.build').invoke(asker([], reading), '{"image":"dev"}'),
        );
        await one.started;

        // When - the engine ends
        end();
        await making;

        // Then - nothing says a person cancelled it
        expect(registry.list().map((held) => held.state)).not.toContain('cancelled');
    });
});
