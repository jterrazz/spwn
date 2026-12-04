import { compose } from '@spwn/core/engine/engine';
import { realKernel } from '@spwn/core/engine/system';
import type { Hold, Stat } from '@spwn/core/engine/system/contract';
import type { Handler } from '@spwn/core/kernel/call/call';
import { background } from '@spwn/core/kernel/confirmation/context';
import { chmodSync, lstatSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { Process } from '../engine.ts';
import { One } from '../guarded.ts';
import { commandLine, heldOnce, Life, lived } from '../life.ts';
import type { Senses } from '../life.ts';
import { asked, cleared, grounded, kept, real, short } from './__setup__/ground.ts';
import { act } from './__setup__/specimens.ts';

afterEach(() => {
    cleared();
});

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

function senses(executable: string): Senses {
    return { dial: kernel.dial, executable, lstat: kernel.boot.lstat, stat: kernel.boot.stat };
}

// value: the calls of the engine's own life as the engine composes them, bound to the process handed.
function lifeCalls(life: Life): readonly Handler[] {
    return compose({
        log: life.log(),
        process: life,
        started: { pid: 7, since: '', socket: '' },
    }).calls.filter((handler) =>
        ['engine.quit', 'engine.restart', 'engine.status'].includes(handler.meta().name),
    );
}

// value: an engine of the proof on the real system, run again in this process for as long as it restarts, each run
// counted, with its life, its log and the stream it is held by.
function engine(extra: readonly Handler[]): {
    readonly end: () => void;
    readonly lines: () => string;
    readonly runs: () => number;
    readonly running: Promise<unknown>;
    readonly socket: string;
} {
    const home = short();
    const state = join(home, '.local', 'state', 'spwn-next');
    const stream = Promise.withResolvers<undefined>();
    const hold: Hold = {
        ended: stream.promise,
        release: async () => {
            await Promise.resolve();
        },
    };
    const held = heldOnce(() => hold);
    const life = new Life({
        foreign: async () => await Promise.resolve(''),
        senses: senses(''),
        state,
    });
    const log = kept();
    let runs = 0;
    const process = new Process({
        calls: [],
        grace: 100,
        held,
        home,
        life,
        log,
        state,
        system: real,
    });
    const running = lived(life, async () => {
        runs += 1;
        return await process.with({ calls: [...lifeCalls(life), ...extra] }).run(background());
    });
    return {
        end: () => {
            stream.resolve(undefined);
        },
        lines: log.lines,
        runs: () => runs,
        running,
        socket: process.socket(),
    };
}

async function bound(path: string): Promise<void> {
    for (
        let tries = 0;
        tries < 200 && lstatSync(path, { throwIfNoEntry: false }) === undefined;
        tries += 1
    ) {
        await Bun.sleep(10);
    }
}

async function ask(path: string, call: string, confirmed = false): Promise<string> {
    await bound(path);
    return await asked(path, JSON.stringify({ call, confirmed, input: {} }));
}

describe('life', () => {
    test('a quit ends the run once it answered, and the log says the engine quit', async () => {
        // Given - an engine held open
        const one = engine([]);

        // When - it is asked to quit
        const answered = await ask(one.socket, 'engine.quit', true);
        const ended = await one.running;

        // Then - the quit answered, the run ended on nothing, once, its socket gone, and the log closed with quit
        expect([
            answered.includes('"stopped":[]'),
            ended,
            one.runs(),
            lstatSync(one.socket, { throwIfNoEntry: false }),
            one.lines().endsWith('\tengine\tquit\n'),
        ]).toStrictEqual([true, undefined, 1, undefined, true]);
    });

    test('a restart starts the engine again in the same process, on the same socket, held by the same stream', async () => {
        // Given - an engine held open
        const one = engine([]);

        // When - it is asked to restart, then its status on the run that started again, then its stream ends
        const restarted = await ask(one.socket, 'engine.restart');
        let status = '';
        for (let tries = 0; tries < 50 && !status.includes('"open":true'); tries += 1) {
            await Bun.sleep(20);
            status = await ask(one.socket, 'engine.status').catch(() => '');
        }
        one.end();
        const ended = await one.running;

        // Then - the pid, a second run that answered, and the log said it restarted then opened again
        expect([
            restarted.includes('"pid":7'),
            status.includes('"open":true'),
            one.runs(),
            ended,
            /\tengine\trestarting, pid \d+\n.*\tengine\topened, pid \d+\n/su.test(one.lines()),
            one.lines().endsWith('\tengine\tclosed\n'),
        ]).toStrictEqual([true, true, 2, undefined, true, true]);
    });

    test('a call asked behind a restart is refused engine.busy, and runs in neither run: no two acts ever interleave', async () => {
        // Given - an engine whose first act waits on a gate, then a restart and a second act asked behind it
        const gate = Promise.withResolvers<undefined>();
        let late = 0;
        const one = engine([
            act('first', async () => {
                await gate.promise;
            }),
            act('late', async () => {
                late += 1;
                await Promise.resolve();
            }),
        ]);
        const first = ask(one.socket, 'specimen.first', true);
        await Bun.sleep(50);
        const restarted = ask(one.socket, 'engine.restart');
        await Bun.sleep(50);
        const after = ask(one.socket, 'specimen.late', true);
        await Bun.sleep(50);

        // When - the first act ends
        gate.resolve(undefined);
        const answers = await Promise.all([first, restarted, after]);
        one.end();
        await one.running;

        // Then - the act behind the restart was refused in the restart's words, which say no wait, and never ran
        expect([
            answers[1]?.includes('"pid":7'),
            answers[2]?.includes('engine.busy'),
            answers[2]?.includes('engine.restart holds the engine'),
            answers[2]?.includes('waited'),
            late,
        ]).toStrictEqual([true, true, true, false, 0]);
    });

    test('a call asked behind a quit is refused engine.busy in the words of the quit, and never runs after the quit answered', async () => {
        // Given - an engine whose first act waits on a gate, then a quit and a second act asked behind it
        const gate = Promise.withResolvers<undefined>();
        let late = 0;
        const one = engine([
            act('first', async () => {
                await gate.promise;
            }),
            act('late', async () => {
                late += 1;
                await Promise.resolve();
            }),
        ]);
        const first = ask(one.socket, 'specimen.first', true);
        await Bun.sleep(50);
        const quitting = ask(one.socket, 'engine.quit', true);
        await Bun.sleep(50);
        const after = ask(one.socket, 'specimen.late', true);
        await Bun.sleep(50);

        // When - the first act ends
        gate.resolve(undefined);
        const answers = await Promise.all([first, quitting, after]);
        await one.running;

        // Then - the quit answered, the act behind it was refused in the quit's words and never ran, and the run quit once
        expect([
            answers[1]?.includes('"stopped":[]'),
            answers[2]?.includes('engine.busy'),
            answers[2]?.includes('engine.quit holds the engine'),
            late,
            one.runs(),
            one.lines().endsWith('\tengine\tquit\n'),
        ]).toStrictEqual([true, true, true, 0, 1, true]);
    });

    test('a restart asked behind a quit is refused engine.busy, never answered with a pid, and the engine quits', async () => {
        // Given - an engine whose first act waits on a gate, then a quit and a restart asked behind it
        const gate = Promise.withResolvers<undefined>();
        const one = engine([
            act('first', async () => {
                await gate.promise;
            }),
        ]);
        const first = ask(one.socket, 'specimen.first', true);
        await Bun.sleep(50);
        const quitting = ask(one.socket, 'engine.quit', true);
        await Bun.sleep(50);
        const restarting = ask(one.socket, 'engine.restart');
        await Bun.sleep(50);

        // When - the first act ends
        gate.resolve(undefined);
        const answers = await Promise.all([first, quitting, restarting]);
        await one.running;

        // Then - the restart was refused with no pid, and the one run quit
        expect([
            answers[2]?.includes('engine.busy'),
            answers[2]?.includes('"pid"'),
            one.runs(),
            one.lines().endsWith('\tengine\tquit\n'),
        ]).toStrictEqual([true, false, 1, true]);
    });

    test('the first end asked of an engine held is the one kept: a later one is told it was not, and the turn is closed in the words of the first', async () => {
        // Given - an engine held, its turn handed
        const ground = await grounded();
        const life = new Life({
            foreign: async () => await Promise.resolve(''),
            senses: senses(''),
            state: ground.p.state,
        });
        const turn = new One();
        life.hold({ ask: () => {}, folder: ground.folder, one: turn, wait: ground.local.wait });

        // When - a quit is asked, then a restart, then a call asks for the turn
        const ends = [life.end(false), life.end(true)];
        const refused = await turn
            .alone(async () => await Promise.resolve('ran'))
            .catch((error: unknown) => (error instanceof Error ? error.message : ''));

        // Then - the quit kept, the restart not, the end a quit, and the call refused in the quit's words
        expect([
            ends,
            life.again(),
            refused.startsWith('engine.busy: engine.quit holds the engine'),
        ]).toStrictEqual([[true, false], false, true]);
    });

    test('the stream the process is held by is taken once for every run, and ends every hold when it ends', async () => {
        // Given - a stream counted each time it is taken
        const stream = Promise.withResolvers<undefined>();
        let taken = 0;
        const held = heldOnce(() => {
            taken += 1;
            return {
                ended: stream.promise,
                release: async () => {
                    await Promise.resolve();
                },
            };
        });

        // When - two runs each take a hold, the first lets its own go, then the stream ends
        const first = held();
        await first.release();
        const second = held();
        stream.resolve(undefined);
        await second.ended;

        // Then - the stream was taken once
        expect(taken).toBe(1);
    });

    test('a socket is left when one stands at the place and no engine answers on it, and not when one answers', async () => {
        // Given - a socket at the place, dialled by an engine that answers, then by none
        const stood: Stat = {
            dev: 1n,
            ino: 1n,
            kind: 'socket',
            mode: 0o600,
            nlink: 1,
            size: 0,
            uid: 0,
        };
        const socketThere = async (): Promise<{ readonly value: Stat }> =>
            await Promise.resolve({ value: stood });
        const lifeOf = (answers: boolean): Life =>
            new Life({
                foreign: async () => await Promise.resolve(''),
                senses: {
                    dial: async () =>
                        await Promise.resolve(
                            answers ? { value: { end: () => {} } } : { errno: 111 },
                        ),
                    executable: '',
                    lstat: socketThere,
                    stat: socketThere,
                },
                state: '/state',
            });

        // When - each is asked for the socket left
        const left = await Promise.all([lifeOf(true).stale(), lifeOf(false).stale()]);

        // Then - none while an engine answers, the socket's path while none does
        expect(left).toStrictEqual(['', '/state/engine.sock']);
    });

    test('the program first on the PATH is the first file someone may run, a folder that is no absolute path skipped, and own when it is this one', async () => {
        // Given - a relative folder, a folder whose file may not be run, then two that hold one that may
        const home = short();
        const folders = ['none', 'mute', 'one', 'two'].map((name) => join(home, name));
        for (const folder of folders) {
            mkdirSync(folder);
            writeFileSync(join(folder, 'spwn-next'), '');
        }
        for (const folder of folders.slice(2)) {
            chmodSync(join(folder, 'spwn-next'), 0o755);
        }
        const search = ['none', ...folders.slice(1)];
        const life = (executable: string): Life =>
            new Life({
                foreign: async () => await Promise.resolve(''),
                senses: senses(executable),
                state: home,
            });

        // When - it is looked for as another program, as the second, and as the first
        const found = await Promise.all([
            life('/bin/sh').first('spwn-next', search),
            life(join(folders[3] ?? '', 'spwn-next')).first('spwn-next', search),
            life(join(folders[2] ?? '', 'spwn-next')).first('spwn-next', search),
            life('/bin/sh').first('spwn-next', ['none']),
        ]);

        // Then - the third folder's each time, this program's own only when it runs from it, and none in a relative one
        expect(found).toStrictEqual([
            { own: false, path: join(folders[2] ?? '', 'spwn-next') },
            { own: false, path: join(folders[2] ?? '', 'spwn-next') },
            { own: true, path: join(folders[2] ?? '', 'spwn-next') },
            { own: false, path: '' },
        ]);
    });

    test('the command line installed beside the engine is its own as the engine is, and another file of the same name first on the PATH is not', async () => {
        // Given - an install of the engine and of the command line beside it, a link to the command line, and a copy of it
        const home = short();
        const install = join(home, 'install');
        mkdirSync(install);
        for (const name of ['engine', commandLine]) {
            writeFileSync(join(install, name), '#!/bin/sh\n');
            chmodSync(join(install, name), 0o755);
        }
        const [linked, copied, elsewhere] = ['linked', 'copied', 'elsewhere'].map((name) =>
            join(home, name),
        );
        for (const folder of [linked, copied, elsewhere]) {
            mkdirSync(folder ?? '');
        }
        symlinkSync(join(install, commandLine), join(linked ?? '', 'spwn-next'));
        writeFileSync(join(copied ?? '', 'spwn-next'), '#!/bin/sh\n');
        chmodSync(join(copied ?? '', 'spwn-next'), 0o755);
        writeFileSync(join(elsewhere ?? '', commandLine), '#!/bin/sh\n');
        chmodSync(join(elsewhere ?? '', commandLine), 0o755);
        const life = (executable: string): Life =>
            new Life({
                foreign: async () => await Promise.resolve(''),
                senses: senses(executable),
                state: home,
            });

        // When - the engine of the install looks for its name through the link, then through the copy, and an engine
        // run from elsewhere looks through the link
        const found = await Promise.all([
            life(join(install, 'engine')).first('spwn-next', [linked ?? '']),
            life(join(install, 'engine')).first('spwn-next', [copied ?? '', linked ?? '']),
            life(join(elsewhere ?? '', 'engine')).first('spwn-next', [linked ?? '']),
        ]);

        // Then - the command line of its install is its own, the copy is named as another, and another install's is not
        expect(found).toStrictEqual([
            { own: true, path: join(linked ?? '', 'spwn-next') },
            { own: false, path: join(copied ?? '', 'spwn-next') },
            { own: false, path: join(linked ?? '', 'spwn-next') },
        ]);
    });

    test('a socket is left only when one stands at its place and nothing answers on it, and an engine nothing holds answers no end', async () => {
        // Given - a folder of state with a file where the socket goes, then nothing there
        const home = short();
        writeFileSync(join(home, 'engine.sock'), '');
        const life = new Life({
            foreign: async () => await Promise.resolve(''),
            senses: senses(''),
            state: home,
        });
        const there = await life.stale();
        const ended = life.end(true);

        // Then - a file is no socket left, and an end asked of no engine held is no end, and is told it was not kept
        expect([there, ended, life.asked(), life.held()]).toStrictEqual(['', false, false, false]);
    });
});
