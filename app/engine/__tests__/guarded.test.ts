import { told } from '@spwn/core/engine/engine';
import { realKernel } from '@spwn/core/engine/system';
import { bindPlan, planning } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { given } from '@spwn/core/kernel/confirmation/confirmation';
import { background } from '@spwn/core/kernel/confirmation/context';
import { failed } from '@spwn/core/kernel/failure/failure';
import { Mode } from '@spwn/core/kernel/failure/mode';
import { wire } from '@spwn/core/kernel/schema/schema';
import { hold } from '@spwn/core/kernel/secret/value';

import { declared } from '../declared.ts';
import { guarded, One } from '../guarded.ts';
import { Operations } from '../operations.ts';
import { conditional } from './__setup__/conditional.ts';
import { kept } from './__setup__/ground.ts';
import { clear, drawer, drawn, screenedOut, shapes, unknown } from './__setup__/shapes.ts';
import type { Drawn } from './__setup__/shapes.ts';
import { act, change, read, settled, soon, waitsOn } from './__setup__/specimens.ts';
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
            lasts: 'operation',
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
    test('only the choice asking for yes refreshes completion notices', async () => {
        // Given - the host adds the machine before the extension argument
        const { call, name, notices, green, amber } = conditional();

        // Then - a machine named amber cannot trigger or suppress a notice
        const plain = await call.invoke(background(), green);
        const ordinary = notices.splice(0);
        const confirmed = await call.invoke(given(background()), amber);
        expect([plain, confirmed]).toStrictEqual(['green on amber', 'amber on dev']);
        expect([ordinary, notices]).toStrictEqual([[], [name]]);
    });

    test('every rule switch is journaled and only the ones asking yes wake notices', async () => {
        // Given - the declared switches over a fake clock, journal and notices watcher
        const yes = given(background());
        const kernel = realKernel((code) => {
            throw new Error('the process was asked to end', { cause: code });
        });
        const switches = declared(kernel).filter((call) =>
            ['rules.enable', 'rules.disable'].includes(call.meta().name),
        );
        let at = 0;
        const notices: string[] = [];
        const journal: string[] = [];
        const calls = guarded(new One(), background(), {
            log: kept(),
            now: () => 0,
            calls: switches.map(({ meta }) => ({
                meta,
                invoke: async () => {
                    at += 7;
                    return await Promise.resolve({});
                },
            })),
            clock: () => at,
            ended: (name) => {
                notices.push(name);
            },
            keep: async (_context, name, _error, detail) => {
                journal.push(`${name} ${String(detail?.took)}`);
                await Promise.resolve();
            },
        });
        const enable = calls.find((one) => one.meta().name === 'rules.enable');
        const disable = calls.find((one) => one.meta().name === 'rules.disable');

        // When - four ordinary enables, both guarded enables and a disable run
        for (const rule of ['difference', 'security', 'disk', 'accounts']) {
            await enable?.invoke(background(), JSON.stringify({ rule }));
        }
        const ordinary = [notices.length, journal.length];
        await enable?.invoke(yes, '{"rule":"old-benches"}');
        await enable?.invoke(yes, '{"RULE":"images"}');
        await disable?.invoke(yes, '{"rule":"security"}');

        // Then - every journal line keeps the elapsed time, including those with no notice
        expect(ordinary).toStrictEqual([0, 4]);
        expect(notices).toStrictEqual(['rules.enable', 'rules.enable', 'rules.disable']);
        expect(journal).toStrictEqual([
            ...Array.from({ length: 6 }, () => 'rules.enable 7'),
            'rules.disable 7',
        ]);
    });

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

    test('a successful preview of a lasting call registers no operation', async () => {
        // Given - the same handler can preview or run the work
        const ran: string[] = [];
        const operations = new Operations({ now: () => 1 });
        const [apply] = guarded(new One(), background(), {
            calls: [applying(ran)],
            log: kept(),
            now: () => 1,
            operations,
        });

        // Then - even with consent the plan returns without starting work
        const preview = planning(given(background()));
        const plan = await apply?.invoke(preview, '{}');
        expect(plan).toStrictEqual({ steps: [], writes: [] });
        expect([operations.list(), ran]).toStrictEqual([[], []]);
    });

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

    test('a read cut while a machine had not answered says which machine it waited for', async () => {
        // Given - a read that waits for a machine, cut at its bound
        const [cut] = guarded(new One(), background(), {
            calls: [waitsOn('dev', 'apt')],
            log: kept(),
            now: () => 0,
            read: { grace: 30_000, wait: soon },
        });

        // Then - its refusal names it
        const refused = await settled(cut?.invoke(background(), '{}'));
        expect(said(refused)).toContain('30000 ms: dev had answered 0 commands, and not `apt` yet');
    });
});
