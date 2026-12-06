import { bind } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { phased, stopping } from '@spwn/core/kernel/call/phased';
import { background } from '@spwn/core/kernel/confirmation/context';
import { from } from '@spwn/core/kernel/failure/mode';
import { wire } from '@spwn/core/kernel/schema/schema';

import { guarded, One } from '../guarded.ts';
import { holds, staged } from '../held.ts';
import { Operations } from '../operations.ts';
import { asker, found, lasting, reached, reading } from './__setup__/lasting.ts';
import { read, settled } from './__setup__/specimens.ts';

// value: a gate the proof holds shut until it lets it go, and that says once it was reached.
type Gate = {
    readonly letGo: () => void;
    readonly reached: Promise<undefined>;
    readonly through: () => Promise<void>;
};

function gate(): Gate {
    const shut = Promise.withResolvers<undefined>();
    const come = Promise.withResolvers<undefined>();
    return {
        letGo: () => {
            shut.resolve(undefined);
        },
        reached: come.promise,
        through: async () => {
            come.resolve(undefined);
            await shut.promise;
        },
    };
}

// value: a gate open from the start.
const open: Gate = {
    letGo: () => undefined,
    reached: Promise.resolve(undefined),
    through: async () => {
        await Promise.resolve();
    },
};

const lasts = {
    answers: wire.any(),
    errors: [],
    inputs: { image: { help: 'image', how: 'flag' }, name: { help: 'name', how: 'flag' } },
    lasts: 'operation',
    mark: 'acts',
} as const;

// value: a fetch that counts each time it runs, and holds at its gate.
function fetching(at: Gate, runs: string[]): Handler {
    return bind(
        { ...lasts, example: 'images update', name: 'images.update', summary: 'Fetch.' },
        async (_context, input) => {
            runs.push(`fetch ${input.image}`);
            await at.through();
            return { fetched: [input.image] };
        },
    );
}

// value: a make in the three phases its context hands it, each holding at its own gate, saying in `ran` what it did.
function making(at: { readonly claim: Gate; readonly make: Gate }, ran: string[]): Handler {
    return bind(
        { ...lasts, example: 'machines create', name: 'machines.create', summary: 'Make.' },
        async (context, input) => {
            const phases = phased(context);
            const id = await phases.claimed(async () => {
                ran.push(`claim ${input.name}`);
                await at.claim.through();
                return input.name;
            });
            await phases.fetched(input.image);
            return await phases.made({ id, image: input.image }, async () => {
                ran.push(`make ${id}`);
                await at.make.through();
                return id;
            });
        },
    );
}

// value: a make that says its token, claims, follows its fetch, and, when that fails, takes its record back under the
// phase that undoes it.
function tokened(ran: string[]): Handler {
    return bind(
        { ...lasts, example: 'machines create', name: 'machines.create', summary: 'Make.' },
        async (context, input) => {
            const phases = phased(context);
            ran.push(`token ${phases.token}`);
            await phases.claimed(async () => {
                ran.push(`claim ${input.name}`);
                return await Promise.resolve(input.name);
            });
            try {
                await phases.fetched(input.image);
            } catch (error) {
                await phases.undone(async () => {
                    ran.push(`undone ${input.name}`);
                    return await Promise.resolve();
                });
                throw error;
            }
            return input.name;
        },
    );
}

// value: a fetch that holds at its gate, then fails as the registry did not answer.
function failing(at: Gate): Handler {
    return bind(
        { ...lasts, example: 'images update', name: 'images.update', summary: 'Fetch.' },
        async () => {
            await at.through();
            throw new Error('the registry did not answer');
        },
    );
}

// value: a make that says why the fetch it followed failed, none when it did not.
function told(ran: string[]): Handler {
    return bind(
        { ...lasts, example: 'machines create', name: 'machines.create', summary: 'Make.' },
        async (context, input) => {
            const phases = phased(context);
            const failed = await phases.fetched(input.image);
            ran.push(`${input.name}: ${failed instanceof Error ? failed.message : 'none'}`);
            return input.name;
        },
    );
}

// value: a delete of a machine not made, which stops the make its record names by the token handed.
const dropping = bind(
    {
        answers: wire.any(),
        errors: [],
        example: 'machines delete',
        inputs: { token: { help: 'token', how: 'flag' } },
        mark: 'acts',
        name: 'machines.delete',
        summary: 'Delete.',
    },
    async (context, input) => {
        stopping(context)(input.token);
        return await Promise.resolve(`deleted ${input.token}`);
    },
);

// value: a quick act on a machine, which answers its name once it holds its keys.
const stop = bind(
    {
        answers: wire.any(),
        errors: [],
        example: 'machines stop',
        inputs: { machine: { help: 'machine', how: 'flag' } },
        mark: 'acts',
        name: 'machines.stop',
        summary: 'Stop.',
    },
    async (_context, input) => await Promise.resolve(`stopped ${input.machine}`),
);

// value: an engine over one lock table whose build pins macos alone, its make staged, the reads and the quick acts
// bounded to 50 ms.
function engine(calls: readonly Handler[], registry: Operations): readonly Handler[] {
    const named = { idOf: (name: string) => name.toLowerCase(), pinned: ['macos'] };
    return guarded(new One(), background(), {
        calls: [...calls, stop, read('status', async () => await Promise.resolve('read'))],
        keyed: holds(named),
        log: { write: () => undefined },
        now: () => 0,
        operations: registry,
        staged: staged(named),
        turn: {
            grace: 50,
            wait: async (ms) => {
                await Bun.sleep(ms);
            },
        },
    });
}

// value: what a call answered, or the code it was refused with, and whether within 200 ms of being asked.
async function timed(handler: Handler, input: string): Promise<readonly [unknown, boolean]> {
    const start = Bun.nanoseconds();
    const answer = await settled(handler.invoke(background(), input));
    const said = answer instanceof Error ? from(answer).mode.code : answer;
    return [said, Bun.nanoseconds() - start < 200_000_000];
}

function sorted(registry: Operations): readonly string[] {
    return registry
        .list()
        .map((one) => `${one.call} ${one.state}`)
        .toSorted();
}

// invariant: a make runs in three phases that hold no key between them (plan amendment 174, JUDGEMENT-2026-12-05
// section 1.4): its claim and its make under their keys, its absent image's fetch holding nothing, followed as one
// operation by every make that needs it, so a make never waits behind a fetch's keys and a read never waits for a make.
describe('staged', () => {
    test('testTwoMakesFromAnAbsentImageShareOneFetch: two makes from macos asked at once run one fetch, then each is made', async () => {
        // Given - a fetch of macos held at its gate, and two makes from it
        const registry = new Operations({ now: () => 0 });
        const fetch = gate();
        const runs: string[] = [];
        const ran: string[] = [];
        const calls = engine(
            [fetching(fetch, runs), making({ claim: open, make: open }, ran)],
            registry,
        );
        const create = found(calls, 'machines.create');

        // When - dev and lab are made from macos at once, and the fetch is let go once it holds
        const made = Promise.all([
            create.invoke(asker([], reading), '{"name":"dev","image":"macos"}'),
            create.invoke(asker([], reading), '{"name":"lab","image":"macos"}'),
        ]);
        await fetch.reached;
        await Bun.sleep(20);
        const during = [...runs];
        fetch.letGo();

        // Then - one fetch ran, as one operation, and both machines were made after it
        expect([await made, during, runs, ran.toSorted(), sorted(registry)]).toStrictEqual([
            ['dev', 'lab'],
            ['fetch macos'],
            ['fetch macos'],
            ['claim dev', 'claim lab', 'make dev', 'make lab'],
            ['images.update done', 'machines.create done', 'machines.create done'],
        ]);
    });

    test('a make from an image the owner is fetching claims its name at once, follows that fetch, and runs no other', async () => {
        // Given - a fetch of macos the owner asked, held at its gate
        const registry = new Operations({ now: () => 0 });
        const fetch = gate();
        const runs: string[] = [];
        const ran: string[] = [];
        const calls = engine(
            [fetching(fetch, runs), making({ claim: open, make: open }, ran)],
            registry,
        );
        const fetched = found(calls, 'images.update').invoke(
            asker([], reading),
            '{"image":"macos"}',
        );
        await fetch.reached;

        // When - dev is made from macos while the fetch holds, then the fetch is let go
        const made = found(calls, 'machines.create').invoke(
            asker([], reading),
            '{"name":"dev","image":"macos"}',
        );
        await Bun.sleep(50);
        const during = [...ran];
        fetch.letGo();

        // Then - dev was claimed while the fetch held, made once it ended, and the fetch ran once
        expect([during, await made, await fetched, runs, ran]).toStrictEqual([
            ['claim dev'],
            'dev',
            { fetched: ['macos'] },
            ['fetch macos'],
            ['claim dev', 'make dev'],
        ]);
    });

    test('testReadsAnswerInEveryPhaseOfAMake: a read answers within 200 ms while the claim, the fetch and the make each hold, and a stop of another machine runs during the fetch', async () => {
        // Given - a make of dev from macos whose claim, fetch and make each hold at their gate
        const registry = new Operations({ now: () => 0 });
        const at = { claim: gate(), fetch: gate(), make: gate() };
        const calls = engine(
            [fetching(at.fetch, []), making({ claim: at.claim, make: at.make }, [])],
            registry,
        );
        const status = found(calls, 'specimen.status');
        const made = found(calls, 'machines.create').invoke(
            asker([], reading),
            '{"name":"dev","image":"macos"}',
        );

        // When - a read is asked in each phase, and a stop of b during the fetch
        await at.claim.reached;
        const claiming = await timed(status, '{}');
        at.claim.letGo();
        await at.fetch.reached;
        const fetchingRead = await timed(status, '{}');
        const stopped = await timed(found(calls, 'machines.stop'), '{"machine":"b"}');
        at.fetch.letGo();
        await at.make.reached;
        const makingRead = await timed(status, '{}');
        at.make.letGo();

        // Then - every read answered at once, the stop ran beside the fetch, and dev was made
        expect([claiming, fetchingRead, stopped, makingRead, await made]).toStrictEqual([
            ['read', true],
            ['read', true],
            ['stopped b', true],
            ['read', true],
            'dev',
        ]);
    });

    test('a make claims and makes only once the turn is free, and follows its fetch holding none', async () => {
        // Given - a delete that holds the turn until let go, and a make of dev from macos whose fetch holds at its gate
        const registry = new Operations({ now: () => 0 });
        const fetch = gate();
        const ran: string[] = [];
        const first = lasting('machines.delete', false, 'deleted');
        const second = lasting('machines.restart', false, 'restarted');
        const calls = engine(
            [
                fetching(fetch, []),
                making({ claim: open, make: open }, ran),
                first.handler,
                second.handler,
            ],
            registry,
        );
        const deleting = found(calls, 'machines.delete').invoke(background(), '{"name":"b"}');
        await first.started;

        // When - dev is made while a delete holds the turn, it ends, and a restart takes the turn during the fetch
        const made = found(calls, 'machines.create').invoke(
            asker([], reading),
            '{"name":"dev","image":"macos"}',
        );
        await Bun.sleep(50);
        const beforeClaim = [...ran];
        first.release();
        await deleting;
        await fetch.reached;
        const restarting = found(calls, 'machines.restart').invoke(background(), '{"name":"b"}');
        await second.started;
        fetch.letGo();
        await Bun.sleep(50);
        const beforeMake = [...ran];
        second.release();

        // Then - the claim waited for the delete, the restart ran during the fetch, and the make waited for the restart
        expect([beforeClaim, beforeMake, await restarting, await made, ran]).toStrictEqual([
            [],
            ['claim dev'],
            'restarted',
            'dev',
            ['claim dev', 'make dev'],
        ]);
    });

    test('a make cancelled while it follows a shared fetch ends cancelled, and the fetch and the other make go on', async () => {
        // Given - two makes from macos following one fetch held at its gate
        const registry = new Operations({ now: () => 0 });
        const fetch = gate();
        const runs: string[] = [];
        const calls = engine(
            [fetching(fetch, runs), making({ claim: open, make: open }, [])],
            registry,
        );
        const create = found(calls, 'machines.create');
        const dev = settled(create.invoke(asker([], reading), '{"name":"dev","image":"macos"}'));
        await fetch.reached;
        const lab = create.invoke(asker([], reading), '{"name":"lab","image":"macos"}');
        await Bun.sleep(20);

        // When - dev's operation is cancelled, then the fetch is let go
        const devs = registry.list().find((one) => one.target.name === 'dev');
        registry.cancel(devs?.id ?? '');
        const cancelled = from(await dev).mode.code;
        fetch.letGo();

        // Then - dev ended cancelled, lab was made, and the fetch ran once to its end
        expect([cancelled, await lab, runs, sorted(registry)]).toStrictEqual([
            'engine.cancelled-queued',
            'lab',
            ['fetch macos'],
            ['images.update done', 'machines.create cancelled', 'machines.create done'],
        ]);
        await reached(registry, 'done');
    });

    test("a make's phases carry its operation's id as its token; a delete stops the make of that token alone, which takes its record back under its claim's keys", async () => {
        // Given - a make of dev from macos following a fetch held at its gate, saying its token and what it undid
        const registry = new Operations({ now: () => 0 });
        const fetch = gate();
        const runs: string[] = [];
        const ran: string[] = [];
        const calls = engine([fetching(fetch, runs), tokened(ran), dropping], registry);
        const dev = settled(
            found(calls, 'machines.create').invoke(
                asker([], reading),
                '{"name":"dev","image":"macos"}',
            ),
        );
        await fetch.reached;
        await Bun.sleep(20);
        const ids = Object.fromEntries(registry.list().map((one) => [one.call, one.id]));
        const drop = found(calls, 'machines.delete');

        // When - a delete stops the fetch's token, then the make's, and the fetch is let go
        await drop.invoke(background(), JSON.stringify({ token: ids['images.update'] }));
        await drop.invoke(background(), JSON.stringify({ token: ids['machines.create'] }));
        const cancelled = from(await dev).mode.code;
        fetch.letGo();
        await reached(registry, 'done');

        // Then - the token was the make's id; the make alone ended cancelled, its record taken back; the fetch went on
        expect([ran, cancelled, runs, sorted(registry)]).toStrictEqual([
            [`token ${ids['machines.create'] ?? ''}`, 'claim dev', 'undone dev'],
            'engine.cancelled-queued',
            ['fetch macos'],
            ['images.update done', 'machines.create cancelled'],
        ]);
    });

    test('two makes that follow one fetch that fails are each told why it failed', async () => {
        // Given - a fetch of macos that holds at its gate, then fails
        const registry = new Operations({ now: () => 0 });
        const fetch = gate();
        const ran: string[] = [];
        const calls = engine([failing(fetch), told(ran)], registry);
        const create = found(calls, 'machines.create');

        // When - dev, then lab, are made from macos, and the fetch is let go
        const dev = create.invoke(asker([], reading), '{"name":"dev","image":"macos"}');
        await fetch.reached;
        const lab = create.invoke(asker([], reading), '{"name":"lab","image":"macos"}');
        await Bun.sleep(20);
        fetch.letGo();

        // Then - dev, which started the fetch, has its failure; lab, which followed it, how its operation ended
        expect([await dev, await lab, ran.toSorted()]).toStrictEqual([
            'dev',
            'lab',
            [
                'dev: the registry did not answer',
                'lab: Fetching macos ended failed (internal)',
            ],
        ]);
    });
});
