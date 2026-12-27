import type { Handler } from '@spwn/core/kernel/call/call';
import { background, machineTurn } from '@spwn/core/kernel/confirmation/context';
import { from } from '@spwn/core/kernel/failure/mode';

import type { Bound } from '../bounded.ts';
import { guarded, One } from '../guarded.ts';
import { holds } from '../held.ts';
import { exclusive, shared as together } from '../keys.ts';
import type { Key } from '../keys.ts';
import { maintenance } from '../maintained.ts';
import { kept } from './__setup__/ground.ts';
import { names, naming, read, settled } from './__setup__/specimens.ts';

// value: what a call was refused with, as its failure says it, or what it answered.
function said(answer: unknown): unknown {
    return answer instanceof Error ? answer.message : answer;
}

// value: what a call answered or was refused with, asked with that input and no word.
async function asked(handler: Handler | undefined, input: string): Promise<unknown> {
    const answer = await settled(handler?.invoke(background(), input));
    return said(answer);
}

// value: what a call asked with no input answered, and whether it answered within 200 ms of being asked.
async function timed(handler: Handler | undefined): Promise<readonly [unknown, boolean]> {
    const start = Bun.nanoseconds();
    const answer = await asked(handler, '{}');
    return [answer, Bun.nanoseconds() - start < 200_000_000];
}

const keyed = holds(names);

// value: a wait of 50 ms for the keys of a call.
const brief: Bound = {
    grace: 50,
    wait: async (ms) => {
        await Bun.sleep(ms);
    },
};

// value: the refusal of a call that waited 50 ms for a guest an act holds.
function holds50(act: string): string {
    return `engine.busy: another act: ${act}, under way since 1970-01-02T00:00:00Z, and this call waited 50 ms for it`;
}

const fetchHolds = holds50('Fetching macos');

// value: a call that answers what it is given once the promise is let go, saying in `ran` when it starts and ends.
function holding(
    name: string,
    words: readonly string[],
    letGo: Promise<unknown>,
    ran: string[],
): Handler {
    return naming(name, words, async () => {
        ran.push(`${name} starts`);
        await letGo;
        ran.push(`${name} ends`);
        return name;
    });
}

// value: a call that answers its name at once, saying in `ran` that it ran.
function quick(name: string, words: readonly string[], ran: string[]): Handler {
    return naming(name, words, async () => {
        ran.push(name);
        return await Promise.resolve(name);
    });
}

// invariant: the engine's lock table: the fetch of a pinned image holds its guest alone, every other act keeps the
// turn, a make and a delete of one machine never interleave, the beat is skipped while an act holds, and a waiting
// exclusive is never overtaken.
describe('locks', () => {
    test('testAFetchHoldsItsImageAlone: while a fetch of macos holds, two reads and a stop of machine b answer within 200 ms, and a make of a machine whose id is macos, or from macos, is refused busy by the fetch', async () => {
        // Given - a fetch of macos held until let go, and a wait of 50 ms for keys
        const letGo = Promise.withResolvers<undefined>();
        const ran: string[] = [];
        const [fetch, status, list, stop, create] = guarded(new One(), background(), {
            calls: [
                holding('images.update', ['image'], letGo.promise, ran),
                read('status', async () => await Promise.resolve('read')),
                read('list', async () => await Promise.resolve('listed')),
                quick('machines.stop', ['machine'], ran),
                quick('machines.create', ['name', 'image'], ran),
            ],
            keyed,
            log: kept(),
            now: () => 86_400_000,
            turn: brief,
        });
        const fetching = asked(fetch, '{"image":"macos"}');
        await Bun.sleep(20);

        // When - two reads, a stop of b, then a make of macos and a make from macos are asked while the fetch holds
        const reads = await Promise.all([timed(status), timed(list)]);
        const stopped = await timed(stop);
        const named = await asked(create, '{"name":"macOS","image":"base"}');
        const based = await asked(create, '{"name":"dev","image":"macos"}');
        letGo.resolve(undefined);

        // Then - the reads and the stop answered at once, both makes were refused by the fetch, and the fetch ended
        expect([reads, stopped, named, based, await fetching, ran]).toStrictEqual([
            [
                ['read', true],
                ['listed', true],
            ],
            ['machines.stop', true],
            fetchHolds,
            fetchHolds,
            'images.update',
            ['images.update starts', 'machines.stop', 'images.update ends'],
        ]);
    });

    test('testALibraryBuildHoldsItsImageAndItsBuildGuestAlone: while ubuntu-24.04 is built, a stop of b and a make of another image answer within 200 ms, and a make named as its build guest, or from ubuntu-24.04, is refused busy by the build', async () => {
        // Given - an update of ubuntu-24.04, an image of the Library, held until let go
        const letGo = Promise.withResolvers<undefined>();
        const ran: string[] = [];
        const [update, stop, create] = guarded(new One(), background(), {
            calls: [
                holding('images.update', ['image'], letGo.promise, ran),
                quick('machines.stop', ['machine'], ran),
                quick('machines.create', ['name', 'image'], ran),
            ],
            keyed,
            log: kept(),
            now: () => 86_400_000,
            turn: brief,
        });
        const updating = asked(update, '{"image":"ubuntu-24.04"}');
        await Bun.sleep(20);

        // When - a stop of b, a make from base, then a make named as the build guest and one from the image are asked
        const stopped = await timed(stop);
        const other = await asked(create, '{"name":"web","image":"base"}');
        const guest = await asked(create, '{"name":"build-ubuntu-24-04","image":"base"}');
        const based = await asked(create, '{"name":"dev","image":"ubuntu-24.04"}');
        letGo.resolve(undefined);

        // Then - the stop and the other make ran beside the build, both makes on its guests were refused by it
        expect([stopped, other, guest, based, await updating, ran]).toStrictEqual([
            ['machines.stop', true],
            'machines.create',
            holds50('Fetching ubuntu-24.04'),
            holds50('Fetching ubuntu-24.04'),
            'images.update',
            ['images.update starts', 'machines.stop', 'machines.create', 'images.update ends'],
        ]);
    });

    test('a delete of a machine asked while its make holds runs only once the make ended', async () => {
        // Given - a make of dev held until let go
        const letGo = Promise.withResolvers<undefined>();
        const ran: string[] = [];
        const [create, remove] = guarded(new One(), background(), {
            calls: [
                holding('machines.create', ['name', 'image'], letGo.promise, ran),
                quick('machines.delete', ['name'], ran),
            ],
            keyed,
            log: kept(),
            now: () => 0,
        });
        const making = asked(create, '{"name":"dev","image":"base"}');
        await Bun.sleep(20);

        // When - the delete is asked, then the make is let go
        const deleting = asked(remove, '{"name":"dev"}');
        await Bun.sleep(50);
        const before = [...ran];
        letGo.resolve(undefined);

        // Then - the delete waited for the make's end, then ran
        expect([before, await making, await deleting, ran]).toStrictEqual([
            ['machines.create starts'],
            'machines.create',
            'machines.delete',
            ['machines.create starts', 'machines.create ends', 'machines.delete'],
        ]);
    });

    test('a start asked while an image is deleted runs once the delete ended, and a delete of macos while it is fetched is refused busy by the fetch', async () => {
        // Given - a delete of base held until let go, then a fetch of macos held until let go
        const deleted = Promise.withResolvers<undefined>();
        const fetched = Promise.withResolvers<undefined>();
        const ran: string[] = [];
        const [remove, start, fetch] = guarded(new One(), background(), {
            calls: [
                holding('images.delete', ['image'], deleted.promise, ran),
                quick('machines.start', ['name'], ran),
                holding('images.update', ['image'], fetched.promise, ran),
            ],
            keyed,
            log: kept(),
            now: () => 86_400_000,
            turn: { ...brief, grace: 1000 },
        });
        const deleting = asked(remove, '{"image":"base"}');
        await Bun.sleep(20);
        const starting = asked(start, '{"name":"dev"}');
        await Bun.sleep(20);
        const before = [...ran];
        deleted.resolve(undefined);
        const done = [await deleting, await starting];
        const fetching = asked(fetch, '{"image":"macos"}');
        await Bun.sleep(20);

        // When - macos is deleted while its fetch holds, past a bound of a second
        const refused = await asked(remove, '{"image":"macos"}');
        fetched.resolve(undefined);

        // Then - the start ran after the delete, and the delete of macos was refused by the fetch
        expect([before, done, refused, await fetching]).toStrictEqual([
            ['images.delete starts'],
            ['images.delete', 'machines.start'],
            fetchHolds.replace('50 ms', '1000 ms'),
            'images.update',
        ]);
    });

    test('a start of the engine itself is skipped on a machine while its delete holds, runs beside a fetch, and an act waits for it to end', async () => {
        // Given - the lock table, and a delete of dev held until let go
        const one = new One();
        const deleted = Promise.withResolvers<undefined>();
        const fetched = Promise.withResolvers<undefined>();
        const ran: string[] = [];
        const [remove, fetch, stop] = guarded(one, background(), {
            calls: [
                holding('machines.delete', ['name'], deleted.promise, ran),
                holding('images.update', ['image'], fetched.promise, ran),
                quick('machines.stop', ['machine'], ran),
            ],
            keyed,
            log: kept(),
            now: () => 0,
        });
        const start = () =>
            machineTurn(maintenance(background(), one), 'dev', 'the start of dev')?.release;
        const deleting = asked(remove, '{"name":"dev"}');
        await Bun.sleep(20);

        // When - the engine would start dev while its delete holds, then beside a fetch, and dev is stopped meanwhile
        const skipped = start();
        deleted.resolve(undefined);
        await deleting;
        const fetching = asked(fetch, '{"image":"macos"}');
        await Bun.sleep(20);
        const starting = start();
        const stopping = asked(stop, '{"machine":"dev"}');
        await Bun.sleep(20);
        const before = ran.includes('machines.stop');
        starting?.();
        const stopped = await stopping;
        fetched.resolve(undefined);

        // Then - the first start was skipped, the second ran beside the fetch, and the stop waited for it
        expect([skipped, typeof starting, before, stopped, await fetching]).toStrictEqual([
            undefined,
            'function',
            false,
            'machines.stop',
            'images.update',
        ]);
    });

    test('a waiting exclusive is not overtaken by a later shared taker', async () => {
        // Given - a key shared by a first call held until let go, then an exclusive and a shared taker asked in turn
        const one = new One();
        const letGo = Promise.withResolvers<undefined>();
        const ran: string[] = [];
        const key = 'guest:base';
        const taking = async (shared: boolean, name: string, until?: Promise<unknown>) => {
            await one.under([{ name: key, shared }], async () => {
                await until;
                ran.push(name);
            });
        };
        const all = Promise.all([
            taking(true, 'first', letGo.promise),
            taking(false, 'sole'),
            taking(true, 'later'),
        ]);
        await Bun.sleep(20);
        const before = [...ran];

        // When - the first is let go
        letGo.resolve(undefined);
        await all;

        // Then - the later shared taker waited behind the exclusive
        expect([before, ran]).toStrictEqual([[], ['first', 'sole', 'later']]);
    });

    test.each([
        ['the steps of every machine', [exclusive('turn'), exclusive('steps')], together('steps')],
        [
            'an image',
            [exclusive('turn'), exclusive('images'), exclusive('steps')],
            exclusive('images'),
        ],
        [
            'its own machine',
            [exclusive('turn'), exclusive('guest:a'), together('steps')],
            exclusive('guest:a'),
        ],
    ])(
        'an act that waits for %s holds the turn back from no other machine',
        async (_name, waits, long) => {
            // Given - a long act that lent the turn, and one that waits for what it kept
            const one = new One();
            const letGo = Promise.withResolvers<undefined>();
            const ran: string[] = [];
            const taking = async (name: string, keys: readonly Key[], until?: Promise<unknown>) => {
                await one.under(keys, async () => {
                    await until;
                    ran.push(name);
                });
            };
            const held = taking('long', [long], letGo.promise);
            const waiting = taking('waiting', waits);

            // When - an act on another machine is asked, then the long one ends
            const other = [exclusive('turn'), exclusive('guest:b'), together('steps')];
            await Promise.race([taking('other', other), Bun.sleep(1000)]);
            const during = [...ran];
            letGo.resolve(undefined);
            await Promise.all([held, waiting]);

            // Then - the other machine was served meanwhile, and the one that waited ran after
            expect([during, ran]).toStrictEqual([['other'], ['other', 'long', 'waiting']]);
        },
    );

    test('an act refused after its wait lets the next one pass, while the one it waited for still holds', async () => {
        // Given - an act that holds a key, one that waits 50 ms for that key and another, and a third behind it
        const one = new One();
        const letGo = Promise.withResolvers<undefined>();
        const ran: string[] = [];
        const taking = async (name: string, words: readonly string[], turn?: Bound) => {
            const keys = words.map((word) => ({ name: word, shared: false }));
            await one.under(
                keys,
                async () => {
                    ran.push(name);
                    await (name === 'first' ? letGo.promise : undefined);
                },
                { name, now: () => 0, turn },
            );
        };
        const first = taking('first', ['held']);
        const refused = settled(taking('second', ['held', 'free'], brief));
        const third = taking('third', ['free']);
        await Bun.sleep(5);
        const before = [...ran];

        // When - the second is refused at the end of its wait, the first still holding
        const answer = await refused;
        await Bun.sleep(20);
        const after = [...ran];
        letGo.resolve(undefined);
        await Promise.all([first, third]);

        // Then - the third ran as the second left, not as the first ended
        expect(before).toStrictEqual(['first']);
        expect(said(answer)).toContain('engine.busy: another act, under way since');
        expect(after).toStrictEqual(['first', 'third']);
    });

    test('an act on a machine being copied is told which machine, what holds it and how to stop it, never that the engine takes no call', async () => {
        // Given - a copy into dev held until let go, and a wait of 50 ms for keys
        const letGo = Promise.withResolvers<undefined>();
        const [copy, stop] = guarded(new One(), background(), {
            calls: [
                holding('machines.cp', ['source', 'destination'], letGo.promise, []),
                quick('machines.stop', ['machine'], []),
            ],
            keyed,
            log: kept(),
            now: () => 86_400_000,
            turn: brief,
        });
        const copying = asked(copy, '{"source":"/x/film","destination":"dev:film"}');
        await Bun.sleep(20);

        // When - dev is asked to stop
        const stopped = await settled(stop?.invoke(background(), '{"machine":"dev"}'));
        const refused = from(stopped);
        letGo.resolve(undefined);
        await copying;

        // Then - it is refused in words of dev alone
        expect(refused.message).toBe(holds50('Copying files on dev'));
        expect(refused.mode.when).toBe('another act holds the machine or the image named');
        expect(refused.repair).toContain('or stop it: Ctrl-C');
    });
});
