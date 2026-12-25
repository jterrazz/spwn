import type { Handler } from '@spwn/core/kernel/call/call';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';

import { guarded, One } from '../guarded.ts';
import { holds } from '../held.ts';
import { placesOf } from '../placing.ts';
import { kept } from './__setup__/ground.ts';
import { leaked, names, naming, settled } from './__setup__/specimens.ts';

const words = ['source', 'destination', 'name', 'machine', 'overwrite'];

// value: the calls served over one lock table, a copy that lasts until it is let go, and what each said as it began.
function engine(...others: readonly string[]) {
    const letGo = Promise.withResolvers<undefined>();
    const ran: string[] = [];
    const copy = naming('machines.cp', words, async () => {
        ran.push('machines.cp');
        await letGo.promise;
        return 'machines.cp';
    });
    const beside = others.map((name) =>
        naming(name, words, async () => {
            ran.push(name);
            return await Promise.resolve(name);
        }),
    );
    const one = new One();
    const calls = guarded(one, background(), {
        calls: [{ ...copy, meta: () => ({ ...copy.meta(), halts: true }) }, ...beside],
        keyed: holds(names),
        log: kept(),
        now: () => 0,
        turn: {
            grace: 50,
            wait: async () => {
                await Bun.sleep(60);
            },
        },
    });
    return { calls, letGo, ran };
}

async function asked(handler: Handler | undefined, input: object, context = background()) {
    const answer = await settled(handler?.invoke(context, JSON.stringify(input)));
    return answer instanceof Error ? answer.message.split(':')[0] : answer;
}

const busy = 'engine.busy';
const copied = 'machines.cp';
const refused = [busy, copied];

// value: what a copy is answered when it is asked while a first one lasts, then what the first is.
async function met(first: object, second: object): Promise<readonly unknown[]> {
    const { calls, letGo } = engine();
    const lasting = asked(calls[0], first);
    await Bun.sleep(10);
    const other = asked(calls[0], second);
    await Bun.sleep(100);
    letGo.resolve(undefined);
    return [await other, await lasting];
}

const into = { destination: 'dev:~/', source: '/Users/someone/report.pdf' };

// invariant: a copy holds the machines it names and the place it lands at, and nothing else.
describe('placing', () => {
    test('an act on another machine runs beside a copy, and one on its machine waits', async () => {
        // Given - a copy into dev that lasts
        const { calls, letGo } = engine('machines.exec', 'machines.stop');
        const copying = asked(calls[0], into);
        await Bun.sleep(10);

        // When - a command runs on another machine, and that one and the copy's are stopped
        const said = await Promise.all([
            asked(calls[1], { machine: 'lab', name: 'lab' }),
            asked(calls[2], { machine: 'far' }),
            asked(calls[2], { machine: 'dev' }),
        ]);
        letGo.resolve(undefined);

        // Then - the other machine never waited, and the copy's own is held to its end
        expect([said, await copying]).toStrictEqual([
            ['machines.exec', 'machines.stop', 'engine.busy'],
            'machines.cp',
        ]);
    });

    test.each([
        ['lands on what another lands on', '/Users/me/site', '/Users/me/site', busy],
        ['lands below what another lands on', '/Users/me/site/', '/Users/me/site/assets', busy],
        ['lands above what another lands on', '/Users/me/site/assets', '/Users/me/site', busy],
        ['lands beside it', '/Users/me/site', '/Users/me/site-2', copied],
        ['lands through a climb', '/Users/me/site', '/Users/me/x/../site/a', busy],
        ['lands under other capitals', '/Users/me/Site', '/users/ME/site/a', busy],
        ['lands under another accent form', '/Users/me/caf\u00E9', '/Users/me/cafe\u0301/a', busy],
        ['lands from a folder it does not say', '/Users/me/site', './site', busy],
    ])('a copy that %s waits for it only when they meet', async (_, first, second, expected) => {
        // Given - a copy out of dev that lasts, and one out of lab
        const said = await met(
            { destination: first, source: 'dev:~/a' },
            { destination: second, source: 'lab:~/a' },
        );

        // Then - one place is written by one copy at a time
        expect(said).toStrictEqual([expected, copied]);
    });

    // invariant: a folder read as it is replaced would arrive as a mix of old files and new ones, and be told copied.
    test.each([
        ['the folder read', '/Users/me/site', '/Users/me/site', busy],
        ['a folder above it', '/Users/me/site/assets', '/Users/me/site', busy],
        ['a file below it', '/Users/me/site', '/Users/me/site/assets/a.png', busy],
        ['a folder above it, by a climb', '/Users/me/x/../site/assets', '/Users/me/site', busy],
        ['a folder above it, in capitals', '/Users/me/site/assets', '/Users/me/SITE', busy],
        ['a file below the disk whole', '/', '/Users/me/site', busy],
        ['the folder beside it', '/Users/me/site/assets', '/Users/me/site/images', copied],
    ])(
        'no copy lands on %s while it is read, in either order',
        async (_, read, landed, expected) => {
            // Given - a copy into dev that reads this Mac, and one out of lab that lands on it
            const reading = { destination: 'dev:~/', source: read };
            const landing = { destination: landed, source: 'lab:~/a' };

            // When - each is asked while the other lasts
            const said = [await met(reading, landing), await met(landing, reading)];

            // Then - the second waits for the first wherever the two meet
            expect(said).toStrictEqual([
                [expected, copied],
                [expected, copied],
            ]);
        },
    );

    test('a folder of a machine is not read while a folder above it is replaced', async () => {
        // Given - a copy that replaces a folder of dev, and one that reads a folder in it, by a link or a climb
        const landing = { destination: 'dev:~/site', source: '/Users/me/site' };
        const paths = ['dev:~/site/assets', 'dev:~/link/assets', 'dev:~/x/../site/assets'];

        // When - each reading is asked while the landing lasts, and the other way round
        const said = await Promise.all(
            paths.flatMap((source) => {
                const reading = { destination: '/Users/me/out', source };
                return [met(landing, reading), met(reading, landing)];
            }),
        );

        // Then - the machine is one place, however its folder is spelled
        expect(said).toStrictEqual(paths.flatMap(() => [refused, refused]));
    });

    test('a copy cancelled as it waits for its machine never runs', async () => {
        // Given - a copy into dev that lasts, and a second one that waits for it
        const { calls, letGo, ran } = engine();
        const copying = asked(calls[0], into);
        await Bun.sleep(10);
        const [context, cancel] = withCancel(background());
        const waiting = asked(calls[0], into, context);
        await Bun.sleep(10);

        // When - the second is cancelled
        cancel();
        const said = await waiting;
        letGo.resolve(undefined);
        await copying;

        // Then - it is told so, and it ran nothing
        expect([said, ran]).toStrictEqual(['engine.cancelled-queued', ['machines.cp']]);
    });

    test('a second build of one image begins once the first, cancelled, was undone', async () => {
        // Given - a build that undoes what it made once it is cancelled, and a second one of the same image
        const [context, cancel] = withCancel(background());
        const undone = Promise.withResolvers<undefined>();
        const told: string[] = [];
        const build = naming('images.build', ['machinefile'], async () => {
            told.push('begun');
            if (told.length === 1) {
                await undone.promise;
                told.push('undone');
                throw leaked.of('dev');
            }
            return await Promise.resolve('images.build');
        });
        const calls = guarded(new One(), background(), {
            calls: [build],
            keyed: holds(names),
            log: kept(),
            now: () => 0,
        });
        const dev = { machinefile: 'machines/dev.yaml' };
        const first = asked(calls[0], dev, context);
        await Bun.sleep(10);
        const second = asked(calls[0], dev);

        // When - the first is cancelled, and takes a while to be undone
        cancel();
        await Bun.sleep(20);
        const meanwhile = [...told];
        undone.resolve(undefined);

        // Then - the second waited for the whole of it, then ran
        expect([meanwhile, await first, await second, told]).toStrictEqual([
            ['begun'],
            leaked.code,
            'images.build',
            ['begun', 'undone', 'begun'],
        ]);
    });

    // invariant: a turn freed twice would let two copies into one machine at once.
    test('a copy whose machine is lost as it is cancelled frees its machine once, for one copy at a time', async () => {
        // Given - a copy into dev that fails as it is cancelled, and two more that wait for the machine
        const [context, cancel] = withCancel(background());
        const died = Promise.withResolvers<undefined>();
        let [asks, inside, most] = [0, 0, 0];
        const copy = naming(copied, words, async () => {
            asks += 1;
            if (asks === 1) {
                await died.promise;
            }
            inside += 1;
            most = Math.max(most, inside);
            await Bun.sleep(5);
            inside -= 1;
            return copied;
        });
        const calls = guarded(new One(), background(), {
            calls: [copy],
            keyed: holds(names),
            log: kept(),
            now: () => 0,
        });
        const lasting = asked(calls[0], into, context);
        await Bun.sleep(10);
        const waiting = [asked(calls[0], into), asked(calls[0], into)];

        // When - the person cancels and the machine is lost at once
        cancel();
        died.reject(new Error('lost'));
        await lasting;
        const said = await Promise.all(waiting);

        // Then - both ran, one after the other
        expect([said, asks, most]).toStrictEqual([[copied, copied], 3, 1]);
    });

    test('a place is one spelling, under each folder above it, and none for a machine', () => {
        // Given - ends of a copy
        const ends = ['/a//b/', '/', 'dev:~/x', ''];

        // Then - each names the places it writes
        expect(ends.map(placesOf)).toStrictEqual([
            { above: ['/', '/a'], at: '/a/b' },
            { above: [], at: '/' },
            { above: [] },
            { above: [] },
        ]);
    });
});
