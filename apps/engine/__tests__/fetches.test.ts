import { bind } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { phased } from '@spwn/core/kernel/call/phased';
import { from } from '@spwn/core/kernel/failure/mode';

import { aborted } from '../bounded.ts';
import { Operations } from '../operations.ts';
import { asker, found, reached, reading } from './__setup__/lasting.ts';
import { dropping, engine, gate, lasts, making, open, sorted } from './__setup__/staged.ts';
import type { Gate } from './__setup__/staged.ts';

// value: a fetch that holds at its gate, then fails as the registry did not answer.
function failing(at: Gate): Handler {
    return bind(
        { ...lasts, example: 'images update', name: 'images.update', summary: 'Fetch.' },
        async () => {
            await at.through();
            throw new Error('the registry did not answer');
        },
    );
}

// value: a make that says why the fetch it followed failed, none when it did not.
function told(ran: string[]): Handler {
    return bind(
        { ...lasts, example: 'machines create', name: 'machines.create', summary: 'Make.' },
        async (context, input) => {
            const failed = await phased(context).fetched(input.image);
            ran.push(`${input.name}: ${failed instanceof Error ? failed.message : 'none'}`);
            return input.name;
        },
    );
}

// value: how long the program of a fetch takes to end once told.
async function soon(): Promise<void> {
    await Bun.sleep(10);
}

// value: a fetch that runs until it is let go or its cancel ends it, as the program it holds does, saying each time it
// starts and how it ended.
function stoppable(at: Gate, ran: string[], ends = soon): Handler {
    return bind(
        { ...lasts, example: 'images update', name: 'images.update', summary: 'Fetch.' },
        async (context, input) => {
            ran.push(`fetch ${input.image}`);
            await Promise.race([at.through(), aborted(context.signal)]);
            if (context.signal.aborted) {
                await ends();
                ran.push(`ended ${input.image}`);
                throw new Error('the fetch was ended');
            }
            ran.push(`fetched ${input.image}`);
            return input.image;
        },
    );
}

// value: the id of the operation of the make of that machine.
function tokenOf(registry: Operations, name: string): string {
    return registry.list().find((one) => one.target.name === name)?.id ?? '';
}

// value: makes of machines from macos, each asked once the one before it follows its fetch, held at a gate.
async function follow(names: readonly string[], asked = false, ends = soon) {
    const registry = new Operations({ now: () => 0 });
    const fetch = gate();
    const ran: string[] = [];
    const calls = engine(
        [stoppable(fetch, ran, ends), making({ claim: open, make: open }, []), dropping],
        registry,
    );
    const invoked = async (call: string, input: object): Promise<unknown> => {
        try {
            return await found(calls, call).invoke(asker([], reading), JSON.stringify(input));
        } catch (error) {
            return from(error).mode.code;
        }
    };
    const own = asked ? invoked('images.update', { image: 'macos' }) : undefined;
    const makes: Promise<unknown>[] = [];
    for (const name of names) {
        makes.push(invoked('machines.create', { image: 'macos', name }));
        await Bun.sleep(20);
    }
    await fetch.reached;
    return {
        drop: async (name: string) =>
            await invoked('machines.delete', { token: tokenOf(registry, name) }),
        invoked,
        fetch,
        makes,
        own,
        ran,
        registry,
    };
}

// value: an engine whose first fetches, one unless said, take 70 s of its clock each, then end well or fail, and the acts
// value: it told the end of.
function telling(fails: boolean, long = 1) {
    let at = 0;
    let runs = 0;
    const heard: string[] = [];
    const registry = new Operations({ now: () => 0 });
    const fetch = gate();
    const update = bind(
        { ...lasts, example: 'images update', name: 'images.update', summary: 'Fetch.' },
        async (_context, input) => {
            await fetch.through();
            runs += 1;
            at += runs <= long ? 70_000 : 0;
            if (fails) {
                throw new Error('the registry did not answer');
            }
            return input.image;
        },
    );
    const calls = engine([update, told([])], registry, undefined, {
        clock: () => at,
        ended: (name) => {
            heard.push(name);
        },
    });
    return { calls, fetch, heard, registry };
}

async function made(calls: readonly Handler[], name: string): Promise<unknown> {
    const input = JSON.stringify({ image: 'macos', name });
    return await found(calls, 'machines.create').invoke(asker([], reading), input);
}

// invariant: a make that follows a fetch is told why that fetch failed, whether it started it or followed it in the
// registry: a failed fetch is never read as a bare missing image.
describe('fetches', () => {
    test('two makes that follow one fetch that fails are each told why it failed', async () => {
        // Given - a fetch of macos that holds at its gate, then fails
        const registry = new Operations({ now: () => 0 });
        const fetch = gate();
        const ran: string[] = [];
        const calls = engine([failing(fetch), told(ran)], registry);
        const create = found(calls, 'machines.create');

        // When - dev, then lab, are made from macos, and the fetch is let go
        const dev = create.invoke(asker([], reading), '{"name":"dev","image":"macos"}');
        await fetch.reached;
        const lab = create.invoke(asker([], reading), '{"name":"lab","image":"macos"}');
        await Bun.sleep(20);
        fetch.letGo();

        // Then - dev, which started the fetch, has its failure; lab, which followed it, how its operation ended
        expect([await dev, await lab, ran.toSorted()]).toStrictEqual([
            'dev',
            'lab',
            [
                'dev: call.undeclared-failure: images update: the registry did not answer',
                'lab: Fetching macos ended failed (call.undeclared-failure)',
            ],
        ]);
    });

    test('a make in an engine that serves no fetch is told the fetch failed, never that it ended well', async () => {
        // Given - an engine that serves the make alone
        const registry = new Operations({ now: () => 0 });
        const ran: string[] = [];
        const create = found(engine([told(ran)], registry), 'machines.create');

        // When - dev is made from macos
        const dev = await create.invoke(asker([], reading), '{"name":"dev","image":"macos"}');

        // Then - the make reads why nothing was fetched
        expect([dev, ran]).toStrictEqual([
            'dev',
            ['dev: images.update is no call of this engine, so macos was not fetched'],
        ]);
    });

    // invariant: the fetch a make started ends with the last make that waits for it, before the delete answers.
    test('the delete of the one machine that waits for an image ends the fetch its make started, then answers', async () => {
        // Given - dev, whose make started the fetch of macos
        const { drop, makes, ran, registry } = await follow(['dev']);

        // When - dev is deleted
        const answered = await drop('dev');
        const then = [...ran];

        // Then - the fetch had ended when the delete answered, which has nothing left to say
        expect([answered, then, await makes[0], sorted(registry)]).toStrictEqual([
            'none',
            ['fetch macos', 'ended macos'],
            'engine.cancelled',
            ['images.update cancelled', 'machines.create cancelled'],
        ]);
    });

    test('the fetch goes on while another machine waits for it, and ends with the last', async () => {
        // Given - dev and lab, both waiting for the fetch dev's make started
        const { drop, makes, ran, registry } = await follow(['dev', 'lab']);

        // When - dev is deleted, then lab
        const first = await drop('dev');
        const between = [...ran];
        const last = await drop('lab');

        // Then - the first delete says the fetch goes on for another, and the second ended it
        expect([first, between, last, ran, await Promise.all(makes)]).toStrictEqual([
            'macos awaited',
            ['fetch macos'],
            'none',
            ['fetch macos', 'ended macos'],
            ['engine.cancelled', 'engine.cancelled'],
        ]);
        expect(sorted(registry)[0]).toBe('images.update cancelled');
    });

    test('a fetch its owner asked is never ended by a delete, which says it goes on', async () => {
        // Given - a fetch of macos asked on its own, and dev, whose make follows it
        const { drop, fetch, own, ran } = await follow(['dev'], true);

        // When - dev is deleted, then the fetch is let go
        const answered = await drop('dev');
        fetch.letGo();

        // Then - the fetch ran to its end
        expect([answered, await own, ran]).toStrictEqual([
            'macos asked',
            'macos',
            ['fetch macos', 'fetched macos'],
        ]);
    });

    test('a fetch a make started goes on once its owner asked it too, though that machine is deleted', async () => {
        // Given - dev, whose make started the fetch of macos, and the owner's own queued behind it
        const { drop, fetch, invoked, ran, registry } = await follow(['dev']);
        const own = invoked('images.update', { image: 'macos' });
        await reached(registry, 'queued');

        // When - dev is deleted, then the fetch is let go
        const answered = await drop('dev');
        const between = [...ran];
        fetch.letGo();

        // Then - the fetch dev began was never ended, and the owner's own answered
        expect([answered, between, await own, ran.includes('ended macos')]).toStrictEqual([
            'macos asked',
            ['fetch macos'],
            'macos',
            false,
        ]);
    });

    test('a machine deleted while the fetch it would follow is told to end says that fetch is ending', async () => {
        // Given - dev, whose make started the fetch of macos, cancelled, and a fetch slow to end
        const ends = Promise.withResolvers<undefined>();
        const { drop, invoked, makes, registry } = await follow(['dev'], false, async () => {
            await ends.promise;
        });
        registry.cancel(tokenOf(registry, 'dev'));
        await reached(registry, 'cancelling');
        const lab = invoked('machines.create', { image: 'macos', name: 'lab' });
        await Bun.sleep(20);

        // When - lab, which waits for that end, is deleted
        const answered = await drop('lab');
        ends.resolve(undefined);

        // Then - it says the fetch is ending, and none began for lab
        expect([answered, await makes[0], await lab]).toStrictEqual([
            'macos ending',
            'engine.cancelled',
            'engine.cancelled',
        ]);
    });

    test('a make asked while the fetch it would follow is told to end waits for that end and starts its own', async () => {
        // Given - dev, whose make started the fetch of macos, cancelled
        const { fetch, invoked, makes, ran, registry } = await follow(['dev']);
        registry.cancel(tokenOf(registry, 'dev'));
        await reached(registry, 'cancelling');

        // When - lab is made from macos at once, then the fetches are let go
        const lab = invoked('machines.create', { image: 'macos', name: 'lab' });
        await Bun.sleep(40);
        fetch.letGo();

        // Then - lab was made by a second fetch, started once the first had ended
        expect([await makes[0], await lab, ran]).toStrictEqual([
            'engine.cancelled',
            'lab',
            ['fetch macos', 'ended macos', 'fetch macos', 'fetched macos'],
        ]);
    });

    test.each([
        ['ends well', false],
        ['fails', true],
    ])(
        'a long fetch a make started that %s tells nothing, and the make tells once',
        async (_ends, fails) => {
            // Given - an engine whose clock the fetch moves by 70 s
            const { calls, fetch, heard } = telling(fails);

            // When - dev is made from macos, and the fetch is let go
            const dev = made(calls, 'dev');
            await fetch.reached;
            const before = [...heard];
            fetch.letGo();
            await dev;

            // Then - one notice, of the make, at its end
            expect([before, heard]).toStrictEqual([[], ['machines.create']]);
        },
    );

    test('a long fetch its owner asked tells its end, though a make joined it', async () => {
        // Given - the owner's own fetch of macos, and dev made from it meanwhile
        const { calls, fetch, heard } = telling(false);
        const own = found(calls, 'images.update').invoke(asker([], reading), '{"image":"macos"}');
        await fetch.reached;
        const dev = made(calls, 'dev');
        await Bun.sleep(20);

        // When - the fetch is let go
        fetch.letGo();
        await Promise.all([own, dev]);

        // Then - the fetch asked and the make each tell once
        expect(heard.toSorted()).toStrictEqual(['images.update', 'machines.create']);
    });

    test('a long fetch a make started tells its end once its owner asked it too', async () => {
        // Given - dev, whose make started the fetch of macos, and the owner's own queued behind it
        const { calls, fetch, heard, registry } = telling(false);
        const dev = made(calls, 'dev');
        await fetch.reached;
        const own = found(calls, 'images.update').invoke(asker([], reading), '{"image":"macos"}');
        await reached(registry, 'queued');

        // When - the fetch is let go
        fetch.letGo();
        await Promise.all([own, dev]);

        // Then - the fetch tells once, though it ran twice, and the make once
        expect(heard.toSorted()).toStrictEqual(['images.update', 'machines.create']);
    });

    test("an owner's own fetch that ran long behind a make's tells once", async () => {
        // Given - dev, whose make started the fetch of macos, and the owner's own queued behind it, each of 70 s
        const { calls, fetch, heard, registry } = telling(false, 2);
        const dev = made(calls, 'dev');
        await fetch.reached;
        const own = found(calls, 'images.update').invoke(asker([], reading), '{"image":"macos"}');
        await reached(registry, 'queued');

        // When - the fetch is let go
        fetch.letGo();
        await Promise.all([own, dev]);

        // Then - the owner's fetch tells once, at its own end, and the make once
        expect(heard.toSorted()).toStrictEqual(['images.update', 'machines.create']);
    });
});
