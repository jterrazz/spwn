import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { answers, endedWithin, homed, opened, placed, soon, unmade } from '../__setup__/homes.ts';
import { call, guests, marked, ownTart } from '../__setup__/life.ts';

afterAll(async () => {
    await unmade();
});

// value: what a call still unanswered once the proof stopped waiting for it says.
async function heldPast(ms: number): Promise<string> {
    await Bun.sleep(ms);
    return 'held';
}

// value: the emulated `tart` of the proof, whose pull from the registry holds until the file `release` exists.
function pulling(runs: string, release: string): string {
    const to = "at(args[2] ?? '')";
    return guests(runs).replace(
        "case 'clone': {",
        `case 'clone': { if ((args[1] ?? '').startsWith('ghcr.io/')) { while (!existsSync(${JSON.stringify(release)})) { Bun.sleepSync(20); } mkdirSync(${to}, { mode: 0o700, recursive: true }); writeFileSync(join(${to}, 'config.json'), '{"os":"darwin"}', { mode: 0o600 }); break; }`,
    );
}

// value: whether a line asked of the engine answered, and within 500 ms of being asked.
async function quickly(
    place: ReturnType<typeof placed>,
    line: string,
): Promise<readonly boolean[]> {
    const asked = Bun.nanoseconds();
    const answer = await Promise.race([call(place, line), heldPast(3000)]);
    return [answer.startsWith('{"answer":'), Bun.nanoseconds() - asked < 500_000_000];
}

// value: the code of the failure a line says, or the line itself when it says none.
function codeOf(line: string): string {
    return /^\{"failure":\{"code":"(?<code>[^"]+)"/u.exec(line)?.groups?.code ?? line;
}

// value: an engine of a marked home, a machine image base held, whose own `tart` holds its pull of macos until the
// proof writes `release`, and writes each of its runs to `runs`.
async function pullHeld(): Promise<{
    readonly engine: ReturnType<typeof opened>;
    readonly opening: boolean;
    readonly place: ReturnType<typeof placed>;
    readonly release: string;
    readonly runs: string;
}> {
    const place = placed();
    const runs = join(homed(), 'tart-runs');
    const release = join(place.machines, 'release');
    marked(place.home);
    ownTart(place, pulling(runs, release));
    const base = join(place.machines, 'vms', 'base');
    mkdirSync(base, { mode: 0o700, recursive: true });
    writeFileSync(join(base, 'config.json'), '{"os":"linux"}', { mode: 0o600 });
    const engine = opened(place.home, {
        PATH: '/usr/bin:/bin',
        SPWN_MACHINES_HYPERVISOR: 'tart',
    });
    const opening = await soon(async () => await answers(place.socket));
    return { engine, opening, place, release, runs };
}

// value: the pulls from the registry the engine's own `tart` was asked, as its runs say.
function pulls(runs: string): number {
    return existsSync(runs)
        ? readFileSync(runs, 'utf8')
              .split('\n')
              .filter((run) => run.startsWith('clone ghcr.io/')).length
        : 0;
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
// build pins holds in its `tart clone`, the machines, the images and a page are each read within 500 ms, a machine is
// made from another image and answers, and the fetch then ends (plan amendment 160, L1b). A quit or a restart asked
// while it holds asks first, naming it, and confirmed, ends it with an `engine.interrupted` line, never an empty
// connection (plan amendments 162 and 170).
describe('fetched', () => {
    test('testAMachineIsMadeWhileAnImageIsFetched: reads answer within 500 ms and a machine is made from base while a held tart clone fetches macos', async () => {
        // Given - a marked home whose engine's own `tart` holds its pull of macos, asked, until the proof lets it go
        const { engine, fetching, held: ready, place, release } = await fetchingMacos();

        // When - while the clone of macos holds, three reads and a make from base are asked
        const reads = [
            await quickly(place, '{"call":"machines.list","input":{}}'),
            await quickly(place, '{"call":"images.list","input":{}}'),
            await quickly(place, '{"call":"pages.read","input":{"page":"machine/overview"}}'),
        ];
        const made = await Promise.race([
            call(place, '{"call":"machines.create","input":{"name":"dev","image":"base"}}'),
            heldPast(10_000),
        ]);
        const held = !existsSync(join(place.machines, 'vms', 'macos', 'config.json'));
        writeFileSync(release, '', { mode: 0o600 });
        const fetched = await fetching;
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - the pull held while each read answered within 500 ms and dev was made, then macos was fetched
        expect([ready, reads, made, held, fetched, ended]).toStrictEqual([
            [true, true],
            [
                [true, true],
                [true, true],
                [true, true],
            ],
            '{"answer":{"id":"dev","name":"dev","state":"stopped","disk":50}}',
            true,
            '{"answer":{"current":[],"fetched":["macos"]}}',
            0,
        ]);
    }, 60_000);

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
            /"call":"images\.update".*"state":"running"/u.test(before),
            answering,
            /"call":"images\.update".*"state":"interrupted"/u.test(listed),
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
        await Bun.sleep(300);
        const reads = [
            await quickly(place, '{"call":"machines.list","input":{}}'),
            await quickly(place, '{"call":"images.list","input":{}}'),
            await quickly(place, '{"call":"pages.read","input":{"page":"machine/overview"}}'),
        ];
        const navigated = await call(place, '{"call":"navigation.read","input":{}}');
        const during = await call(place, '{"call":"machines.list","input":{}}');
        const needs = await call(place, '{"call":"needs.list","input":{}}');
        const held = !existsSync(join(place.machines, 'vms', 'macos', 'config.json'));
        writeFileSync(release, '', { mode: 0o600 });
        const answered = await Promise.race([made, heldPast(20_000)]);
        const listed = await call(place, '{"call":"operations.list","input":{}}');
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - one pull ran, the reads answered during it, both read not made needing nothing, then both were made
        expect([
            opening,
            pulled,
            reads,
            navigated.startsWith('{"answer":'),
            held,
            needs,
            /"id":"dev","name":"dev","state":"not-made"/u.test(during),
            /"id":"lab","name":"lab","state":"not-made"/u.test(during),
            answered,
            pulls(runs),
            [...listed.matchAll(/"call":"(?<call>[a-z.]+)"[^}]*"state":"(?<state>[a-z]+)"/gu)]
                .map((one) => `${one.groups?.call ?? ''} ${one.groups?.state ?? ''}`)
                .toSorted(),
            ended,
        ]).toStrictEqual([
            true,
            true,
            [
                [true, true],
                [true, true],
                [true, true],
            ],
            true,
            true,
            '{"answer":{"needs":[],"counts":[]}}',
            true,
            true,
            [
                '{"answer":{"id":"dev","name":"dev","state":"stopped","disk":50}}',
                '{"answer":{"id":"lab","name":"lab","state":"stopped","disk":50}}',
            ],
            1,
            ['images.update done', 'machines.create done', 'machines.create done'],
            0,
        ]);
    }, 60_000);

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
            /"call":"machines\.create".*"state":"interrupted"/u.test(operations),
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

    test('testADeleteDuringAMakeCancelsIt: a not-made machine deleted while its make follows a pull, then made again from base, is kept whole once the pull ends', async () => {
        // Given - a marked home whose engine's own `tart` holds its pull of macos, and a make of dev from it
        const { engine, opening, place, release, runs } = await pullHeld();
        const making = call(
            place,
            '{"call":"machines.create","input":{"name":"dev","image":"macos"}}',
        );
        const pulled = await soon(() => pulls(runs) > 0);

        // When - the not-made dev is deleted, dev is made again from base, and the pull is let go
        const deleted = await call(
            place,
            '{"call":"machines.delete","input":{"name":"dev"},"confirmed":true,"typed":"dev"}',
        );
        const again = await call(
            place,
            '{"call":"machines.create","input":{"name":"dev","image":"base"}}',
        );
        const first = await Promise.race([making, heldPast(10_000)]);
        writeFileSync(release, '', { mode: 0o600 });
        const fetched = await soon(async () =>
            /"call":"images\.update"[^}]*"state":"done"/u.test(
                await call(place, '{"call":"operations.list","input":{}}'),
            ),
        );
        const listed = await call(place, '{"call":"machines.list","input":{}}');
        const operations = await call(place, '{"call":"operations.list","input":{}}');
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - the delete cancelled the first make at once; the second dev is listed, and no tart run deleted it
        expect([
            opening,
            pulled,
            deleted,
            again,
            codeOf(first),
            fetched,
            listed.includes('{"id":"dev","name":"dev","state":"stopped"'),
            /"call":"machines\.create"[^}]*"state":"cancelled"/u.test(operations),
            readFileSync(runs, 'utf8').includes('delete dev'),
            ended,
        ]).toStrictEqual([
            true,
            true,
            '{"answer":{"id":"dev","name":"dev"}}',
            '{"answer":{"id":"dev","name":"dev","state":"stopped","disk":50}}',
            'engine.cancelled-queued',
            true,
            true,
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
