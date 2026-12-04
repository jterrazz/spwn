import type { Hold, System } from '@spwn/core/engine/system/contract';
import { background } from '@spwn/core/kernel/confirmation/context';
import { lstatSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import type { Fields } from '../engine.ts';
import { Process } from '../engine.ts';
import { answered, endedWithin, entry } from './__setup__/entry.ts';
import { asked, cleared, kept, real, short } from './__setup__/ground.ts';
import { settled } from './__setup__/specimens.ts';

afterEach(() => {
    cleared();
});

type Signal = 'SIGINT' | 'SIGTERM';

// value: the grace a proof hands its engine, and the time past which a proof says the engine was held.
const grace = 100;
const heldPast = 3000;

// value: the real system, but for the signals its process is told, which the proof sends itself, and its end, which
// the proof counts and throws, as a proof's process is never ended.
function signalling(): {
    readonly exits: number[];
    readonly send: (signal: Signal) => void;
    readonly system: System;
} {
    const handlers = new Set<(signal: Signal) => void>();
    const exits: number[] = [];
    return {
        exits,
        send: (signal) => {
            for (const handler of handlers) {
                try {
                    handler(signal);
                } catch {
                    continue;
                }
            }
        },
        system: {
            ...real,
            opened: async (state, home) => {
                const opened = await real.opened(state, home);
                if ('refused' in opened) {
                    return opened;
                }
                return {
                    local: {
                        ...opened.local,
                        exit: (code: number): never => {
                            exits.push(code);
                            throw new Error('the process was asked to end', { cause: code });
                        },
                        signalled: (handler) => {
                            handlers.add(handler);
                            return () => {
                                handlers.delete(handler);
                            };
                        },
                    },
                };
            },
        },
    };
}

// value: an engine of the proof whose stream is never ended, the signals it is sent, and the ends it was asked.
function engine(fields: Partial<Fields>): {
    readonly exits: number[];
    readonly lines: () => string;
    readonly process: Process;
    readonly send: (signal: Signal) => void;
} {
    const home = short();
    const stream = Promise.withResolvers<undefined>();
    const hold: Hold = {
        ended: stream.promise,
        release: async () => {
            stream.resolve(undefined);
            await stream.promise;
        },
    };
    const log = kept();
    const told = signalling();
    return {
        exits: told.exits,
        lines: log.lines,
        process: new Process({
            calls: [],
            grace,
            held: () => hold,
            home,
            log,
            state: join(home, '.local', 'state', 'spwn-next'),
            system: told.system,
            ...fields,
        }),
        send: told.send,
    };
}

async function begun(path: string): Promise<void> {
    for (let tries = 0; tries < 100; tries += 1) {
        if (lstatSync(path, { throwIfNoEntry: false }) !== undefined) {
            await settled(asked(path, '{"call":"engine.status","input":{}}'));
            return;
        }
        await Bun.sleep(20);
    }
}

async function late(): Promise<string> {
    await Bun.sleep(heldPast);
    return 'held';
}

async function endedOr(running: Promise<unknown>): Promise<unknown> {
    return await Promise.race([running, late()]);
}

describe('signalled', () => {
    test.each(['SIGTERM', 'SIGINT'] as const)(
        'an engine sent %s lets its parts go within its grace before it ends, as the end of its stream does',
        async (signal) => {
            // Given - an engine whose parts take a moment to let go, answering, its stream still held
            const seen: string[] = [];
            const one = engine({
                end: async () => {
                    await Bun.sleep(20);
                    seen.push('let go');
                },
            });
            const running = one.process.run(background());
            await begun(one.process.socket());

            // When - it is sent the signal
            one.send(signal);
            const ended = await endedOr(running);

            // Then - its parts let go once, its run answered, its socket gone, its log closed, and no end asked
            expect([
                seen,
                ended,
                lstatSync(one.process.socket(), { throwIfNoEntry: false }),
                one.lines().includes('\tengine\tclosed\n'),
                one.exits,
            ]).toStrictEqual([['let go'], undefined, undefined, true, []]);
        },
    );

    test.each(['SIGTERM', 'SIGINT'] as const)(
        'parts that never let go hold an engine sent %s no longer than its grace, and the log says so',
        async (signal) => {
            // Given - an engine whose parts never let go, answering
            const one = engine({
                end: async () => {
                    await Promise.withResolvers<undefined>().promise;
                },
            });
            const running = one.process.run(background());
            await begun(one.process.socket());

            // When - it is sent the signal
            one.send(signal);
            const ended = await endedOr(running);

            // Then - the run answered, and the log says the parts did not let go
            expect([
                ended,
                one.lines().includes('\tengine\tthe parts did not let go within 100 ms\n'),
                one.exits,
            ]).toStrictEqual([undefined, true, []]);
        },
    );

    test('an end that a signal asked and that is held past its bound ends the process', async () => {
        // Given - an engine whose stream is never let go, answering, sent SIGTERM
        const held: Hold = {
            ended: Promise.withResolvers<undefined>().promise,
            release: async () => {
                await Promise.withResolvers<undefined>().promise;
            },
        };
        const one = engine({ held: () => held });
        void settled(one.process.run(background()));
        await begun(one.process.socket());
        one.send('SIGTERM');
        await Bun.sleep(50);
        const first = [...one.exits];

        // When - its end is held past four graces
        await Bun.sleep(1000);

        // Then - no end was asked at once, and the process was asked to end with 0 once the bound passed
        expect([first, one.exits]).toStrictEqual([[], [0]]);
    });

    test('a second signal while the parts let go ends the process at once', async () => {
        // Given - an engine whose parts let go slowly, sent SIGTERM once
        const one = engine({
            end: async () => {
                await Bun.sleep(1000);
            },
            grace: 5000,
        });
        const running = one.process.run(background());
        await begun(one.process.socket());
        one.send('SIGTERM');
        await Bun.sleep(50);
        const first = [...one.exits];

        // When - it is sent SIGINT while its parts still let go
        one.send('SIGINT');
        const second = [...one.exits];
        await settled(running);

        // Then - the first signal asked no end, the second asked the process to end with 0
        expect([first, second]).toStrictEqual([[], [0]]);
    });

    // invariant: SMOKE-REAL's F2 (plan amendment 108 (d)): an engine whose stdin is a named pipe ends once the one
    // process that held its other end is gone, as the oracle's does (`__legacy__/go/app/engine/engine.go:110`).
    test('an engine held by a named pipe ends within its grace once the process that held the pipe is killed', async () => {
        // Given - a named pipe held open by a process, and the engine started reading it
        const home = realpathSync(mkdtempSync('/tmp/c'));
        const pipe = join(home, 'held');
        Bun.spawnSync(['mkfifo', pipe]);
        const holder = Bun.spawn(['/bin/sh', '-c', 'exec sleep 600 > "$0"', pipe], {
            stdin: 'ignore',
        });
        const piped = Bun.spawn(
            ['/bin/sh', '-c', 'exec "$0" "$1" < "$2"', process.execPath, entry, pipe],
            { env: { HOME: home }, stderr: 'ignore', stdin: 'ignore', stdout: 'ignore' },
        );
        const said = await answered(home);

        // When - the process that held the pipe is killed
        holder.kill('SIGKILL');
        await holder.exited;
        const ended = await endedWithin(piped);
        rmSync(home, { force: true, recursive: true });

        // Then - the engine answered, then ended well within the grace
        expect([said.exit, ended]).toStrictEqual([0, 0]);
    }, 15_000);
});
