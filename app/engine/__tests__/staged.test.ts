import { bind } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { phased } from '@spwn/core/kernel/call/phased';
import { stopping } from '@spwn/core/kernel/call/stopped';
import { background } from '@spwn/core/kernel/confirmation/context';
import { from } from '@spwn/core/kernel/failure/mode';
import { wire } from '@spwn/core/kernel/schema/schema';

import { Operations } from '../operations.ts';
import type { Operation } from '../registry.ts';
import { asker, found, lasting, reached, reading } from './__setup__/lasting.ts';
import { settled } from './__setup__/specimens.ts';
import { engine, fetching, gate, lasts, open, sorted } from './__setup__/staged.ts';
import type { Gate } from './__setup__/staged.ts';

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
                    await Promise.resolve();
                });
                throw error;
            }
            return input.name;
        },
    );
}

// value: a make whose claim finds its name's id held and takes the next one free, `<id>-2`, or refuses a name taken
// whole, as the core's claim does; it holds at its make's gate.
function clashing(at: Gate): Handler {
    return bind(
        { ...lasts, example: 'machines create', name: 'machines.create', summary: 'Make.' },
        async (context, input) => {
            const phases = phased(context);
            const id = await phases.claimed(async () => {
                if (input.name === 'Dev') {
                    throw new Error('machine.taken: Dev');
                }
                return await Promise.resolve(`${input.name.toLowerCase().replaceAll('_', '-')}-2`);
            });
            return await phases.made({ id, image: input.image }, async () => {
                await at.through();
                return id;
            });
        },
    );
}

// value: the target each operation line told names, in the order told.
function targets(lines: readonly unknown[]): readonly string[] {
    return lines.map((line) => {
        const target: unknown =
            typeof line === 'object' && line !== null && 'target' in line ? line.target : undefined;
        return typeof target === 'object' && target !== null && 'name' in target
            ? String(target.name)
            : '';
    });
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

// value: what a call answered, or the code it was refused with, and whether within 200 ms of being asked.
async function timed(handler: Handler, input: string): Promise<readonly [unknown, boolean]> {
    const start = Bun.nanoseconds();
    const answer = await settled(handler.invoke(background(), input));
    const said = answer instanceof Error ? from(answer).mode.code : answer;
    return [said, Bun.nanoseconds() - start < 200_000_000];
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
        const fetchAfter = sorted(registry);
        await drop.invoke(background(), JSON.stringify({ token: ids['machines.create'] }));
        const cancelled = from(await dev).mode.code;
        fetch.letGo();
        await reached(registry, 'done');

        // Then - the token was the make's id; the make alone ended cancelled, its record taken back; the fetch went on
        expect([fetchAfter, ran, cancelled, runs, sorted(registry)]).toStrictEqual([
            ['images.update running', 'machines.create running'],
            [`token ${ids['machines.create'] ?? ''}`, 'claim dev', 'undone dev'],
            'engine.cancelled-queued',
            ['fetch macos'],
            ['images.update done', 'machines.create cancelled'],
        ]);
    });

    // invariant: LA-L4 finding 1: the window places a make by its operation's target, so the target is the id the
    // invariant: claim took, never the one the name folds to, which may be a machine the owner already has.
    test('a make whose name folds to a held id is acked under the id its claim took, never the held one', async () => {
        // Given - a make of dev_linux, whose fold dev-linux another machine holds, held at its make
        const registry = new Operations({ now: () => 0 });
        const make = gate();
        const lines: unknown[] = [];
        const calls = engine([fetching(open, []), clashing(make)], registry);

        // When - dev_linux is made from an image held
        const made = found(calls, 'machines.create').invoke(
            asker(lines, reading),
            '{"name":"dev_linux","image":"linux"}',
        );
        await make.reached;
        const during = {
            listed: registry.list().map((one) => one.target.name),
            told: targets(lines),
        };
        make.letGo();

        // Then - every line and the registry name dev-linux-2, the id the claim took
        expect([
            during,
            await made,
            targets(lines).every((one) => one === 'dev-linux-2'),
        ]).toStrictEqual([
            { listed: ['dev-linux-2'], told: ['dev-linux-2', 'dev-linux-2'] },
            'dev-linux-2',
            true,
        ]);
    });

    test('a make whose name is taken is refused at its claim before any line, and leaves no operation', async () => {
        // Given - a make of Dev, a name another machine holds
        const registry = new Operations({ now: () => 0 });
        const lines: unknown[] = [];
        const calls = engine([fetching(open, []), clashing(open)], registry);

        // When - Dev is made
        const refused = await settled(
            found(calls, 'machines.create').invoke(
                asker(lines, reading),
                '{"name":"Dev","image":"linux"}',
            ),
        );

        // Then - it is refused with no line told and no operation registered
        expect([
            String(refused).endsWith('machine.taken: Dev'),
            lines,
            registry.list(),
        ]).toStrictEqual([true, [], []]);
    });

    // invariant: LA-L4 read finding 5: a make waiting for the turn is an operation at once, queued, cancellable and
    // invariant: listed, so the tray can cancel it and a quit counts it; its target names no machine until its claim
    // invariant: took one, and its asker is told nothing before that claim.
    test('a make waiting for the turn is listed queued and cancellable at once, before its claim, and its asker told nothing', async () => {
        // Given - a delete that holds the turn until let go
        const registry = new Operations({ now: () => 0 });
        const ran: string[] = [];
        const lines: unknown[] = [];
        const first = lasting('machines.delete', false, 'deleted');
        const calls = engine(
            [fetching(open, []), making({ claim: open, make: open }, ran), first.handler],
            registry,
        );
        const deleting = found(calls, 'machines.delete').invoke(background(), '{"name":"b"}');
        await first.started;

        // When - dev is made while the delete holds the turn, then its operation is cancelled
        const made = settled(
            found(calls, 'machines.create').invoke(
                asker(lines, reading),
                '{"name":"dev","image":"macos"}',
            ),
        );
        await Bun.sleep(50);
        const makes = registry.list().filter((one) => one.call === 'machines.create');
        const waiting = makes.map((one) => ({
            cancellable: one.cancellable,
            label: one.label,
            state: one.state,
            target: one.target,
        }));
        registry.cancel(makes[0]?.id ?? '');
        const cancelled = from(await made).mode.code;
        first.release();
        await deleting;

        // Then - the make was listed queued with no machine named, ended cancelled unclaimed, its asker told no line
        const ended = sorted(registry).filter((one) => one.startsWith('machines.create'));
        expect([waiting, cancelled, ran, lines, ended]).toStrictEqual([
            [
                {
                    cancellable: true,
                    label: 'Making a new machine',
                    state: 'queued',
                    target: { kind: 'machine', name: '' },
                },
            ],
            'engine.cancelled-queued',
            [],
            [],
            ['machines.create cancelled'],
        ]);
    });

    test('a make that waited for the turn is acked under its claimed id, the one operation it was listed as', async () => {
        // Given - a delete that holds the turn until let go, and a make of dev asked behind it
        const registry = new Operations({ now: () => 0 });
        const lines: unknown[] = [];
        const first = lasting('machines.delete', false, 'deleted');
        const calls = engine(
            [fetching(open, []), making({ claim: open, make: open }, []), first.handler],
            registry,
        );
        const deleting = found(calls, 'machines.delete').invoke(background(), '{"name":"b"}');
        await first.started;
        const made = found(calls, 'machines.create').invoke(
            asker(lines, reading),
            '{"name":"dev","image":"macos"}',
        );
        await Bun.sleep(50);
        const makes = (): readonly Operation[] =>
            registry.list().filter((one) => one.call === 'machines.create');
        const queued = makes().map((one) => one.id);

        // When - the delete lets go of the turn
        first.release();
        await deleting;

        // Then - the one operation, by the same id, was acked and ended under dev, every line naming dev
        expect([
            await made,
            makes().map((one) => [one.id, one.label, one.target.name, one.state]),
            targets(lines).every((one) => one === 'dev') && lines.length > 0,
        ]).toStrictEqual(['dev', [[queued[0], 'Making dev', 'dev', 'done']], true]);
    });

    test('a make waiting for the turn whose name is then taken is told its watchers failed and leaves no operation', async () => {
        // Given - a delete that holds the turn, and a watcher of every change
        const registry = new Operations({ now: () => 0 });
        const seen: string[] = [];
        registry.watched((one) => {
            if (one.call === 'machines.create') {
                seen.push(`${one.state} ${one.target.name}`);
            }
        });
        const lines: unknown[] = [];
        const first = lasting('machines.delete', false, 'deleted');
        const calls = engine([fetching(open, []), clashing(open), first.handler], registry);
        const deleting = found(calls, 'machines.delete').invoke(background(), '{"name":"b"}');
        await first.started;

        // When - Dev, a name taken, is made behind the delete, which then lets go
        const refused = settled(
            found(calls, 'machines.create').invoke(
                asker(lines, reading),
                '{"name":"Dev","image":"linux"}',
            ),
        );
        await Bun.sleep(50);
        const makes = (): readonly Operation[] =>
            registry.list().filter((one) => one.call === 'machines.create');
        const during = makes().length;
        first.release();
        await deleting;

        // Then - listed while it waited, refused with no line, told failed, and gone from the registry
        expect([
            during,
            String(await refused).endsWith('machine.taken: Dev'),
            lines,
            seen,
            makes(),
        ]).toStrictEqual([1, true, [], ['queued ', 'failed '], []]);
    });
});
