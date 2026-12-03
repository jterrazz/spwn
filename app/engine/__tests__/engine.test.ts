import { statusOf } from '@spwn/core/engine/engine/contract';
import type { Hold } from '@spwn/core/engine/system/contract';
import { bind } from '@spwn/core/kernel/call/call';
import { background } from '@spwn/core/kernel/confirmation/context';
import { lstatSync, readdirSync, readFileSync, readlinkSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { foreign, held, Process, unbound, unplaced } from '../engine.ts';
import { asked, cleared, grounded, real as opened, short, swapped } from './__setup__/ground.ts';
import type { Ground } from './__setup__/ground.ts';

const came = import.meta.dir;

afterEach(() => {
    process.chdir(came);
    cleared();
});

function refusedAndLeft(g: Ground, refused: unknown): readonly unknown[] {
    const message = refused instanceof Error ? refused.message : String(refused);
    return [
        message.startsWith(`${foreign.code}: `) &&
            message.endsWith(': the socket was bound elsewhere'),
        lstatSync(join(g.aside, 'engine.sock'), { throwIfNoEntry: false }),
        readdirSync(g.theirs),
        readFileSync(join(g.theirs, 'log'), 'utf8'),
        readlinkSync(g.p.state),
    ];
}

function left(g: Ground): readonly unknown[] {
    return [true, undefined, ['log'], 'theirs', g.theirs];
}

// value: a stream held by whose end the proof decides, as the stdin Spwn Next holds open.
function holding(): { readonly end: () => Promise<void>; readonly hold: Hold } {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    const ended = async (): Promise<void> => {
        resolve(undefined);
        await promise;
    };
    return { end: ended, hold: { ended: promise, release: ended } };
}

async function answered(path: string): Promise<string> {
    for (let tries = 0; tries < 100; tries += 1) {
        const read = await asked(path, '{"call":"engine.status","input":{}}').catch(() => '');
        if (read !== '') {
            return read;
        }
        await Bun.sleep(50);
    }
    return '';
}

const status = (state: string) =>
    bind(
        statusOf,
        async () =>
            await Promise.resolve({
                open: true,
                pid: process.pid,
                since: '',
                socket: join(state, 'engine.sock'),
            }),
    );

describe('engine', () => {
    test('testASocketWhosePathIsSwappedAfterItsBindIsRefusedAndRemoved', async () => {
        // Given - a socket bound at the engine's place, then its folder moved aside and a link swapped in
        const g = await grounded();
        const listening = Bun.listen({ socket: { data: () => undefined }, unix: g.p.socket() });
        let closed = false;
        const listener = {
            stop: () => {
                closed = true;
                listening.stop(true);
            },
        };
        swapped(g);
        const refused = await g.p.kept(g.folder, listener);
        await g.folder.close();

        // Then - it is refused as foreign, closed, removed, and nothing lands where the link leads
        expect(refusedAndLeft(g, refused)).toStrictEqual(left(g));
        expect(closed).toBe(true);
    });

    test('testALinkSwappedInBeforeTheBindLandsNothingInAnothersFolder', async () => {
        // Given - an engine holding its folder by its descriptor, then a link swapped in at the folder's path
        const g = await grounded();
        process.chdir(g.p.fields.home);
        swapped(g);
        const bound = await g.p.bound(g.folder);
        await g.folder.close();

        // Then - the bind is refused as foreign, and nothing lands in the other's folder
        expect('refused' in bound ? refusedAndLeft(g, bound.refused) : ['bound']).toStrictEqual(
            left(g),
        );
    });

    test('testARefusedBindLeavesNoPidInTheLock', async () => {
        // Given - an engine holding its folder and its lock, then a link swapped in at the folder's path
        const g = await grounded();
        process.chdir(g.p.fields.home);
        const lock = await g.folder.lock('engine.lock');
        swapped(g);
        const opened = 'release' in lock ? await g.p.opened(g.folder, lock, 4242) : undefined;
        const marked = readFileSync(join(g.aside, 'engine.lock'), 'utf8');
        if ('release' in lock) {
            await lock.release();
        }
        await g.folder.close();

        // Then - the engine is refused at its bind, and wrote no pid in the lock
        expect([opened !== undefined && 'refused' in opened, marked]).toStrictEqual([true, '']);
    });

    test('testTheEngineGivesBackTheRightsOnceWhenItStarts', async () => {
        // Given - an engine with no place, handed a way to give the rights back, then one that cannot give them back
        const home = short();
        let forgot = 0;
        const kept = unplaced.of('the rights were kept');
        const unplacedAfter = await new Process({
            calls: [],
            forget: async () => {
                forgot += 1;
                await Promise.resolve();
            },
            home,
            state: '',
        }).run(background());
        const refused = await new Process({
            calls: [],
            forget: async () => {
                await Promise.reject(kept);
            },
            home,
            state: join(home, '.local', 'state', 'spwn-next'),
            system: opened,
        }).run(background());

        // Then - it forgot once before it was refused its place, and a right kept refuses it before it makes anything
        expect([forgot, unplacedAfter?.mode.code, refused, readdirSync(home)]).toStrictEqual([
            1,
            unplaced.code,
            kept,
            [],
        ]);
    });

    test('the lock holds the pid of the engine once its socket is bound, and a second engine is told that pid', async () => {
        // Given - an engine started on the real system, then a second one on the same state
        const home = short();
        const state = join(home, '.local', 'state', 'spwn-next');
        const stream = holding();
        const first = new Process({
            calls: [status(state)],
            held: () => stream.hold,
            home,
            state,
            system: opened,
        });
        const running = first.run(background());
        await answered(first.socket());
        const marked = readFileSync(join(state, 'engine.lock'), 'utf8');
        const second = await new Process({ calls: [], home, state, system: opened }).run(
            background(),
        );
        await stream.end();
        await running;

        // Then - the lock holds the pid on one line, and the second engine's refusal ends with it
        expect([marked, second?.message]).toStrictEqual([
            `${String(process.pid)}\n`,
            `${held.code}: ${first.socket()}: pid ${String(process.pid)}`,
        ]);
    });

    test('a lock that held a longer pid reads as the new one alone once it is marked again', async () => {
        // Given - a lock marked with seven figures, let go, then taken and marked with two
        const g = await grounded();
        const before = await g.folder.lock('engine.lock');
        if ('release' in before) {
            await before.mark('1234567\n');
            await before.release();
        }
        const after = await g.folder.lock('engine.lock');
        if ('release' in after) {
            await after.mark('42\n');
        }
        const again = await g.folder.lock('engine.lock');
        const read = readFileSync(join(g.p.state, 'engine.lock'), 'utf8');
        if ('release' in after) {
            await after.release();
        }
        await g.folder.close();

        // Then - a second taker is told the holder is 42, and nothing of the longer pid is left in the file
        expect([again, read.trim(), read.length]).toStrictEqual([
            { busy: true, holder: '42' },
            '42',
            8,
        ]);
    });

    test('the socket is bound at its bare name in the folder of the state, its owner alone at mode 0600', async () => {
        // Given - an engine holding its folder, its socket bound
        const g = await grounded();
        const bound = await g.p.bound(g.folder);
        const stat = lstatSync(g.p.socket());
        if (!('refused' in bound)) {
            await unbound(g.folder, bound.listener, bound.made);
        }
        const after = lstatSync(g.p.socket(), { throwIfNoEntry: false });
        await g.folder.close();

        // Then - a socket of its own at 0600, removed once unbound
        expect([stat.isSocket(), (stat.mode % 0o1000).toString(8), stat.uid, after]).toStrictEqual([
            true,
            '600',
            process.getuid?.(),
            undefined,
        ]);
    });

    test('a socket at the name that is not the one bound is never removed when the engine lets its own go', async () => {
        // Given - the engine's socket bound, then taken away and another socket bound at its name
        const g = await grounded();
        const bound = await g.p.bound(g.folder);
        rmSync(g.p.socket());
        const other = Bun.listen({ socket: { data: () => undefined }, unix: g.p.socket() });
        const theirs = lstatSync(g.p.socket()).ino;
        let stopped = false;
        if (!('refused' in bound)) {
            await unbound(
                g.folder,
                {
                    stop: () => {
                        stopped = true;
                    },
                },
                bound.made,
            );
        }
        const after = lstatSync(g.p.socket(), { throwIfNoEntry: false })?.ino;
        other.stop(true);
        if (!('refused' in bound)) {
            bound.listener.stop();
        }
        await g.folder.close();

        // Then - its own listener was let go, and the other socket is still at the name
        expect([stopped, after]).toStrictEqual([true, theirs]);
    });

    test('a start the system refuses ends as a declared failure, with the system sentence, and binds nothing', async () => {
        // Given - an engine whose system refuses to open, as a door that does not load refuses it
        const home = short();
        const state = join(home, 's');
        const p = new Process({
            calls: [],
            home,
            state,
            system: {
                ...opened,
                opened: async () =>
                    await Promise.resolve({
                        refused: 'refused: the door of the system did not load',
                    }),
            },
        });
        const refused = await p.run(background());

        // Then - the start ends on engine.foreign, saying the system's words, and no socket is made
        expect([
            refused?.mode.code,
            refused?.message,
            lstatSync(p.socket(), { throwIfNoEntry: false }),
        ]).toStrictEqual([
            foreign.code,
            `${foreign.code}: ${state}: refused: the door of the system did not load`,
            undefined,
        ]);
    });

    test('a start with no state, or whose socket would pass the bytes of its path, is unplaced', async () => {
        // Given - an engine with no folder of state, and one whose socket's path is 104 bytes or more
        const long = `/tmp/${'x'.repeat(100)}`;
        const told = await Promise.all([
            new Process({ calls: [], home: '/tmp', state: '', system: opened }).run(background()),
            new Process({ calls: [], home: '/tmp', state: long, system: opened }).run(background()),
        ]);

        // Then - both are unplaced, and the second says how long its socket's path is
        expect(told.map((one) => one?.mode.code)).toStrictEqual([unplaced.code, unplaced.code]);
        expect(told[1]?.message).toBe(
            `${unplaced.code}: ${long}/engine.sock: ${String(long.length + 12)} bytes, and a socket's path holds fewer`,
        );
    });

    test('the engine opened on the real system answers its socket, refuses a second engine, and ends with its stream', async () => {
        // Given - an engine started on the system the program ships with, then a second one on the same state
        const home = short();
        const state = join(home, '.local', 'state', 'spwn-next');
        const stream = holding();
        const first = new Process({
            calls: [status(state)],
            held: () => stream.hold,
            home,
            state,
            system: opened,
        });
        const running = first.run(background());
        const read = await answered(first.socket());
        const second = await new Process({ calls: [], home, state, system: opened }).run(
            background(),
        );
        await stream.end();
        const ended = await running;

        // Then - the first answered on its socket, the second was refused by it, and the socket went with the first
        expect([
            read.startsWith('{"answer":{"open":true'),
            second?.mode.code,
            ended,
            lstatSync(first.socket(), { throwIfNoEntry: false }),
        ]).toStrictEqual([true, held.code, undefined, undefined]);
    });

    test('an engine that fails once it is held lets its stream go, and its watch of it ends', async () => {
        // Given - an engine whose clock fails the first time it is read, once its stream is held
        const home = short();
        const state = join(home, '.local', 'state', 'spwn-next');
        const stream = holding();
        let released = 0;
        const refused = new Error('the clock could not be read');
        const failing = new Process({
            calls: [],
            held: () => ({
                ended: stream.hold.ended,
                release: async () => {
                    released += 1;
                    await stream.end();
                },
            }),
            home,
            state,
            system: {
                ...opened,
                opened: async (at, from) => {
                    const real = await opened.opened(at, from);
                    if ('refused' in real) {
                        return real;
                    }
                    return {
                        local: {
                            ...real.local,
                            now: () => {
                                throw refused;
                            },
                        },
                    };
                },
            },
        });
        const failed = await failing.run(background()).catch((error: unknown) => error);

        // Then - the failure reaches the caller, after the stream it was held by was let go once
        expect([failed, released]).toStrictEqual([refused, 1]);
    });

    test('a second engine is refused while the first holds its place, even with the first socket moved aside', async () => {
        // Given - an engine that answers, its socket moved aside so nothing answers at its name, then a second engine
        const home = short();
        const state = join(home, '.local', 'state', 'spwn-next');
        const stream = holding();
        const first = new Process({
            calls: [status(state)],
            held: () => stream.hold,
            home,
            state,
            system: opened,
        });
        const running = first.run(background());
        const opening = await answered(first.socket());
        const aside = join(home, 'aside.sock');
        renameSync(first.socket(), aside);
        const second = await new Process({ calls: [], home, state, system: opened }).run(
            background(),
        );
        const still = await answered(aside);
        await stream.end();
        const ended = await running;

        // Then - the second was refused as held and bound nothing, and the first still answered and ended well
        expect([
            opening.startsWith('{"answer":{"open":true'),
            second?.mode.code,
            lstatSync(first.socket(), { throwIfNoEntry: false }),
            still.startsWith('{"answer":{"open":true'),
            ended,
        ]).toStrictEqual([true, held.code, undefined, true, undefined]);
    });
});
