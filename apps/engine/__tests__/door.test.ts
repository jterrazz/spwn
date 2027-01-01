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
        // Given - a connection with no word, one whose line does not end, and lines of marks that say nothing
        const through = door([look], { silent: 20 });

        // When - each waits
        const said = [
            await through.opens().said,
            await through.writes('\n\n{"call":').said,
            await through.writes('\uFEFF\n').said,
            await through.writes('\u00A0\n').said,
        ];

        // Then - each ended with no answer
        expect(said).toStrictEqual(['', '', '', '']);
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

    test('a machine sends so many bytes a second over all its connections, and another its own', async () => {
        // Given - a hundred bytes a second, two hundred saved, and a request of thirty-seven
        const through = door([look], { bytesEach: 100, saved: 2 });
        const answered = async (caller: typeof dev): Promise<number> => {
            const said: string[] = [];
            for (let time = 0; time < 8; time += 1) {
                said.push(await through.asks('specimen.look', caller));
            }
            return said.filter((one) => one.includes('"seen":true')).length;
        };

        // When - dev asks eight times at once, lab eight, and dev eight more once its hundred came back
        const counts = [await answered(dev), await answered(lab)];
        through.clock.now += 1000;
        counts.push(await answered(dev));

        // Then - each has what two hundred bytes hold, then dev what is left and a hundred more do
        expect(counts).toStrictEqual([5, 5, 3]);
        expect(through.lines[0]).toContain('dev sends more than it may');
    });

    test('what a machine saved has a ceiling, however long it asked nothing', async () => {
        // Given - one call a second, two saved, held by a connection so the machine is never forgotten
        const through = door([look], { callsEach: 1, saved: 2 });
        const held = through.opens();

        // When - an hour passes, then it asks four times
        through.clock.now += 3_600_000;
        const said: string[] = [];
        for (let time = 0; time < 4; time += 1) {
            said.push(await through.asks('specimen.look'));
        }

        // Then - two are answered
        expect(said.filter((one) => one.includes('"seen":true'))).toHaveLength(2);
        held.close();
    });

    test('a connection and a watch give their place back', async () => {
        // Given - one of each at once
        const { handler } = lasting();
        const through = door([handler, look], { connections: 1, watches: 1 });
        const first = through.writes(ask);
        await Bun.sleep(5);
        first.close();
        await first.said;
        await Bun.sleep(5);

        // When - dev follows again, and leaves, then looks
        const second = through.writes(ask);
        await Bun.sleep(5);
        second.close();
        const followed = await second.said;
        await Bun.sleep(5);
        const looked = await through.asks('specimen.look');

        // Then - neither was refused
        expect(followed).not.toContain('engine.busy');
        expect(looked).toContain('"seen":true');
        expect(through.lines).toStrictEqual([]);
    });

    test('what a machine may is counted by its creation, never by its name', async () => {
        // Given - dev took all its calls of a second, and was remade under its name
        const through = door([look], { callsEach: 1, saved: 1 });
        await through.asks('specimen.look');
        const past = await through.asks('specimen.look');

        // When - the new dev asks
        const anew = await through.asks('specimen.look', {
            ...dev,
            creation: 'dev@20261201T000000Z',
        });

        // Then - it has its own
        expect(past).toContain('engine.busy');
        expect(anew).toContain('"seen":true');
    });

    test('a flood writes one line until the machine lets go, then one again', async () => {
        // Given - dev holds the one connection it may
        const through = door([look], { connections: 1 });
        const flood = async (): Promise<number> => {
            const held = through.opens();
            for (let time = 0; time < 5; time += 1) {
                await through.asks('specimen.look');
            }
            held.close();
            await held.said;
            await Bun.sleep(5);
            return through.lines.length;
        };

        // When - it opens five more, twice
        const lines = [await flood(), await flood()];

        // Then - each flood wrote one line
        expect(lines).toStrictEqual([1, 2]);
        expect(through.lines[0]).toContain('dev opens more connections than it may');
    });

    test('a machine that took all it may keeps its account until its rates are whole again', async () => {
        // Given - dev took all its calls, which come back far slower than its connections say
        const through = door([look], { callsEach: 0.001, saved: 1000 });
        const answered = async (): Promise<boolean> => {
            const said = await through.asks('specimen.look');
            return said.includes('"seen":true');
        };
        const seen = [await answered(), await answered()];

        // When - a thousand seconds and one pass
        through.clock.now += 1_000_001;
        seen.push(await answered());

        // Then - it may ask again only then
        expect(seen).toStrictEqual([true, false, true]);
    });

    test('a connection whose line breaks ends alone, and is told nothing once it ended', async () => {
        // Given - a connection that fails as it is read, and one answered
        const broken: string[] = [];
        const through = door([look], { alive: 5 });
        const closed = Promise.withResolvers<undefined>();
        through.takes({
            close: () => {
                closed.resolve(undefined);
            },
            drained: async () => {
                await Promise.resolve();
            },
            read: async () => await Promise.reject(new Error('the line broke')),
            write: (chunk) => {
                broken.push(new TextDecoder().decode(chunk));
            },
        });

        // When - it broke, and time passes
        await closed.promise;
        await Bun.sleep(30);
        const after = await through.asks('specimen.look');

        // Then - nothing was written to it, and the door answers
        expect(broken).toStrictEqual([]);
        expect(after).toContain('"seen":true');
    });
});
