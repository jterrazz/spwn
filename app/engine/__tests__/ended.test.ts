import { compose } from '@spwn/core/engine/engine';
import type { Handler } from '@spwn/core/kernel/call/call';
import { serve as answer } from '@spwn/core/kernel/command/wire';
import { given } from '@spwn/core/kernel/confirmation/confirmation';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';
import { from } from '@spwn/core/kernel/failure/mode';
import { join } from 'node:path';

import { Process } from '../engine.ts';
import { handed } from '../opening.ts';
import { guarded, One } from '../serve.ts';
import { asked, cleared, kept, real, short } from './__setup__/ground.ts';
import { act, joined, read, stalled, watch } from './__setup__/specimens.ts';

afterEach(() => {
    cleared();
});

// value: what the engine was handed of one act that ended.
type Handed = { readonly name: string; readonly took: number; readonly code: string };

function handedOf(name: string, took: number, error: unknown): Handed {
    return { code: error === undefined ? '' : from(error).mode.code, name, took };
}

// value: a turn of the engine a proof holds until it lets it go.
function holder(): { readonly call: Handler; readonly free: () => void; readonly running: Promise<void> } {
    const freed = Promise.withResolvers<undefined>();
    const began = Promise.withResolvers<undefined>();
    return {
        call: read('hold', async () => {
            began.resolve(undefined);
            await freed.promise;
            return {};
        }),
        free: () => {
            freed.resolve(undefined);
        },
        running: began.promise,
    };
}

const never = new Promise<never>(() => undefined);

describe('ended', () => {
    test('testEveryActThatEndedIsHandedWithTheTimeItRanAlone', async () => {
        // Given - a call that holds the engine while the clock runs 70 s, an act that waits for it then runs 50 s and
        // fails, and a read that asks no word
        const one = new One();
        let at = Date.parse('2026-11-30T09:00:00Z');
        let waiting = 0;
        const clock = (): number => {
            if (!one.held()) {
                waiting += 1;
            }
            return at;
        };
        const hold = holder();
        const got: Handed[] = [];
        const handlers = guarded(one, background(), {
            calls: [
                hold.call,
                act(
                    'slow',
                    async () => {
                        at += 50_000;
                        return await Promise.reject(stalled.of(''));
                    },
                    [stalled],
                ),
                read('read', async () => await Promise.resolve({})),
            ],
            clock,
            ended: (name, took, error) => {
                got.push(handedOf(name, took, error));
            },
            log: kept(),
            now: () => 0,
        });
        const [held, slow, reads] = handlers;
        const holding = held?.invoke(background(), '{}');
        await hold.running;
        const acting = slow?.invoke(given(background()), '{}').catch(() => undefined);
        at += 70_000;
        hold.free();
        await holding;
        await acting;
        await reads?.invoke(background(), '{}');

        // Then - the act alone is handed, after the 50 s it ran alone, on its failure, and the clock was never read
        // while it waited for the engine
        expect([got, waiting]).toStrictEqual([
            [{ code: stalled.code, name: 'specimen.slow', took: 50_000 }],
            0,
        ]);
    });

    test('a watch answers beside a call that holds the engine, and ends when the engine ends', async () => {
        // Given - a call that holds the engine, then a watch asked meanwhile in an engine that then ends
        const [watching, end] = withCancel(background());
        const hold = holder();
        const said: unknown[] = [];
        const handlers = guarded(new One(), watching, {
            calls: [
                hold.call,
                watch('follow', async (context, each) => {
                    each({ seen: 1 });
                    await new Promise((resolve) => {
                        context.signal.addEventListener('abort', resolve, { once: true });
                    });
                }),
            ],
            log: kept(),
            now: () => 0,
        });
        const [held, follow] = handlers;
        const holding = held?.invoke(background(), '{}');
        await hold.running;
        const following = follow?.invoke(background(), '{}', (document) => {
            said.push(document);
        });
        await Bun.sleep(10);
        const before = [...said];
        end();
        const ended = await following;
        hold.free();
        await holding;

        // Then - the watch said its document while the call held the engine, and ended with the engine
        expect([before, ended]).toStrictEqual([[{ seen: 1 }], undefined]);
    });

    test('an act is answered as it ended whatever the journal and the hand of its end do, and a journal that never answers holds no other call back', async () => {
        // Given - an act whose journal never answers, an act whose journal and hand of its end throw, and a read
        const journaled: string[] = [];
        const keeps = [
            async (): Promise<void> => await never,
            async (): Promise<void> => await Promise.reject(new Error('the journal is full')),
        ];
        const handlers = guarded(new One(), background(), {
            calls: [
                act('stuck', async () => await Promise.resolve({ stuck: true })),
                act('throws', async () => await Promise.reject(stalled.of('')), [stalled]),
                read('read', async () => await Promise.resolve({ read: true })),
            ],
            ended: () => {
                throw new Error('the notices broke');
            },
            keep: async (_context, name) => {
                journaled.push(name);
                await (keeps.shift() ?? (async () => undefined))();
            },
            log: kept(),
            now: () => 0,
        });
        const [stuck, throws, reads] = handlers;
        void stuck?.invoke(given(background()), '{}');
        const failed = await throws
            ?.invoke(given(background()), '{}')
            .then(() => '')
            .catch((error: unknown) => from(error).mode.code);
        const answered = await reads?.invoke(background(), '{}');

        // Then - the act failed on its own failure, the read answered, and each act asked the journal once
        expect([failed, answered, journaled]).toStrictEqual([
            stalled.code,
            { read: true },
            ['specimen.stuck', 'specimen.throws'],
        ]);
    });

    test('an act that panics is handed nothing and journaled nothing, and what it threw passes on as it is', async () => {
        // Given - an act that throws a value no code throws on purpose
        const thrown = { held: 'a value' };
        const seen: string[] = [];
        const [panics] = guarded(new One(), background(), {
            calls: [act('panics', async () => await Promise.reject(thrown))],
            ended: (name) => {
                seen.push(`ended ${name}`);
            },
            keep: async (_context, name) => {
                seen.push(`kept ${name}`);
                await Promise.resolve();
            },
            log: kept(),
            now: () => 0,
        });
        const caught = await panics?.invoke(given(background()), '{}').catch((error: unknown) => error);

        // Then - neither the hand of its end nor the journal heard of it
        expect([caught, seen]).toStrictEqual([thrown, []]);
    });

    test('a watch of the notices nobody reads never holds back an act, whose long end the engine tells', async () => {
        // Given - the engine composed, its process handed what it composed, a watch of its notices whose reader
        // never reads, then forty acts that each run 31 s
        const core = compose({ started: { pid: 1, since: '', socket: '' } });
        let at = 0;
        const [watching, end] = withCancel(background());
        const handlers = guarded(new One(), watching, {
            ...handed(core),
            calls: [
                ...handed(core).calls,
                act('long', async () => {
                    at += 31_000;
                    return await Promise.resolve({});
                }),
            ],
            clock: () => at,
            log: kept(),
            now: () => 0,
        });
        const [here, there] = joined();
        const watched = answer(watching, there, handlers);
        here.write(new TextEncoder().encode('{"call":"engine.notices","input":{}}\n'));
        const long = handlers.find((one) => one.meta().name === 'specimen.long');
        let answered = 0;
        for (let acts = 0; acts < 40; acts += 1) {
            await long?.invoke(given(background()), '{}');
            answered += 1;
        }
        await Bun.sleep(10);
        const first = new TextDecoder().decode(await here.read());
        end();
        here.close();
        await watched.catch(() => undefined);

        // Then - every act answered, and the watch, read at last, tells a long act that ended
        expect([answered, first.includes('specimen.long is done, after 31 s')]).toStrictEqual([
            40,
            true,
        ]);
    });

    test('the engine opened on the real system hands every act that ended over its socket', async () => {
        // Given - an engine started on the system the program ships with, handed a hand for the acts that end
        const home = short();
        const state = join(home, '.local', 'state', 'spwn-next');
        const stream = Promise.withResolvers<undefined>();
        const got: Handed[] = [];
        const engine = new Process({
            calls: [act('quick', async () => await Promise.resolve({ quick: true }))],
            ended: (name, took, error) => {
                got.push(handedOf(name, took, error));
            },
            held: () => ({
                ended: stream.promise,
                release: async () => {
                    stream.resolve(undefined);
                    await stream.promise;
                },
            }),
            home,
            state,
            system: real,
        });
        const running = engine.run(background());
        let said = '';
        for (let tries = 0; tries < 100 && said === ''; tries += 1) {
            said = await asked(
                engine.socket(),
                '{"call":"specimen.quick","input":{},"confirmed":true}',
            ).catch(() => '');
            if (said === '') {
                await Bun.sleep(50);
            }
        }
        stream.resolve(undefined);
        await running;

        // Then - the act answered on the socket, and was handed once, by its name, on no failure
        expect([said.startsWith('{"answer":{"quick":true}'), got.map((one) => [one.name, one.code])]).toStrictEqual([
            true,
            [['specimen.quick', '']],
        ]);
    });
});
