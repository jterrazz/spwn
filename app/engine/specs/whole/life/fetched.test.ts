import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { placed } from '../__setup__/homes.ts';
import { answers, endedWithin, opened, soon, unmade } from '../__setup__/homes.ts';
import { call, madeByHand } from '../__setup__/life.ts';
import { codeOf, heldPast, operationsIn, pullHeld, pulls } from './__setup__/pulled.ts';

afterAll(async () => {
    await unmade();
});

// value: whether a line asked of the engine answered, and whether the held pull of macos still held once it had; the
// pull ends only once the proof writes `release`, so a read that waited on it answers only past the hang guard.
async function whileHeld(
    place: ReturnType<typeof placed>,
    line: string,
): Promise<readonly boolean[]> {
    const answer = await Promise.race([call(place, line), heldPast(20_000)]);
    return [
        answer.startsWith('{"answer":'),
        !existsSync(join(place.machines, 'vms', 'macos', 'config.json')),
    ];
}

// value: an engine as `pullHeld` opens it; macos is asked, and the proof goes on once its clone holds.
async function fetchingMacos(): Promise<{
    readonly engine: ReturnType<typeof opened>;
    readonly fetching: Promise<string>;
    readonly held: readonly boolean[];
    readonly place: ReturnType<typeof placed>;
    readonly release: string;
}> {
    const { engine, opening, place, release, runs } = await pullHeld();
    const fetching = call(place, '{"call":"images.update","input":{"image":"macos"}}');
    const pulled = await soon(() => pulls(runs) > 0);
    return { engine, fetching, held: [opening, pulled], place, release };
}

// invariant: LONG-ACTIONS section 7 test 2 as L1b holds it, on the built engine: while `images.update` of an image this
// build pins holds in its `tart clone`, the machines, the images and a page are each read, a machine is made from
// another image and answers, and the fetch then ends (plan amendment 160, L1b). A quit or a restart asked
// while it holds asks first, naming it, and confirmed, ends it with an `engine.interrupted` line, never an empty
// connection (plan amendments 162 and 170).
describe('fetched', () => {
    test('testAMachineIsMadeWhileAnImageIsFetched: reads answer and a machine is made from base while a held tart clone fetches macos', async () => {
        // Given - a marked home whose engine's own `tart` holds its pull of macos, asked, until the proof lets it go
        const { engine, fetching, held: ready, place, release } = await fetchingMacos();

        // When - while the clone of macos holds, three reads and a make from base are asked
        const reads = [
            await whileHeld(place, '{"call":"machines.list","input":{}}'),
            await whileHeld(place, '{"call":"images.list","input":{}}'),
            await whileHeld(place, '{"call":"pages.read","input":{"page":"machine/overview"}}'),
        ];
        const made = await Promise.race([
            call(place, '{"call":"machines.create","input":{"name":"dev","image":"base"}}'),
            heldPast(30_000),
        ]);
        const held = !existsSync(join(place.machines, 'vms', 'macos', 'config.json'));
        writeFileSync(release, '', { mode: 0o600 });
        const fetched = await fetching;
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - the pull held while each read answered and dev was made, then macos was fetched
        expect([ready, reads, made, held, fetched, ended]).toStrictEqual([
            [true, true],
            [
                [true, true],
                [true, true],
                [true, true],
            ],
            madeByHand,
            true,
            '{"answer":{"current":[],"fetched":["macos"]}}',
            0,
        ]);
    }, 120_000);

    test('a quit asked while a held tart clone fetches macos names the fetch in its question, and confirmed, ends the fetch with an interrupted line', async () => {
        // Given - a marked home whose engine's own `tart` holds its pull of macos, asked, and never let go
        const { engine, fetching, held, place, release } = await fetchingMacos();

        // When - the plan of a quit is asked, then a quit with no word, then confirmed
        const plan = await call(place, '{"call":"engine.quit","input":{},"planned":true}');
        const asked = await call(place, '{"call":"engine.quit","input":{}}');
        const quit = await call(place, '{"call":"engine.quit","input":{},"confirmed":true}');
        const fetched = await Promise.race([fetching, heldPast(10_000)]);
        const ended = await endedWithin(engine);
        writeFileSync(release, '', { mode: 0o600 });

        // Then - the plan and the question named the fetch, the quit answered, the fetch was interrupted, Spwn closed
        expect([
            held,
            plan.includes(
                'cancel the operations that run now, each told it was interrupted: images.update of macos',
            ),
            codeOf(asked),
            asked.includes('images.update of macos'),
            quit,
            codeOf(fetched),
            ended,
        ]).toStrictEqual([
            [true, true],
            true,
            'confirmation.needed',
            true,
            '{"answer":{"stopped":[]}}',
            'engine.interrupted',
            0,
        ]);
    }, 60_000);

    test('a fetch whose engine was killed as its tart clone held reads interrupted once an engine opens the home again', async () => {
        // Given - a marked home whose engine's own `tart` holds its pull of macos, asked
        const { engine, fetching, held, place, release } = await fetchingMacos();
        const before = await call(place, '{"call":"operations.list","input":{}}');

        // When - the engine is killed, the pull let go, and an engine opens the home again
        engine.kill('SIGKILL');
        await engine.exited;
        writeFileSync(release, '', { mode: 0o600 });
        await fetching;
        const again = opened(place.home, {
            PATH: '/usr/bin:/bin',
            SPWN_MACHINES_HYPERVISOR: 'tart',
        });
        const answering = await soon(async () => await answers(place.socket));
        const listed = await call(place, '{"call":"operations.list","input":{}}');
        await again.stdin.end();
        const ended = await endedWithin(again);

        // Then - running in the first engine, the second reads it interrupted, with no kind the memory keeps
        expect([
            held,
            operationsIn(before).includes('images.update running'),
            answering,
            operationsIn(listed).includes('images.update interrupted'),
            listed.includes('"kind":"operation"'),
            ended,
        ]).toStrictEqual([[true, true], true, true, true, false, 0]);
    }, 60_000);

    test('testTwoMakesFromAnAbsentImageShareOnePull: two makes from macos asked while it is absent run one tart pull, the reads answer and both machines read not made during it, then both are made', async () => {
        // Given - a marked home whose engine's own `tart` holds its pull of macos, which this Mac does not hold
        const { engine, opening, place, release, runs } = await pullHeld();

        // When - dev and lab are made from macos at once, and the reads are asked while the pull holds
        const made = Promise.all([
            call(place, '{"call":"machines.create","input":{"name":"dev","image":"macos"}}'),
            call(place, '{"call":"machines.create","input":{"name":"lab","image":"macos"}}'),
        ]);
        const pulled = await soon(() => pulls(runs) > 0);
        const queued = await soon(async () => {
            const listing = await call(place, '{"call":"machines.list","input":{}}');
            return ['dev', 'lab'].every((name) =>
                listing.includes(`{"id":"${name}","name":"${name}","state":"not-made"`),
            );
        });
        const reads = [
            await whileHeld(place, '{"call":"machines.list","input":{}}'),
            await whileHeld(place, '{"call":"images.list","input":{}}'),
            await whileHeld(place, '{"call":"pages.read","input":{"page":"machine/overview"}}'),
        ];
        const navigated = await call(place, '{"call":"navigation.read","input":{}}');
        const during = await call(place, '{"call":"machines.list","input":{}}');
        const needs = await call(place, '{"call":"needs.list","input":{}}');
        const refusals = [
            await call(place, '{"call":"machines.start","input":{"name":"dev"}}'),
            await call(
                place,
                '{"call":"machines.restart","input":{"machine":"dev"},"confirmed":true}',
            ),
            await call(place, '{"call":"storage.show","input":{"machine":"dev"}}'),
        ].map((said) => /"code":"(?<code>[^"]+)"/u.exec(said)?.groups?.code ?? said);
        const held = !existsSync(join(place.machines, 'vms', 'macos', 'config.json'));
        writeFileSync(release, '', { mode: 0o600 });
        const answered = await Promise.race([made, heldPast(30_000)]);
        const listed = await call(place, '{"call":"operations.list","input":{}}');
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - one pull ran, the reads answered during it, both read not made needing nothing, then both were made
        expect([
            opening,
            pulled,
            queued,
            reads,
            navigated.startsWith('{"answer":'),
            refusals,
            held,
            needs.replace(/"at":"20[^"]+Z"/u, '"at":"now"'),
            /"id":"dev","name":"dev","state":"not-made"/u.test(during),
            /"id":"lab","name":"lab","state":"not-made"/u.test(during),
            answered,
            pulls(runs),
            operationsIn(listed).toSorted(),
            ended,
        ]).toStrictEqual([
            true,
            true,
            true,
            [
                [true, true],
                [true, true],
                [true, true],
            ],
            true,
            ['machine.unmade', 'machine.unmade', 'storage.machine-unmade'],
            true,
            '{"answer":{"needs":[],"counts":[],"at":"now"}}',
            true,
            true,
            [
                '{"answer":{"id":"dev","name":"dev","state":"stopped","disk":50,"system":"macos"}}',
                '{"answer":{"id":"lab","name":"lab","state":"stopped","disk":50,"system":"macos"}}',
            ],
            1,
            [
                'images.update done',
                'machines.create done',
                'machines.create done',
                'machines.restart failed',
                'machines.start failed',
            ],
            0,
        ]);
    }, 120_000);

    test('testAnInterruptedMakeIsNotMadeAndDeleted: a make whose engine was killed while it followed a pull reads not made, its operation interrupted, and is deleted', async () => {
        // Given - a marked home whose engine's own `tart` holds its pull of macos, and a make of dev from it
        const { engine, opening, place, release, runs } = await pullHeld();
        const making = call(
            place,
            '{"call":"machines.create","input":{"name":"dev","image":"macos"}}',
        );
        const pulled = await soon(() => pulls(runs) > 0);

        // When - the engine is killed, the pull let go, an engine opens the home again, and dev is deleted
        engine.kill('SIGKILL');
        await engine.exited;
        await making;
        writeFileSync(release, '', { mode: 0o600 });
        const again = opened(place.home, {
            PATH: '/usr/bin:/bin',
            SPWN_MACHINES_HYPERVISOR: 'tart',
        });
        const answering = await soon(async () => await answers(place.socket));
        const listed = await call(place, '{"call":"machines.list","input":{}}');
        const operations = await call(place, '{"call":"operations.list","input":{}}');
        const deleted = await call(
            place,
            '{"call":"machines.delete","input":{"name":"dev"},"confirmed":true,"typed":"dev"}',
        );
        const after = await call(place, '{"call":"machines.list","input":{}}');
        await again.stdin.end();
        const ended = await endedWithin(again);

        // Then - dev reads not made, its make interrupted; its delete answers and the fleet no longer holds it
        expect([
            opening,
            pulled,
            answering,
            listed.includes('{"id":"dev","name":"dev","state":"not-made"}'),
            operationsIn(operations).includes('machines.create interrupted'),
            deleted,
            after.startsWith('{"answer":{"machines":['),
            after.includes('"id":"dev"'),
            ended,
        ]).toStrictEqual([
            true,
            true,
            true,
            true,
            true,
            '{"answer":{"id":"dev","name":"dev"}}',
            true,
            false,
            0,
        ]);
    }, 60_000);

    test('a restart asked while a held tart clone fetches macos names the fetch in its question, and confirmed, ends the fetch with an interrupted line and answers again', async () => {
        // Given - a marked home whose engine's own `tart` holds its pull of macos, asked, and never let go
        const { engine, fetching, held, place, release } = await fetchingMacos();

        // When - a restart is asked with no word, then confirmed, and the engine is asked again once it answers
        const asked = await call(place, '{"call":"engine.restart","input":{}}');
        const restarted = await call(
            place,
            '{"call":"engine.restart","input":{},"confirmed":true}',
        );
        const fetched = await Promise.race([fetching, heldPast(10_000)]);
        const again = await soon(async () => await answers(place.socket));
        const listed = await call(place, '{"call":"images.list","input":{}}');
        await engine.stdin.end();
        const ended = await endedWithin(engine);
        writeFileSync(release, '', { mode: 0o600 });

        // Then - the question named the fetch, the restart answered, the fetch was interrupted, the engine answers again
        expect([
            held,
            codeOf(asked),
            asked.includes('images.update of macos'),
            restarted.startsWith('{"answer":{"pid":'),
            codeOf(fetched),
            again,
            listed.startsWith('{"answer":'),
            ended,
        ]).toStrictEqual([
            [true, true],
            'confirmation.needed',
            true,
            true,
            'engine.interrupted',
            true,
            true,
            0,
        ]);
    }, 60_000);
});
