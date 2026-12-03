import { compose } from '@spwn/core/engine/engine';
import { realKernel } from '@spwn/core/engine/system';
import type { Hold } from '@spwn/core/engine/system/contract';
import type { Handler } from '@spwn/core/kernel/call/call';
import { background } from '@spwn/core/kernel/confirmation/context';
import { chmodSync, lstatSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { Process } from '../engine.ts';
import { heldOnce, Life, lived } from '../life.ts';
import type { Senses } from '../life.ts';
import { asked, cleared, kept, real, short } from './__setup__/ground.ts';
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

        // Then - the act behind the restart was refused in the restart's words, and never ran
        expect([
            answers[1]?.includes('"pid":7'),
            answers[2]?.includes('engine.busy'),
            answers[2]?.includes('engine.restart holds the engine'),
            late,
        ]).toStrictEqual([true, true, true, 0]);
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
        life.end(true);

        // Then - a file is no socket left, and an end asked of no engine held is no end
        expect([there, life.asked(), life.held()]).toStrictEqual(['', false, false]);
    });
});
