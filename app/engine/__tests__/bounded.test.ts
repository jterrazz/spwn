import type { Hold, System } from '@spwn/core/engine/system/contract';
import type { Handler } from '@spwn/core/kernel/call/call';
import { given } from '@spwn/core/kernel/confirmation/confirmation';
import { background, counted } from '@spwn/core/kernel/confirmation/context';
import { lstatSync } from 'node:fs';
import { join } from 'node:path';

import { agentSocket } from '../agent.ts';
import { within } from '../bounded.ts';
import type { Fields } from '../engine.ts';
import { Process } from '../engine.ts';
import { guarded, One } from '../guarded.ts';
import { asked, cleared, kept, real, short } from './__setup__/ground.ts';
import { act, change, read, settled, watch } from './__setup__/specimens.ts';

afterEach(() => {
    cleared();
});

// value: what never ends, whatever ends around it.
const never = Promise.withResolvers<undefined>().promise;

// value: the grace a proof hands its engine, and the time past which a proof says the engine was held.
const grace = 100;
const heldPast = 3000;

// value: an engine of the proof on the real system, the stream it is held by, and what its log said.
function engine(fields: Partial<Fields>): {
    readonly end: () => void;
    readonly lines: () => string;
    readonly process: Process;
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
    return {
        end: () => {
            stream.resolve(undefined);
        },
        lines: log.lines,
        process: new Process({
            calls: [],
            grace,
            held: () => hold,
            home,
            log,
            state: join(home, '.local', 'state', 'spwn-next'),
            system: real,
            ...fields,
        }),
    };
}

// value: the line asked of a socket once something listens there, its answer never awaited.
async function begun(path: string, line: string): Promise<void> {
    for (let tries = 0; tries < 100; tries += 1) {
        if (lstatSync(path, { throwIfNoEntry: false }) !== undefined) {
            void settled(asked(path, line));
            await Bun.sleep(50);
            return;
        }
        await Bun.sleep(20);
    }
}

// value: how a run ended: what it answered, or `held` when it had not ended once the proof stopped waiting.
async function late(): Promise<string> {
    await Bun.sleep(heldPast);
    return 'held';
}

async function endedOr(running: Promise<unknown>): Promise<unknown> {
    return await Promise.race([running, late()]);
}

const unexpectedTimer = async () => await Promise.reject(new Error('unexpected timer'));

const stuck = (name: string): Handler =>
    act(name, async () => {
        await never;
    });

async function deaf(): Promise<void> {
    await never;
}

// value: the real system, but for its wait, which passes no longer than `most` milliseconds whatever it is asked: a
// bound of a minute is then reached within a proof, and still read as a minute by what waited it.
function hurried(most: number): System {
    return {
        ...real,
        opened: async (state, home) => {
            const told = await real.opened(state, home);
            if ('refused' in told) {
                return told;
            }
            const { wait } = told.local;
            return {
                ...told,
                local: {
                    ...told.local,
                    wait: async (ms, cancelled) => {
                        await wait(Math.min(ms, most), cancelled);
                    },
                },
            };
        },
    };
}

describe('bounded', () => {
    test('a stalled read is cancelled and answers with a repair without waiting for shutdown', async () => {
        // Given - a read that ignores cancellation, on a clock that shortens the wait
        let signal: AbortSignal | undefined;
        const stalled: Handler = {
            ...read('stalled', deaf),
            invoke: async (context) => {
                ({ signal } = context);
                await never;
            },
        };
        const one = engine({ calls: [stalled], system: hurried(100) });
        const running = one.process.run(background());
        await begun(one.process.socket(), '');
        const answer = await Promise.race([
            asked(one.process.socket(), '{"call":"specimen.stalled","input":{}}'),
            late(),
        ]);
        const cancelled = signal?.aborted;
        one.end();
        await endedOr(running);

        // Then - the caller has a failure and can retry
        expect(answer).toContain('"code":"engine.read-timeout"');
        expect(answer).toContain('"repair":"try the read again');
        expect(cancelled).toBe(true);
    });

    test('a read that waited on a machine says which one and what it had not answered', async () => {
        // Given - a read whose machine answered one command and not the next
        const waiting: Handler = {
            ...read('waiting', deaf),
            invoke: async (context) => {
                await counted(context, 'dev', ['uname', '-s'], async () => await Promise.resolve());
                await counted(context, 'dev', ['/usr/bin/apt-get', 'update'], async () => {
                    await never;
                });
            },
        };
        const [bounded] = guarded(new One(), background(), {
            calls: [waiting],
            read: { grace: 30_000, wait: async () => await Bun.sleep(20) },
            log: kept(),
            now: () => 0,
        });

        // Then - refused by name, with the program and none of its words
        await expect(bounded?.invoke(background(), '{}', () => undefined)).rejects.toThrow(
            'specimen.waiting after 30000 ms: dev had answered 1 command, and not `apt-get` yet',
        );
    });

    test('a watch can keep answering without starting a read timer', async () => {
        // Given - a watch and an immediate deadline for ordinary reads
        const seen: unknown[] = [];
        const changes = watch('changes', async (_context, each) => {
            each({ count: 1 });
            await Promise.resolve();
            each({ count: 2 });
        });
        const [watching] = guarded(new One(), background(), {
            calls: [changes],
            read: { grace: 0, wait: unexpectedTimer },
            log: kept(),
            now: () => 0,
        });
        await watching?.invoke(background(), '{}', (document) => {
            seen.push(document);
        });

        // Then - the watch reaches its own end
        expect(seen).toStrictEqual([{ count: 1 }, { count: 2 }]);
    });

    test('work is waited for to its end with no bound, and no longer than the grace with one, whose wait is let go once the work ended', async () => {
        // Given - a wait that says when it was let go, work that ends, and work that never does
        const waits: boolean[] = [];
        const bound = {
            grace: 20,
            wait: async (ms: number, cancelled?: AbortSignal): Promise<void> => {
                await Bun.sleep(ms);
                waits.push(cancelled?.aborted ?? false);
            },
        };
        const unbounded = await within(Promise.resolve(), undefined);
        const inTime = await within(Promise.resolve(), bound);
        const over = await within(never, bound);
        await Bun.sleep(40);

        // Then - the work that ended was in time and its wait was let go, the other was not and its wait ran whole
        expect([unbounded, inTime, over, waits]).toStrictEqual([true, true, false, [true, false]]);
    });

    test('the parts let go once the engine took its last call, and the run waits for them before it answers', async () => {
        // Given - an engine whose parts take a moment to let go, then say so, then its stream ended
        const seen: string[] = [];
        const one = engine({
            end: async () => {
                await Bun.sleep(20);
                seen.push('let go');
            },
        });
        const running = one.process.run(background());
        await begun(one.process.socket(), '{"call":"engine.status","input":{}}');
        one.end();
        seen.push(String(await endedOr(running)));

        // Then - the parts let go once, before the run answered
        expect(seen).toStrictEqual(['let go', 'undefined']);
    });

    test('parts that never let go hold the engine no longer than its grace, and the log says so', async () => {
        // Given - an engine whose parts never let go, then its stream ended
        const one = engine({ end: deaf });
        const running = one.process.run(background());
        await begun(one.process.socket(), '{"call":"engine.status","input":{}}');
        one.end();
        const ended = await endedOr(running);

        // Then - the run ended on nothing, its socket gone, and the log says the parts did not let go
        expect([
            ended,
            lstatSync(one.process.socket(), { throwIfNoEntry: false }),
            one.lines().includes('\tengine\tthe parts did not let go within 100 ms\n'),
        ]).toStrictEqual([undefined, undefined, true]);
    });

    test('parts whose letting go fails are waited for no longer, the log says nothing of them, and the engine lets go of its place', async () => {
        // Given - an engine whose parts fail as they let go, then its stream ended
        const one = engine({
            end: async () => {
                await Promise.resolve();
                throw new Error('a part failed to let go');
            },
        });
        const running = one.process.run(background());
        await begun(one.process.socket(), '{"call":"engine.status","input":{}}');
        one.end();
        const ended = await settled(endedOr(running));

        // Then - the run ended on nothing, its socket gone, and no line says the parts were late
        expect([
            ended,
            lstatSync(one.process.socket(), { throwIfNoEntry: false }),
            one.lines().includes('the parts did not let go'),
        ]).toStrictEqual([undefined, undefined, false]);
    });

    test('an act asked while an act holds the engine waits a minute for its turn, whatever grace the engine ends within', async () => {
        // Given - an engine of a 100 ms grace whose wait passes 200 ms at most, holding one act that never ends
        const one = engine({
            calls: [
                stuck('stuck'),
                change('specimen.after', async () => await Promise.resolve({ ran: true })),
            ],
            system: hurried(200),
        });
        const running = one.process.run(background());
        await begun(one.process.socket(), '{"call":"specimen.stuck","input":{},"confirmed":true}');

        // When - an act is asked behind it
        const answer = await Promise.race([
            asked(one.process.socket(), '{"call":"specimen.after","input":{}}'),
            late(),
        ]);
        one.end();
        await endedOr(running);

        // Then - refused busy by the act that holds the engine, once it waited the minute of a turn, never the grace
        expect([
            answer.startsWith('{"failure":') && answer.includes('engine.busy'),
            answer.includes('specimen.stuck holds the engine since'),
            answer.includes('and this call waited 60000 ms for it'),
        ]).toStrictEqual([true, true, true]);
    });

    test('a read asked on the socket while an act holds the engine answers at once, whatever the bound of the turn', async () => {
        // Given - an engine whose turn is bounded by the 200 ms its wait passes at most, holding one act that never ends
        const one = engine({
            calls: [
                stuck('stuck'),
                read('list', async () => await Promise.resolve({ listed: true })),
            ],
            system: hurried(200),
        });
        const running = one.process.run(background());
        await begun(one.process.socket(), '{"call":"specimen.stuck","input":{},"confirmed":true}');

        // When - a read is asked behind it, and timed to its answer
        const asking = Bun.nanoseconds();
        const answer = await Promise.race([
            asked(one.process.socket(), '{"call":"specimen.list","input":{}}'),
            late(),
        ]);
        const quick = Bun.nanoseconds() - asking < 200_000_000;
        one.end();
        await endedOr(running);

        // Then - it answered its document within 200 ms, never refused busy
        expect([
            answer.includes('"listed":true'),
            answer.includes('engine.busy'),
            quick,
        ]).toStrictEqual([true, false, true]);
    });

    test('an act that never ends holds the engine no longer than its grace once its stream ended, and the log counts it', async () => {
        // Given - an engine whose one act never ends, asked on its socket, then its stream ended
        const one = engine({ calls: [stuck('stuck')] });
        const running = one.process.run(background());
        await begun(one.process.socket(), '{"call":"specimen.stuck","input":{},"confirmed":true}');
        one.end();
        const ended = await endedOr(running);

        // Then - the run ended on nothing, its socket gone, and the log says one call had not ended
        expect([
            ended,
            lstatSync(one.process.socket(), { throwIfNoEntry: false }),
            one.lines().includes('\tengine\t1 call had not ended within 100 ms of the end\n'),
        ]).toStrictEqual([undefined, undefined, true]);
    });

    test('an act asked of the engine whose journal never answers is answered once the engine grace has passed', async () => {
        // Given - an engine whose journal never answers, and one act that ends at once
        const quick = act('quick', async () => {
            await Promise.resolve();
        });
        const one = engine({ calls: [quick], keep: deaf });
        const running = one.process.run(background());
        await begun(one.process.socket(), '');

        // When - the act is asked on its socket
        const answer = await Promise.race([
            asked(one.process.socket(), '{"call":"specimen.quick","input":{},"confirmed":true}'),
            late(),
        ]);
        one.end();
        await endedOr(running);

        // Then - it was answered, and the log says its line was not kept within the engine's grace
        expect([
            answer === 'held',
            one
                .lines()
                .includes('quick ended, and its line of the journal was not kept within 100 ms'),
        ]).toStrictEqual([false, true]);
    });

    test('a watch that never hears its end holds the engine no longer than its grace', async () => {
        // Given - an engine whose one watch ignores the end of its context, asked on its socket, then its stream ended
        const one = engine({ calls: [watch('deaf', deaf)] });
        const running = one.process.run(background());
        await begun(one.process.socket(), '{"call":"specimen.deaf","input":{}}');
        one.end();
        const ended = await endedOr(running);

        // Then - the run ended on nothing
        expect(ended).toBeUndefined();
    });

    test('an agent of ssh that never ends a connection holds the engine no longer than its grace', async () => {
        // Given - an engine whose agent never ends the connection it serves, then its stream ended
        const one = engine({ agent: deaf });
        const running = one.process.run(background());
        await begun(join(one.process.state, agentSocket), '');
        one.end();
        const ended = await endedOr(running);

        // Then - the run ended on nothing, and the agent's socket is gone
        expect([
            ended,
            lstatSync(join(one.process.state, agentSocket), { throwIfNoEntry: false }),
        ]).toStrictEqual([undefined, undefined]);
    });

    test('an act whose journal never answers is answered once its grace has passed, and the log says its line was not kept', async () => {
        // Given - the guarded calls handed a grace, a journal that never answers, and an act
        const log = kept();
        const [acting, reading] = guarded(new One(), background(), {
            bound: {
                grace,
                wait: async (ms) => {
                    await Bun.sleep(ms);
                },
            },
            calls: [
                act('quick', async () => await Promise.resolve({ quick: true })),
                change('specimen.read', async () => await Promise.resolve({ read: true })),
            ],
            keep: deaf,
            log,
            now: () => 0,
        });
        const yes = given(background());
        const asking = settled(acting?.invoke(yes, '{}'));
        const answered = await endedOr(asking);
        const after = await reading?.invoke(background(), '{}');

        // Then - the act answered as it ended, a later call answered, and the log names each call and the act's journal line
        expect([answered, after, log.lines()]).toStrictEqual([
            { quick: true },
            { read: true },
            '1970-01-01T00:00:00Z\tspecimen\tspecimen.quick answered in 0 ms\n1970-01-01T00:00:00Z\tspecimen\tspecimen.quick ended, and its line of the journal was not kept within 100 ms\n1970-01-01T00:00:00Z\tspecimen\tspecimen.read answered in 0 ms\n',
        ]);
    });
});
