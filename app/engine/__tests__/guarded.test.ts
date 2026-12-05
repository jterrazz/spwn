import { told } from '@spwn/core/engine/engine';
import { bindPlan } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { given } from '@spwn/core/kernel/confirmation/confirmation';
import { background } from '@spwn/core/kernel/confirmation/context';
import { failed } from '@spwn/core/kernel/failure/failure';
import { Mode } from '@spwn/core/kernel/failure/mode';
import { wire } from '@spwn/core/kernel/schema/schema';
import { hold } from '@spwn/core/kernel/secret/value';

import { beat, guarded, One } from '../guarded.ts';
import { kept } from './__setup__/ground.ts';
import { clear, drawer, drawn, screenedOut, shapes, unknown } from './__setup__/shapes.ts';
import type { Drawn } from './__setup__/shapes.ts';
import { act, change, naming, read, settled } from './__setup__/specimens.ts';
import { carrying, holding, holds, surfaces } from './__setup__/surfaces.ts';

// value: what a call was refused with, as its failure says it, or what it answered.
function said(answer: unknown): unknown {
    return answer instanceof Error ? answer.message : answer;
}

// value: what a call asked with no word answered, and whether it answered within 200 ms of being asked.
async function timed(handler: Handler | undefined): Promise<readonly [unknown, boolean]> {
    const asked = Bun.nanoseconds();
    const answer = await settled(handler?.invoke(background(), '{}'));
    return [said(answer), Bun.nanoseconds() - asked < 200_000_000];
}

// value: a call marked plans that asks no word, which says in `ran` that it ran.
function applying(ran: string[]): Handler {
    return bindPlan(
        {
            answers: wire.any(),
            errors: [],
            example: 'specimen apply',
            inputs: {},
            mark: 'plans',
            name: 'specimen.apply',
            summary: 'Apply the specimen.',
        },
        async () => {
            ran.push('apply');
            return await Promise.resolve({ applied: true });
        },
        async () => await Promise.resolve({ steps: [], writes: [] }),
    );
}

// value: the rounds the property runs, each with secrets of every family drawn anew, and the seed they are drawn from.
const rounds = 64;
const seed = 2026;

// value: every secret the property holds as a value: one of each shape the screen names, then each round's secrets
// of every family no shape names, those the screen would catch left out.
function secrets(): readonly Drawn[] {
    const draw = drawer(seed);
    const encoder = new TextEncoder();
    const all = shapes(draw).map((one) => drawn(one.family, encoder.encode(one.words)));
    for (let round = 0; round < rounds; round += 1) {
        all.push(...unknown(draw).filter((one) => !screenedOut(one.text)));
    }
    return all;
}

// invariant: the one property of a secret the engine holds: a call that holds it as a `Value` and puts it in its
// failure, the cause of it, a failure that cause holds, its answer, a watch's documents, a slip of the code, or the
// refusal of the keychain the engine opens, whose `security` says the value back on its errors, whole or in pieces,
// leaves no byte of it on the wire, in what is read back on the other side, in what a face is handed, in the engine's
// log, in the journal, or in the notice told of an act that ended, every act told as one that ran long.
describe('guarded', () => {
    test('testNoSecretHeldAsAValueCrossesTheEngine', async () => {
        // Given - each secret held as a value by every call, asked through the engine as it serves
        const found: string[] = [];
        for (const [at, one] of secrets().entries()) {
            const carried = await surfaces(holding(hold('vault:deploy-token', one.plain)));
            const where = carrying(carried, one.text);
            const control =
                where.length === 0
                    ? {}
                    : await surfaces(holding(hold('vault:deploy-token', undefined)));
            if (where.length > 0 && !holds(Object.values(control).join('\n'), one.text)) {
                const named = `${one.family} ${JSON.stringify(one.text)}`;
                found.push(
                    `seed ${String(seed)}, draw ${String(at)}, ${named}: ${where.join(', ')}`,
                );
            }
        }

        // Then - no surface carries a byte of any of them
        expect(found).toStrictEqual([]);
    });

    test('a secret of any shape the screen names, in clear in a failure, its cause chain or a stack, crosses on no surface', async () => {
        // Given - every shape the screen names, in clear in every way a failure carries words
        const found: string[] = [];
        for (const one of shapes(drawer(seed + 1))) {
            const where = carrying(await surfaces(clear(one.words)), one.plain);
            if (where.length > 0) {
                found.push(`${one.family}: ${where.join(', ')}`);
            }
        }

        // Then - the screen withheld each one on every surface
        expect(found).toStrictEqual([]);
    });

    test('a code a handler not made by bind carries, holding a shape the screen names, reaches neither the log nor a notice', async () => {
        // Given - a handler written by hand that fails with a code holding each shape, an act that ran long
        const found: string[] = [];
        for (const one of shapes(drawer(seed + 2))) {
            const mode = new Mode({
                code: one.words,
                repair: 'ask it again',
                type: failed,
                when: 'the tool refused',
            });
            const base = act('by-hand', async () => await Promise.resolve({}));
            const byHand: Handler = {
                invoke: async () => {
                    await Promise.resolve();
                    throw mode.of('the tool refused');
                },
                meta: () => base.meta(),
            };
            const log = kept();
            const notices: string[] = [];
            const [handler] = guarded(new One(), background(), {
                calls: [byHand],
                ended: (name, took, error) => {
                    notices.push(JSON.stringify(told(name, 3_600_000 + took, error)));
                },
                log,
                now: () => 0,
            });
            const asking = given(background());
            await settled(handler?.invoke(asking, '{}'));
            const where = carrying(
                { "the engine's log": log.lines(), 'the notices': notices.join('\n') },
                one.plain,
            );
            if (where.length > 0) {
                found.push(`${one.family}: ${where.join(', ')}`);
            }
        }

        // Then - neither carries a byte of any of them
        expect(found).toStrictEqual([]);
    });

    test('an act that waited its bound for the turn is refused engine.busy, naming the call that holds the engine and since when, and keeps its place so none passes it', async () => {
        // Given - a wait of 50 ms for the turn, an act that holds it until let go, and two acts asked behind it
        const letGo = Promise.withResolvers<undefined>();
        const ran: string[] = [];
        const [slow, reading, next] = guarded(new One(), background(), {
            calls: [
                act('slow', async () => {
                    await letGo.promise;
                    return { slow: true };
                }),
                change('specimen.read', async () => await Promise.resolve({ read: true })),
                change('specimen.next', async () => {
                    ran.push('next');
                    return await Promise.resolve({ next: true });
                }),
            ],
            log: kept(),
            now: () => 86_400_000,
            turn: {
                grace: 50,
                wait: async (ms) => {
                    await Bun.sleep(ms);
                },
            },
        });
        const yes = given(background());
        const holder = settled(slow?.invoke(yes, '{}'));
        const refused = await settled(reading?.invoke(background(), '{}'));
        const passed = await settled(next?.invoke(background(), '{}'));
        letGo.resolve(undefined);
        const held = await holder;
        const after = await reading?.invoke(background(), '{}');

        // Then - both were refused by the holder's name and moment, neither ran, and the turn is free once it ended
        const busy =
            'engine.busy: specimen.slow holds the engine since 1970-01-02T00:00:00Z, and this call waited 50 ms for it';
        expect([said(refused), said(passed), ran, held, after]).toStrictEqual([
            busy,
            busy,
            [],
            { slow: true },
            { read: true },
        ]);
    });

    // invariant: a call marked `reads` takes no turn: while an act holds the engine, the solver's 5 s `machines.create`
    // of the LONG-ACTIONS probe, a read answers at once whatever bound its turn has, and the act still ends as it would
    // (plan amendment 160, JUDGEMENT-2026-12-05 section 1.6, L1a).
    test('a read asked while an act holds the engine answers within 200 ms, a read bounded by 2 s is never refused engine.busy, and the act ends as it would', async () => {
        // Given - one turn, an act that holds it 5 s, a read whose turn is bounded by a minute and one bounded by 2 s
        const one = new One();
        const sleeping = {
            wait: async (ms: number) => {
                await Bun.sleep(ms);
            },
        };
        const [create, listed] = guarded(one, background(), {
            calls: [
                change('machines.create', async () => {
                    await Bun.sleep(5000);
                    return 'made';
                }),
                read('list', async () => await Promise.resolve('listed')),
            ],
            log: kept(),
            now: () => 0,
            turn: { ...sleeping, grace: 60_000 },
        });
        const [bounded] = guarded(one, background(), {
            calls: [read('status', async () => await Promise.resolve('read'))],
            log: kept(),
            now: () => 0,
            turn: { ...sleeping, grace: 2000 },
        });
        const made = settled(create?.invoke(background(), '{}'));
        await Bun.sleep(20);
        const heldBefore = one.held();

        // When - each read is asked while the act holds the engine, and timed to its answer
        const [first, second] = await Promise.all([timed(listed), timed(bounded)]);
        const stillHeld = one.held();

        // Then - both answered within 200 ms while the act held the engine, and the act was made
        expect([heldBefore, first, second, stillHeld, await made]).toStrictEqual([
            true,
            ['listed', true],
            ['read', true],
            true,
            'made',
        ]);
    }, 15_000);

    test('a call that plans, asked while an act holds the engine, keeps its turn as an act does', async () => {
        // Given - a wait of 50 ms for the turn, an act that holds it until let go, and a call marked plans asked behind
        const letGo = Promise.withResolvers<undefined>();
        const ran: string[] = [];
        const [slow, planned] = guarded(new One(), background(), {
            calls: [
                act('slow', async () => {
                    await letGo.promise;
                    return { slow: true };
                }),
                applying(ran),
            ],
            log: kept(),
            now: () => 86_400_000,
            turn: {
                grace: 50,
                wait: async (ms) => {
                    await Bun.sleep(ms);
                },
            },
        });
        const yes = given(background());
        const holder = settled(slow?.invoke(yes, '{}'));
        const refused = await settled(planned?.invoke(background(), '{}'));
        letGo.resolve(undefined);
        await holder;

        // Then - it was refused busy by the holder, and never ran
        expect([said(refused), ran]).toStrictEqual([
            'engine.busy: specimen.slow holds the engine since 1970-01-02T00:00:00Z, and this call waited 50 ms for it',
            [],
        ]);
    });

    // invariant: LONG-ACTIONS section 7 test 1, as JUDGEMENT-2026-12-05 section 1.6 cuts it for L1b: a fetch of an image
    // this build pins holds its guest alone, never the turn, so while it never ends the reads answer, an act on another
    // machine runs and ends, and an act on its guest's name waits its bound and is refused by the fetch's name.
    test('testAFetchHoldsItsImageAlone: while a fetch of macos holds, two reads and a stop of machine b answer within 200 ms, and a make of a machine whose id is macos, or from macos, is refused busy by the fetch', async () => {
        // Given - the lock table, a fetch of macos held until let go, and a wait of 50 ms for keys
        const one = new One();
        const letGo = Promise.withResolvers<undefined>();
        const ran: string[] = [];
        const [fetch, status, list, stop, create] = guarded(one, background(), {
            calls: [
                naming('images.update', ['image'], async () => {
                    await letGo.promise;
                    return 'fetched';
                }),
                read('status', async () => await Promise.resolve('read')),
                read('list', async () => await Promise.resolve('listed')),
                naming('machines.stop', ['machine'], async () => {
                    ran.push('stop');
                    return await Promise.resolve('stopped');
                }),
                naming('machines.create', ['name', 'image'], async () => {
                    ran.push('create');
                    return await Promise.resolve('made');
                }),
            ],
            log: kept(),
            now: () => 86_400_000,
            turn: {
                grace: 50,
                wait: async (ms) => {
                    await Bun.sleep(ms);
                },
            },
        });
        const fetching = settled(fetch?.invoke(background(), '{"image":"macos"}'));
        await Bun.sleep(20);

        // When - two reads, a stop of b, then a make of macos and a make from macos are asked while the fetch holds
        const reads = await Promise.all([timed(status), timed(list)]);
        const asked = Bun.nanoseconds();
        const stopped = said(await settled(stop?.invoke(background(), '{"machine":"b"}')));
        const quick = Bun.nanoseconds() - asked < 200_000_000;
        const named = said(
            await settled(create?.invoke(background(), '{"name":"macOS","image":"base"}')),
        );
        const from = said(
            await settled(create?.invoke(background(), '{"name":"dev","image":"macos"}')),
        );
        letGo.resolve(undefined);

        // Then - the reads and the stop answered at once, both makes were refused by the fetch, and the fetch ended
        const busy =
            'engine.busy: images.update holds the engine since 1970-01-02T00:00:00Z, and this call waited 50 ms for it';
        expect([reads, stopped, quick, named, from, ran, await fetching]).toStrictEqual([
            [
                ['read', true],
                ['listed', true],
            ],
            'stopped',
            true,
            busy,
            busy,
            ['stop'],
            'fetched',
        ]);
    });

    // invariant: an update of an image this build does not pin is a build, and keeps the turn: a stop asked while it
    // holds waits its bound (plan amendment 160: only the fetch is narrowed before the switch).
    test('an update of an image built here keeps the turn, so a stop asked while it holds is refused busy', async () => {
        // Given - an update of ubuntu-24.04, an image of the Library, held until let go
        const letGo = Promise.withResolvers<undefined>();
        const [update, stop] = guarded(new One(), background(), {
            calls: [
                naming('images.update', ['image'], async () => {
                    await letGo.promise;
                    return 'built';
                }),
                naming('machines.stop', ['machine'], async () => await Promise.resolve('stopped')),
            ],
            log: kept(),
            now: () => 86_400_000,
            turn: {
                grace: 50,
                wait: async (ms) => {
                    await Bun.sleep(ms);
                },
            },
        });
        const updating = settled(update?.invoke(background(), '{"image":"ubuntu-24.04"}'));
        await Bun.sleep(20);

        // When - a stop is asked
        const stopped = said(await settled(stop?.invoke(background(), '{"machine":"b"}')));
        letGo.resolve(undefined);

        // Then - it was refused by the update, which then ended
        expect([stopped, await updating]).toStrictEqual([
            'engine.busy: images.update holds the engine since 1970-01-02T00:00:00Z, and this call waited 50 ms for it',
            'built',
        ]);
    });

    // invariant: a make and a delete of one machine never interleave: the delete asked while the make holds runs once
    // the make ended, never before.
    test('a delete of a machine asked while its make holds runs only once the make ended', async () => {
        // Given - a make of dev held until let go
        const letGo = Promise.withResolvers<undefined>();
        const ran: string[] = [];
        const [create, remove] = guarded(new One(), background(), {
            calls: [
                naming('machines.create', ['name', 'image'], async () => {
                    ran.push('making');
                    await letGo.promise;
                    ran.push('made');
                    return 'made';
                }),
                naming('machines.delete', ['name'], async () => {
                    ran.push('deleted');
                    return await Promise.resolve('deleted');
                }),
            ],
            log: kept(),
            now: () => 0,
        });
        const making = settled(create?.invoke(background(), '{"name":"dev","image":"base"}'));
        await Bun.sleep(20);

        // When - the delete is asked, then the make is let go
        const deleting = settled(remove?.invoke(background(), '{"name":"dev"}'));
        await Bun.sleep(50);
        const before = [...ran];
        letGo.resolve(undefined);

        // Then - the delete waited for the make's end, then ran
        expect([before, await making, await deleting, ran]).toStrictEqual([
            ['making'],
            'made',
            'deleted',
            ['making', 'made', 'deleted'],
        ]);
    });

    // invariant: a start asked while an image is deleted waits for the delete's end; a delete of an image its fetch
    // holds waits for the fetch, and is refused by its name once its bound has passed.
    test('a start asked while an image is deleted runs once the delete ended, and a delete of macos while it is fetched is refused busy by the fetch', async () => {
        // Given - a delete of base held until let go, and a fetch of macos held until let go
        const deleted = Promise.withResolvers<undefined>();
        const fetched = Promise.withResolvers<undefined>();
        const ran: string[] = [];
        const [remove, start, fetch] = guarded(new One(), background(), {
            calls: [
                naming('images.delete', ['image'], async () => {
                    ran.push('deleting');
                    await deleted.promise;
                    ran.push('deleted');
                    return 'deleted';
                }),
                naming('machines.start', ['name'], async () => {
                    ran.push('started');
                    return await Promise.resolve('started');
                }),
                naming('images.update', ['image'], async () => {
                    await fetched.promise;
                    return 'fetched';
                }),
            ],
            log: kept(),
            now: () => 86_400_000,
            turn: {
                grace: 50,
                wait: async (ms) => {
                    await Bun.sleep(ms);
                },
            },
        });
        const deleting = settled(remove?.invoke(background(), '{"image":"base"}'));
        await Bun.sleep(20);
        const starting = settled(start?.invoke(background(), '{"name":"dev"}'));
        await Bun.sleep(20);
        const before = [...ran];
        deleted.resolve(undefined);
        const [gone, started] = [await deleting, await starting];
        const fetching = settled(fetch?.invoke(background(), '{"image":"macos"}'));
        await Bun.sleep(20);

        // When - macos is deleted while its fetch holds
        const refused = said(await settled(remove?.invoke(background(), '{"image":"macos"}')));
        fetched.resolve(undefined);

        // Then - the start ran after the delete, and the delete of macos was refused by the fetch
        expect([before, gone, started, refused, await fetching]).toStrictEqual([
            ['deleting'],
            'deleted',
            'started',
            'engine.busy: images.update holds the engine since 1970-01-02T00:00:00Z, and this call waited 50 ms for it',
            'fetched',
        ]);
    });

    // invariant: the clock's beat of a machine is skipped while an act holds the turn, and runs beside a fetch; an act
    // asked while a beat holds waits for the beat's end (JUDGEMENT-2026-12-05 section 1.4, "The beat").
    test('a beat is skipped on a machine while its delete holds, beats beside a fetch, and an act waits for a beat to end', async () => {
        // Given - the lock table, a delete of dev held until let go
        const one = new One();
        const letGo = Promise.withResolvers<undefined>();
        const fetched = Promise.withResolvers<undefined>();
        const ran: string[] = [];
        const [remove, fetch, stop] = guarded(one, background(), {
            calls: [
                naming('machines.delete', ['name'], async () => {
                    await letGo.promise;
                    return 'deleted';
                }),
                naming('images.update', ['image'], async () => {
                    await fetched.promise;
                    return 'fetched';
                }),
                naming('machines.stop', ['machine'], async () => {
                    ran.push('stop');
                    return await Promise.resolve('stopped');
                }),
            ],
            log: kept(),
            now: () => 0,
        });
        const deleting = settled(remove?.invoke(background(), '{"name":"dev"}'));
        await Bun.sleep(20);

        // When - dev is beaten while its delete holds, then beside a fetch, and dev is stopped while that beat holds
        const skipped = beat(one, 'dev');
        letGo.resolve(undefined);
        await deleting;
        const fetching = settled(fetch?.invoke(background(), '{"image":"macos"}'));
        await Bun.sleep(20);
        const beating = beat(one, 'dev');
        const stopping = settled(stop?.invoke(background(), '{"machine":"dev"}'));
        await Bun.sleep(20);
        const before = [...ran];
        beating?.();
        const stopped = await stopping;
        fetched.resolve(undefined);

        // Then - the first beat was skipped, the second ran beside the fetch, and the stop waited for it
        expect([skipped, typeof beating, before, stopped, await fetching]).toStrictEqual([
            undefined,
            'function',
            [],
            'stopped',
            'fetched',
        ]);
    });

    // invariant: a call that waits to take a key exclusive is never overtaken by a later call that would share it.
    test('a waiting exclusive is not overtaken by a later shared taker', async () => {
        // Given - a key shared by a first call held until let go, then an exclusive and a shared taker asked in turn
        const one = new One();
        const letGo = Promise.withResolvers<undefined>();
        const ran: string[] = [];
        const key = 'guest:base';
        const first = one.under([{ name: key, shared: true }], async () => {
            await letGo.promise;
            ran.push('first');
        });
        const sole = one.under([{ name: key, shared: false }], async () => {
            ran.push('sole');
            await Promise.resolve();
        });
        const later = one.under([{ name: key, shared: true }], async () => {
            ran.push('later');
            await Promise.resolve();
        });
        await Bun.sleep(20);
        const before = [...ran];

        // When - the first is let go
        letGo.resolve(undefined);
        await Promise.all([first, sole, later]);

        // Then - the later shared taker waited behind the exclusive
        expect([before, ran]).toStrictEqual([[], ['first', 'sole', 'later']]);
    });

    test('a read asked once a quit or a restart closed the turn is refused engine.busy in the words it was closed with', async () => {
        // Given - a turn closed as a quit closes it
        const one = new One();
        const [reading] = guarded(one, background(), {
            calls: [read('read', async () => await Promise.resolve({ read: true }))],
            log: kept(),
            now: () => 0,
        });
        one.close('engine.quit holds the engine: Spwn closes, and takes no call after it');

        // When - a read is asked
        const refused = await settled(reading?.invoke(background(), '{}'));

        // Then - it was refused in the quit's words and never ran
        expect(said(refused)).toBe(
            'engine.busy: engine.quit holds the engine: Spwn closes, and takes no call after it',
        );
    });
});
