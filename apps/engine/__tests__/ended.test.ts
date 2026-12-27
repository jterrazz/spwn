import { compose } from '@spwn/core/engine/engine';
import type { Handler } from '@spwn/core/kernel/call/call';
import { serve as answer } from '@spwn/core/kernel/command/wire';
import { given } from '@spwn/core/kernel/confirmation/confirmation';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';
import { from } from '@spwn/core/kernel/failure/mode';
import { join } from 'node:path';

import { Process } from '../engine.ts';
import { guarded, One } from '../guarded.ts';
import { handed } from '../opening.ts';
import { asked, cleared, kept, real, short } from './__setup__/ground.ts';
import {
    act,
    change,
    failing,
    joined,
    read,
    settled,
    stalled,
    watch,
} from './__setup__/specimens.ts';

afterEach(() => {
    cleared();
});

// value: what the engine was handed of one act that ended.
type Handed = { readonly name: string; readonly took: number; readonly code: string };

function handedOf(name: string, took: number, error: unknown): Handed {
    return { code: error === undefined ? '' : from(error).mode.code, name, took };
}

// value: a turn of the engine a proof holds until it lets it go, held by an act, since a read takes no turn.
function holder(): {
    readonly call: Handler;
    readonly free: () => void;
    readonly running: Promise<undefined>;
} {
    const freed = Promise.withResolvers<undefined>();
    const began = Promise.withResolvers<undefined>();
    return {
        call: change('specimen.hold', async () => {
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

const logged = { log: kept(), now: () => 0 };

// value: the context an act is asked in with its word given.
const yes = given(background());

describe('ended', () => {
    test('testEveryActThatEndedIsHandedWithTheTimeItRanAlone', async () => {
        // Given - a call that holds the engine 70 s, an act that waits for it then fails after 50 s, and a read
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
        const elapsed: number[] = [];
        const got: Handed[] = [];
        const slow = act(
            'slow',
            async () => {
                at += 50_000;
                return await Promise.reject(stalled.of(''));
            },
            [stalled],
        );
        const ended = (name: string, took: number, error: unknown): void => {
            got.push(handedOf(name, took, error));
        };
        const [held, acting, reads] = guarded(one, background(), {
            ...logged,
            calls: [hold.call, slow, read('read', async () => await Promise.resolve({}))],
            clock,
            ended,
            keep: async (_context, _name, _error, took) => {
                elapsed.push(took?.took ?? -1);
                await Promise.resolve();
            },
        });
        const holding = held?.invoke(background(), '{}');
        await hold.running;
        const waited = settled(acting?.invoke(yes, '{}'));
        await Bun.sleep(5);
        const early = at;
        at += 70_000;
        hold.free();
        await holding;
        await waited;
        await reads?.invoke(background(), '{}');

        // Then - the act ran once the engine was free, handed after its 50 s, the clock unread as it waited
        expect(elapsed).toStrictEqual([70_000, 50_000]);
        expect([early === Date.parse('2026-11-30T09:00:00Z'), waiting]).toStrictEqual([true, 0]);
        expect(got.map((had) => [had.code, had.name, had.took])).toStrictEqual([
            ['', 'specimen.hold', 70_000],
            [stalled.code, 'specimen.slow', 50_000],
        ]);
    });

    test('a watch answers beside a call that holds the engine, and ends when the engine ends', async () => {
        // Given - a call that holds the engine, then a watch asked meanwhile in an engine that then ends
        const [watching, end] = withCancel(background());
        const hold = holder();
        const said: unknown[] = [];
        const follow = watch('follow', async (context, each) => {
            each({ seen: 1 });
            const { promise, resolve } = Promise.withResolvers<undefined>();
            context.signal.addEventListener('abort', () => {
                resolve(undefined);
            });
            await promise;
        });
        const [held, following] = guarded(new One(), watching, {
            ...logged,
            calls: [hold.call, follow],
        });
        const holding = held?.invoke(background(), '{}');
        await hold.running;
        const watched = following?.invoke(background(), '{}', (document) => {
            said.push(document);
        });
        await Bun.sleep(10);
        const before = [...said];
        end();
        const ended = await watched;
        hold.free();
        await holding;

        // Then - the watch said its document while the call held the engine, and ended with the engine
        expect([before, ended]).toStrictEqual([[{ seen: 1 }], undefined]);
    });

    test('an act answers as it ended whatever its journal and its hand do, and a journal that never answers holds no call back', async () => {
        // Given - an act whose journal never answers, an act whose journal and hand throw, and an act that asks no word
        const journaled: string[] = [];
        const never = Promise.withResolvers<undefined>().promise;
        const keeps = [
            async (): Promise<void> => {
                await never;
            },
            async (): Promise<void> => {
                await Promise.reject(new Error('the journal is full'));
            },
        ];
        const [stuck, throws, reads] = guarded(new One(), background(), {
            ...logged,
            calls: [
                act('stuck', async () => await Promise.resolve({ stuck: true })),
                failing('throws', () => stalled.of(''), [stalled]),
                change('specimen.read', async () => await Promise.resolve({ read: true })),
            ],
            ended: () => {
                throw new Error('the notices broke');
            },
            keep: async (_context, name) => {
                journaled.push(name);
                await keeps.shift()?.();
            },
        });
        void stuck?.invoke(yes, '{}');
        const failed = await settled(throws?.invoke(yes, '{}'));
        const answered = await reads?.invoke(background(), '{}');

        // Then - the act failed on its own failure, the act after it answered, and each act asked the journal
        expect([from(failed).mode.code, answered, journaled]).toStrictEqual([
            stalled.code,
            { read: true },
            ['specimen.stuck', 'specimen.throws', 'specimen.read'],
        ]);
    });

    test('an act whose line the journal refuses is told once, by its name and how it ended, and answers as it ended', async () => {
        // Given - an act that ends well and one that fails, before a journal that refuses every line
        const told: unknown[] = [];
        const [works, throws] = guarded(new One(), background(), {
            ...logged,
            calls: [
                act('works', async () => await Promise.resolve({ works: true })),
                failing('throws', () => stalled.of(''), [stalled]),
            ],
            keep: async () => {
                await Promise.reject(new Error('the journal is full'));
            },
            unwritten: (name, done) => {
                told.push(`${name}: ${String(done)}`);
            },
        });

        // When - both are asked
        const answered = await works?.invoke(yes, '{}');
        const failed = await settled(throws?.invoke(yes, '{}'));

        // Then - neither answer changed, and each lost line was told once
        expect([answered, from(failed).mode.code]).toStrictEqual([{ works: true }, stalled.code]);
        expect(told).toStrictEqual(['specimen.works: true', 'specimen.throws: false']);
    });

    test('an act whose asker goes is journaled in a context its asker going never ends', async () => {
        // Given - an act whose asker goes while it runs
        const [asking, gone] = withCancel(yes);
        const seen: boolean[] = [];
        const [goes] = guarded(new One(), background(), {
            ...logged,
            calls: [
                act('goes', async () => {
                    gone();
                    return await Promise.resolve({});
                }),
            ],
            keep: async (context) => {
                seen.push(context.signal.aborted);
                await Promise.resolve();
            },
        });
        await goes?.invoke(asking, '{}');

        // Then - the journal was asked in a context that had not ended
        expect(seen).toStrictEqual([false]);
    });

    // invariant: the journal keeps the calls that ask their word, an image built, a machine made and one started; the
    // engine's beat, any other call that asks no word and a read are never a line.
    test('an image built, a machine made and one started are each journaled once, as they ended; the beat, another act and a read are not', async () => {
        // Given - a build that ends, a create that fails, a start, the beat, an exec and a read
        const seen: string[] = [];
        const calls = guarded(new One(), background(), {
            ...logged,
            calls: [
                change('images.build', async () => await Promise.resolve({})),
                change('machines.create', async () => await Promise.reject(stalled.of('')), [
                    stalled,
                ]),
                ...['machines.start', 'engine.beat', 'machines.exec'].map((name) =>
                    change(name, async () => await Promise.resolve({})),
                ),
                read('read', async () => await Promise.resolve({})),
            ],
            keep: async (_context, name, error) => {
                seen.push(`${name} ${error === undefined ? 'done' : from(error).mode.code}`);
                await Promise.resolve();
            },
        });
        for (const each of calls) {
            await settled(each.invoke(background(), '{}'));
        }

        // Then - the build, the create and the start are lines, as they ended; the beat, the exec and the read are none
        const failed = `machines.create ${stalled.code}`;
        expect(seen).toStrictEqual(['images.build done', failed, 'machines.start done']);
    });

    test('an act that slips is handed nothing and journaled nothing, and what it threw passes on as it is', async () => {
        // Given - an act that breaks by a slip of the code, holding a value
        const slip = new TypeError('the specimen broke', { cause: { held: 'a value' } });
        const seen: string[] = [];
        const [slips] = guarded(new One(), background(), {
            ...logged,
            calls: [failing('slips', () => slip)],
            ended: (name) => {
                seen.push(`ended ${name}`);
            },
            keep: async (_context, name) => {
                seen.push(`kept ${name}`);
                await Promise.resolve();
            },
        });
        const caught = await settled(slips?.invoke(yes, '{}'));

        // Then - neither the hand of its end nor the journal heard of it
        expect([caught, seen]).toStrictEqual([slip, []]);
    });

    test('an act that throws nothing at all is a slip: never handed or journaled as done, and it passes on as it is', async () => {
        // Given - an act that is refused with no value at all
        const seen: string[] = [];
        const nothing: unknown = undefined;
        const [bare] = guarded(new One(), background(), {
            ...logged,
            calls: [
                act('bare', async () => {
                    await Promise.resolve();
                    throw nothing;
                }),
            ],
            ended: (name, _took, error) => {
                seen.push(`ended ${name} ${String(error)}`);
            },
            keep: async (_context, name, error) => {
                seen.push(`kept ${name} ${String(error)}`);
                await Promise.resolve();
            },
        });
        let threw = false;
        let caught: unknown = 'nothing';
        try {
            await bare?.invoke(yes, '{}');
        } catch (error) {
            threw = true;
            caught = error;
        }

        // Then - it threw nothing as it was asked, and neither the hand of its end nor the journal took it for done
        expect([threw, caught, seen]).toStrictEqual([true, undefined, []]);
    });

    test('a watch of the notices nobody reads never holds back an act, whose long end the engine tells', async () => {
        // Given - the engine composed and handed to its process, an unread watch of its notices, then 40 acts of 31 s
        const core = compose({ started: { pid: 1, since: '', socket: '' } });
        let at = 0;
        const [watching, end] = withCancel(background());
        const long = act('long', async () => {
            at += 31_000;
            return await Promise.resolve({});
        });
        const handlers = guarded(new One(), watching, {
            ...logged,
            ...handed(core),
            calls: [...handed(core).calls, long],
            clock: () => at,
        });
        const [here, there] = joined();
        const watched = settled(answer(watching, there, handlers));
        here.write(new TextEncoder().encode('{"call":"engine.notices","input":{}}\n'));
        const acting = handlers.find((one) => one.meta().name === 'specimen.long');
        let answered = 0;
        for (let acts = 0; acts < 40; acts += 1) {
            await acting?.invoke(yes, '{}');
            answered += 1;
        }
        await Bun.sleep(10);
        const first = new TextDecoder().decode(await here.read());
        end();
        here.close();
        await watched;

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
        const line = '{"call":"specimen.quick","input":{},"confirmed":true}';
        const path = engine.socket();
        let said = '';
        for (let tries = 0; tries < 100 && said === ''; tries += 1) {
            said = String(await settled(asked(path, line)));
            said = said.startsWith('{') ? said : '';
            await Bun.sleep(said === '' ? 50 : 0);
        }
        stream.resolve(undefined);
        await running;

        // Then - the act answered on the socket, and was handed once, by its name, on no failure
        expect([
            said.startsWith('{"answer":{"quick":true}'),
            got.map((one) => [one.name, one.code]),
        ]).toStrictEqual([true, [['specimen.quick', '']]]);
    });
});
