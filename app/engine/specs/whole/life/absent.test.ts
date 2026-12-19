import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { answers, endedWithin, homed, opened, placed, soon, unmade } from '../__setup__/homes.ts';
import { call, guests, ownTart } from '../__setup__/life.ts';
import { codeOf } from './__setup__/pulled.ts';

afterAll(async () => {
    await unmade();
});

// value: the clones the engine's own `tart` was asked, each as its run said it.
function cloned(runs: string): readonly string[] {
    return existsSync(runs)
        ? readFileSync(runs, 'utf8')
              .split('\n')
              .filter((run) => run.startsWith('clone '))
        : [];
}

// value: the ordered Tart calls, giving only each random staging name a stable spelling.
function published(runs: string): readonly string[] {
    const calls = readFileSync(runs, 'utf8').split('\n');
    const stages = new Map<string, string>();
    for (const run of cloned(runs)) {
        const name = run.split(' ')[2] ?? '';
        if (!/^spwn-clone-[0-9a-f-]{36}$/u.test(name) || stages.has(name)) {
            throw new Error('Expected a fresh stage per clone');
        }
        stages.set(name, `<stage-${String(stages.size + 1)}>`);
    }
    return calls
        .filter((run) => /^(?:clone|rename|set) /u.test(run))
        .map((run) =>
            run
                .split(' ')
                .map((word) => stages.get(word) ?? word)
                .join(' '),
        );
}

// value: the emulated `tart` of the proof, whose clone of a base from the registry makes its guest at once.
function fetching(runs: string): string {
    const to = "at(args[2] ?? '')";
    return guests(runs).replace(
        "case 'clone': {",
        `case 'clone': { if ((args[1] ?? '').startsWith('ghcr.io/')) { mkdirSync(${to}, { mode: 0o700, recursive: true }); writeFileSync(join(${to}, 'disk.img'), args[2], { mode: 0o600 }); writeFileSync(join(${to}, 'config.json'), (args[1] ?? '').includes('macos') ? '{"os":"darwin"}' : '{"os":"linux"}', { mode: 0o600 }); break; }`,
    );
}

// value: the emulated `tart` of the proof, whose clone of a base from the registry holds until the proof writes
// `release`, then makes its guest.
function holding(runs: string, release: string): string {
    const to = "at(args[2] ?? '')";
    return guests(runs).replace(
        "case 'clone': {",
        `case 'clone': { if ((args[1] ?? '').startsWith('ghcr.io/')) { while (!existsSync(${JSON.stringify(release)})) { Bun.sleepSync(20); } mkdirSync(${to}, { mode: 0o700, recursive: true }); writeFileSync(join(${to}, 'disk.img'), args[2], { mode: 0o600 }); writeFileSync(join(${to}, 'config.json'), '{"os":"linux"}', { mode: 0o600 }); break; }`,
    );
}

// value: an engine of a home that holds no image, whose own `tart` fetches a base at once, or holds its fetch
// until `release` is written when the proof asks it held.
async function bare(held = false): Promise<{
    readonly engine: ReturnType<typeof opened>;
    readonly opening: boolean;
    readonly place: ReturnType<typeof placed>;
    readonly release: string;
    readonly runs: string;
}> {
    const place = placed();
    const runs = join(homed(), 'tart-runs');
    const release = join(place.machines, 'release');
    ownTart(place, held ? holding(runs, release) : fetching(runs));
    mkdirSync(join(place.machines, 'vms'), { mode: 0o700, recursive: true });
    const engine = opened(place.home, { PATH: '/usr/bin:/bin', SPWN_MACHINES_HYPERVISOR: 'tart' });
    const opening = await soon(async () => await answers(place.socket));
    return { engine, opening, place, release, runs };
}

// value: a field of a document read from the wire, none when it is no document or holds no such field.
function field(document: unknown, name: string): unknown {
    return typeof document === 'object' && document !== null
        ? Object.entries(document).find(([key]) => key === name)?.[1]
        : undefined;
}

// value: the id of the make an answer of `operations.list` holds, none when it holds none.
function makeOf(listed: string): string {
    const operations = field(field(JSON.parse(listed), 'answer'), 'operations');
    const make: unknown = Array.isArray(operations)
        ? operations.find((one: unknown) => field(one, 'call') === 'machines.create')
        : undefined;
    const id = field(make, 'id');
    return typeof id === 'string' ? id : '';
}

// value: what a call answered, or `held` when it had not answered within that many milliseconds.
async function within(asked: Promise<string>, ms: number): Promise<string> {
    return await Promise.race([asked, Bun.sleep(ms).then(() => 'held')]);
}

// value: the calls of the operations the engine lists, each with how it ended, in the order it lists them.
async function operated(place: ReturnType<typeof placed>): Promise<readonly string[]> {
    const listed = await call(place, '{"call":"operations.list","input":{}}');
    return [...listed.matchAll(/"call":"(?<call>[^"]+)"[^}]*"state":"(?<state>[^"]+)"/gu)].map(
        (one) => `${one.groups?.call ?? ''} ${one.groups?.state ?? ''}`,
    );
}

// invariant: New machine of an image this Mac does not hold fetches it first, then makes the machine (LA-L8 F1), on
// the built engine and as the window asks it: a pinned image by its fetch, an image of the Library by its build, each
// the images.update operation the make follows; a make never reads a skipped fetch as a done one.
describe('absent', () => {
    test(
        'testAMakeOfAnAbsentPinnedImageFetchesItFirst: a make of macos, absent, follows an images.update operation, then is made',
        fetchPinned,
        60_000,
    );

    test(
        'testAMakeOfAnAbsentLibraryImageBuildsItFirst: a make of ubuntu-24.04, an image of the Library not held, follows an images.update operation, then is made',
        buildLibrary,
        60_000,
    );

    test('testACancelledMakeEndsWhileItsLibraryImageIsBuilt: while ubuntu-24.04 is built for a make, other acts answer at once, and a cancel the owner confirms ends the make within 3 s while the build goes on', async () => {
        // Given - a make of dev from ubuntu-24.04, whose build holds at the fetch of its base
        const { engine, opening, place, release, runs } = await bare(true);
        const making = call(
            place,
            '{"call":"machines.create","input":{"name":"dev","image":"ubuntu-24.04"}}',
        );
        const building = await soon(() =>
            cloned(runs).some((one) => one.startsWith('clone ghcr.io/')),
        );
        const listed = await call(place, '{"call":"operations.list","input":{}}');
        const id = makeOf(listed);

        // When - a stop of a machine no one made, then a cancel of the make the owner confirms, are asked
        const stopped = await within(
            call(place, '{"call":"machines.stop","input":{"machine":"nobody"},"confirmed":true}'),
            3000,
        );
        const cancelled = await within(
            call(place, `{"call":"operations.cancel","input":{"id":"${id}"},"confirmed":true}`),
            3000,
        );
        const answered = await within(making, 3000);
        const during = await operated(place);
        writeFileSync(release, '', { mode: 0o600 });
        const built = await soon(async () => {
            const now = await operated(place);
            return now.includes('images.update done');
        });
        const machines = await call(place, '{"call":"machines.list","input":{}}');
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - the stop was refused at once, the make ended cancelled while the build ran, which then ended done
        expect([
            opening,
            building,
            id !== '',
            codeOf(stopped),
            cancelled === 'held',
            codeOf(answered),
            during.toSorted(),
            built,
            machines.includes('"id":"dev"'),
            ended,
        ]).toStrictEqual([
            true,
            true,
            true,
            'machine.no-machine',
            false,
            'engine.cancelled',
            ['images.update running', 'machines.create cancelled'],
            true,
            false,
            0,
        ]);
    }, 60_000);

    test(
        'a make of an image no call knows begins no fetch and is refused as no image, once',
        unknownImage,
        60_000,
    );
});

async function fetchPinned(): Promise<void> {
    const { engine, opening, place, runs } = await bare();

    const made = await call(
        place,
        '{"call":"machines.create","input":{"name":"dev","image":"macos"}}',
    );
    const operations = await operated(place);
    await engine.stdin.end();
    const ended = await endedWithin(engine);

    expect([opening, made, operations, published(runs), ended]).toStrictEqual([
        true,
        '{"answer":{"id":"dev","name":"dev","state":"stopped","disk":50}}',
        ['images.update done', 'machines.create done'],
        [
            'clone ghcr.io/cirruslabs/macos-tahoe-base@sha256:65c3133a633fda8753cf1f71f2d55727792d534a2125b0032466563dcc8e58fd <stage-1>',
            'set <stage-1> --random-mac',
            'rename <stage-1> macos',
            'clone macos <stage-2>',
            'set <stage-2> --random-mac',
            'rename <stage-2> dev',
            'set dev --disk-size 256',
        ],
        0,
    ]);
}

async function buildLibrary(): Promise<void> {
    const { engine, opening, place, runs } = await bare();

    const made = await call(
        place,
        '{"call":"machines.create","input":{"name":"dev","image":"ubuntu-24.04"}}',
    );
    const operations = await operated(place);
    const held = existsSync(join(place.machines, 'vms', 'ubuntu-24.04'));
    await engine.stdin.end();
    const ended = await endedWithin(engine);

    expect([opening, made, operations, held, published(runs), ended]).toStrictEqual([
        true,
        '{"answer":{"id":"dev","name":"dev","state":"stopped","disk":50}}',
        ['images.update done', 'machines.create done'],
        true,
        [
            'clone ghcr.io/cirruslabs/ubuntu@sha256:acb335175e2af99d50a57d57d18e1369a90edff3e7e6badb097b5e84cfe3acd8 <stage-1>',
            'set <stage-1> --random-mac',
            'rename <stage-1> build-ubuntu-24-04',
            'clone build-ubuntu-24-04 <stage-2>',
            'set <stage-2> --random-mac',
            'rename <stage-2> ubuntu-24.04',
            'clone ubuntu-24.04 <stage-3>',
            'set <stage-3> --random-mac',
            'rename <stage-3> dev',
        ],
        0,
    ]);
}

async function unknownImage(): Promise<void> {
    const { engine, opening, place, runs } = await bare();

    const made = await call(
        place,
        '{"call":"machines.create","input":{"name":"dev","image":"nowhere"}}',
    );
    const operations = await operated(place);
    await engine.stdin.end();
    const ended = await endedWithin(engine);

    expect([opening, codeOf(made), operations, cloned(runs), ended]).toStrictEqual([
        true,
        'machine.no-image',
        ['machines.create failed'],
        [],
        0,
    ]);
}
