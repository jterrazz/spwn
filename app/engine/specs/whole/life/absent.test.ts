import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { answers, endedWithin, homed, opened, placed, soon, unmade } from '../__setup__/homes.ts';
import { call, guests, marked, ownTart } from '../__setup__/life.ts';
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

// value: the emulated `tart` of the proof, whose clone of a base from the registry makes its guest at once.
function fetching(runs: string): string {
    const to = "at(args[2] ?? '')";
    return guests(runs).replace(
        "case 'clone': {",
        `case 'clone': { if ((args[1] ?? '').startsWith('ghcr.io/')) { mkdirSync(${to}, { mode: 0o700, recursive: true }); writeFileSync(join(${to}, 'config.json'), (args[1] ?? '').includes('macos') ? '{"os":"darwin"}' : '{"os":"linux"}', { mode: 0o600 }); break; }`,
    );
}

// value: an engine of a marked home that holds no image, whose own `tart` fetches a base at once.
async function bare(): Promise<{
    readonly engine: ReturnType<typeof opened>;
    readonly opening: boolean;
    readonly place: ReturnType<typeof placed>;
    readonly runs: string;
}> {
    const place = placed();
    const runs = join(homed(), 'tart-runs');
    marked(place.home);
    ownTart(place, fetching(runs));
    mkdirSync(join(place.machines, 'vms'), { mode: 0o700, recursive: true });
    const engine = opened(place.home, { PATH: '/usr/bin:/bin', SPWN_MACHINES_HYPERVISOR: 'tart' });
    const opening = await soon(async () => await answers(place.socket));
    return { engine, opening, place, runs };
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
    test('testAMakeOfAnAbsentPinnedImageFetchesItFirst: a make of macos, absent, follows an images.update operation, then is made', async () => {
        // Given - a marked home whose engine holds no image
        const { engine, opening, place, runs } = await bare();

        // When - New machine asks dev from macos, as the window asks it
        const made = await call(
            place,
            '{"call":"machines.create","input":{"name":"dev","image":"macos"}}',
        );
        const operations = await operated(place);
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - the image was fetched, by its own operation, before dev was made from it
        expect([opening, made, operations, cloned(runs), ended]).toStrictEqual([
            true,
            '{"answer":{"id":"dev","name":"dev","state":"stopped","disk":50}}',
            ['images.update done', 'machines.create done'],
            [
                'clone ghcr.io/cirruslabs/macos-tahoe-base@sha256:65c3133a633fda8753cf1f71f2d55727792d534a2125b0032466563dcc8e58fd macos',
                'clone macos dev',
            ],
            0,
        ]);
    }, 60_000);

    test('testAMakeOfAnAbsentLibraryImageBuildsItFirst: a make of ubuntu-24.04, an image of the Library not held, follows an images.update operation, then is made', async () => {
        // Given - a marked home whose engine holds no image
        const { engine, opening, place, runs } = await bare();

        // When - New machine asks dev from ubuntu-24.04, as the window asks it
        const made = await call(
            place,
            '{"call":"machines.create","input":{"name":"dev","image":"ubuntu-24.04"}}',
        );
        const operations = await operated(place);
        const held = existsSync(join(place.machines, 'vms', 'ubuntu-24.04'));
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - the image was built from its base in its build guest, by its own operation, before dev was made from it
        expect([opening, made, operations, held, cloned(runs), ended]).toStrictEqual([
            true,
            '{"answer":{"id":"dev","name":"dev","state":"stopped","disk":50}}',
            ['images.update done', 'machines.create done'],
            true,
            [
                'clone ghcr.io/cirruslabs/ubuntu@sha256:acb335175e2af99d50a57d57d18e1369a90edff3e7e6badb097b5e84cfe3acd8 build-ubuntu-24-04',
                'clone build-ubuntu-24-04 ubuntu-24.04',
                'clone ubuntu-24.04 dev',
            ],
            0,
        ]);
    }, 60_000);

    test('a make of an image no call knows begins no fetch and is refused as no image, once', async () => {
        // Given - a marked home whose engine holds no image
        const { engine, opening, place, runs } = await bare();

        // When - New machine asks dev from an image of no name the engine knows
        const made = await call(
            place,
            '{"call":"machines.create","input":{"name":"dev","image":"nowhere"}}',
        );
        const operations = await operated(place);
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - nothing was fetched, and the make says the one cause
        expect([opening, codeOf(made), operations, cloned(runs), ended]).toStrictEqual([
            true,
            'machine.no-image',
            ['machines.create failed'],
            [],
            0,
        ]);
    }, 60_000);
});
