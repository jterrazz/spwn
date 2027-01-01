import { completionOf } from '@spwn/core/engine/engine/contract/completion';
import { looksOnly } from '@spwn/core/engine/engine/contract/scoped';
import { realKernel } from '@spwn/core/engine/system';
import { bind } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { calledBy } from '@spwn/core/kernel/call/caller';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { operationsCalls } from '../asked.ts';
import { declared } from '../declared.ts';
import { most } from '../door.ts';
import { Operations } from '../operations.ts';
import { dev, door, lab } from './support/doored.ts';
import { read, watch } from './support/specimens.ts';

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

const nothing = async (): Promise<never> => await Promise.reject(new Error('unasked'));

// value: every call of the program, each with no gate before it, which says in `ran` that it ran.
function every(ran: string[]): readonly Handler[] {
    return [
        ...declared(kernel),
        ...operationsCalls(new Operations({ now: () => 1 })),
        bind(completionOf, nothing),
    ].map((handler) => ({
        invoke: async () => {
            ran.push(handler.meta().name);
            return await Promise.resolve({});
        },
        meta: () => handler.meta(),
    }));
}

// value: a watch which runs until its reader leaves, and the contexts it was asked in.
function lasting(): { readonly asked: Context[]; readonly handler: Handler } {
    const asked: Context[] = [];
    const handler = watch('follow', async (context) => {
        asked.push(context);
        const { promise, resolve } = Promise.withResolvers<undefined>();
        context.signal.addEventListener('abort', () => {
            resolve(undefined);
        });
        await promise;
    });
    return { asked, handler };
}

const look = read('look', async () => await Promise.resolve({ seen: true }));
const ask = '{"call":"specimen.follow","input":{}}\n';

describe('door', () => {
    test('a call goes on to the gate as the machine whose door it is, which may only look, whatever its words say', async () => {
        // Given - the calls at view, and one that answers who asks
        const ran: string[] = [];
        const who = read('who', async () => await Promise.resolve({}));
        const named: Handler = {
            invoke: async (context) =>
                await Promise.resolve({
                    asker: calledBy(context),
                    looks: looksOnly(context, 'machines.start'),
                }),
            meta: () => who.meta(),
        };
        const through = door([...every(ran), named]);

        // When - dev lists the machines, and says it is lab
        await through.asks('machines.list');
        const said = await through.writes(
            '{"call":"specimen.who","input":{},"caller":{"id":"lab"},"id":"lab","creation":"lab"}\n',
        ).said;

        // Then - the list ran, and the engine knows dev, which only looks
        expect(ran).toStrictEqual(['machines.list']);
        expect(said).toBe(`{"answer":${JSON.stringify({ asker: dev, looks: true })}}\n`);
    });

    test('the calls of a session are judged by the scope its owner gave, every other may only look', async () => {
        // Given - every call of the program, each of which says whether it may only look
        const names: string[] = [];
        const through = door(
            every([]).map((handler) => ({
                invoke: async (context) => {
                    if (!looksOnly(context, handler.meta().name)) {
                        names.push(handler.meta().name);
                    }
                    return await Promise.resolve({});
                },
                meta: () => handler.meta(),
            })),
            { callsEach: 1000, connectionsEach: 1000 },
        );

        // When - dev asks each
        for (const handler of every([])) {
            await through.asks(handler.meta().name);
        }

        // Then - those four alone go on with its scope
        expect(names.toSorted()).toStrictEqual([
            'machines.cp',
            'machines.exec',
            'machines.logs',
            'machines.ssh',
        ]);
    });

    test.each([
        ['/tmp/a', 'lab:/tmp/b', 'dev:/tmp/a', 'lab:/tmp/b'],
        ['lab:/tmp/b', '/Users/owner/a', 'lab:/tmp/b', 'dev:/Users/owner/a'],
        ['lab:/tmp/b', 'box:/tmp/c', 'lab:/tmp/b', 'box:/tmp/c'],
    ])(
        'a copy a machine asks from %s to %s is about its own disk, never the one of the Mac',
        async (source, destination, from, to) => {
            // Given - the copy of the program, which notes what it is asked
            const asked: string[] = [];
            const through = door(
                every([]).map((handler) => ({
                    invoke: async (_context, raw) => {
                        asked.push(raw);
                        return await Promise.resolve({});
                    },
                    meta: () => handler.meta(),
                })),
            );

            // When - dev asks it
            await through.writes(
                `${JSON.stringify({ call: 'machines.cp', input: { destination, source } })}\n`,
            ).said;

            // Then - a path alone names dev
            expect(asked.map((one): unknown => JSON.parse(one))).toStrictEqual([
                { destination: to, source: from },
            ]);
        },
    );

    test('a machine holds so many watches, and another is answered meanwhile', async () => {
        // Given - dev follows as much as it may
        const { asked, handler } = lasting();
        const through = door([handler, look], { calls: 3, watches: 2 });
        const held = [through.writes(ask), through.writes(ask)];
        await Bun.sleep(5);

        // When - dev follows once more, looks, and lab follows
        const past = await through.writes(ask).said;
        const looked = await through.asks('specimen.look');
        const other = through.writes(ask, lab);
        await Bun.sleep(5);

        // Then - dev is told to wait and may still look, and lab follows
        expect(past).toContain('engine.busy');
        expect(looked).toContain('"seen":true');
        expect(asked).toHaveLength(3);
        for (const one of [...held, other]) {
            one.close();
        }
    });

    test('a machine has so many calls at once, and its place again once one ended', async () => {
        // Given - dev follows twice, all it may have at once
        const { handler } = lasting();
        const through = door([handler, look], { calls: 2, watches: 9 });
        const held = [through.writes(ask), through.writes(ask)];
        await Bun.sleep(5);

        // When - dev looks, then again once one it followed is left; lab looks
        const past = await through.asks('specimen.look');
        const other = await through.asks('specimen.look', lab);
        held[0]?.close();
        await Bun.sleep(5);
        const after = await through.asks('specimen.look');

        // Then - only the first look of dev is refused
        expect(past).toContain('engine.busy');
        expect([other, after].filter((one) => !one.includes('"seen":true'))).toStrictEqual([]);
        held[1]?.close();
    });

    test('a machine asks so many calls a second, and another is not slowed by it', async () => {
        // Given - two calls a second, two seconds of them saved
        const through = door([look], { callsEach: 2, saved: 2 });
        const answered = async (caller: typeof dev): Promise<number> => {
            const said: string[] = [];
            for (let time = 0; time < 10; time += 1) {
                said.push(await through.asks('specimen.look', caller));
            }
            return said.filter((one) => one.includes('"seen":true')).length;
        };

        // When - dev asks ten at once, lab ten, and dev ten more a second later
        const counts = [await answered(dev), await answered(lab)];
        through.clock.now += 1000;
        counts.push(await answered(dev));

        // Then - each has its own four, then two
        expect(counts).toStrictEqual([4, 4, 2]);
    });

    test('a machine opens so many connections, and one more is closed unanswered', async () => {
        // Given - dev holds two that say nothing
        const through = door([look], { connections: 2 });
        const held = [through.opens(), through.opens()];

        // When - it opens a third, and lab opens one
        const past = await through.asks('specimen.look');
        const other = await through.asks('specimen.look', lab);

        // Then - the third ends with no word, lab is answered
        expect(past).toBe('');
        expect(other).toContain('"seen":true');
        for (const one of held) {
            one.close();
        }
    });

    test('a machine opens so many connections a second', async () => {
        // Given - one a second, two saved
        const through = door([look], { connectionsEach: 1, saved: 2 });

        // When - dev asks on three, one after the other
        const said = [
            await through.asks('specimen.look'),
            await through.asks('specimen.look'),
            await through.asks('specimen.look'),
        ];

        // Then - the last is closed unanswered
        expect(said.map((one) => one.includes('"seen":true'))).toStrictEqual([true, true, false]);
        expect(said[2]).toBe('');
    });

    test('a connection that asks nothing, or no whole line, is closed in time', async () => {
        // Given - a connection with no word, and one whose line does not end, its blank lines counted for nothing
        const through = door([look], { silent: 20 });

        // When - both wait
        const said = [await through.opens().said, await through.writes('\n\n{"call":').said];

        // Then - both ended with no answer
        expect(said).toStrictEqual(['', '']);
    });

    test('a request longer than a machine may send is refused before it is read whole', async () => {
        // Given - a line past the bytes of a connection, and a call that runs when more bytes come after its line
        const { asked, handler } = lasting();
        const through = door([handler, look], { bytes: 64 });

        // When - dev sends the first, then the second
        const long = await through.writes(
            `{"call":"specimen.look","input":{"a":"${'x'.repeat(80)}"}}\n`,
        ).said;
        const flooding = through.writes(ask);
        await Bun.sleep(5);
        flooding.write(new Uint8Array(65));
        await flooding.said;
        await Bun.sleep(5);

        // Then - neither goes on
        expect(long).toBe('');
        expect(asked.map((one) => one.signal.aborted)).toStrictEqual([true]);
    });

    test('a call that lasts says it is alive, and ends with the door', async () => {
        // Given - dev follows, and holds a connection that asks nothing
        const { asked, handler } = lasting();
        const through = door([handler], { alive: 5 });
        const [context, shut] = withCancel(background());
        const following = through.writes(ask, dev, context);
        const idle = through.opens(dev, context);
        await Bun.sleep(30);

        // When - its door shuts
        shut();

        // Then - it heard empty lines, often enough for a guest that waits twenty seconds, and both ended
        expect(most.alive * 3).toBeLessThan(20_000);
        await expect(idle.said).resolves.toBe('');
        await expect(following.said).resolves.toMatch(/^(?:\{\}\n){2,}/u);
        expect(asked.map((one) => one.signal.aborted)).toStrictEqual([true]);
    });
});
