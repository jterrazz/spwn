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

// invariant: LONG-ACTIONS section 7 test 2 as L1b holds it, on the built engine: while `images.update` of an image this
// build pins holds in its `tart clone`, the machines, the images and a page are each read within 500 ms, a machine is
// made from another image and answers, and the fetch then ends (plan amendment 160, L1b).
describe('fetched', () => {
    test('testAMachineIsMadeWhileAnImageIsFetched: reads answer within 500 ms and a machine is made from base while a held tart clone fetches macos', async () => {
        // Given - a marked home whose engine's own `tart` holds each pull from the registry until the proof lets it go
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

        // When - macos is fetched, and while its clone holds, three reads and a make from base are asked
        const fetching = call(place, '{"call":"images.update","input":{"image":"macos"}}');
        const pulled = await soon(
            () => existsSync(runs) && readFileSync(runs, 'utf8').includes('clone ghcr.io/'),
        );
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
        expect([opening, pulled, reads, made, held, fetched, ended]).toStrictEqual([
            true,
            true,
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
});
