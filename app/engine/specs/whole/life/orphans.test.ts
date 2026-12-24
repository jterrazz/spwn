import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
    answers,
    homed,
    inTree,
    opened,
    placed,
    soon,
    started,
    unmade,
} from '../__setup__/homes.ts';
import type { Place } from '../__setup__/homes.ts';
import { call, fetching, heldInside, ownTart, staying, tartOf } from '../__setup__/life.ts';
import { heldPast, holding, operationsIn, pullHeld, pulls } from './__setup__/pulled.ts';

const env = { PATH: '/usr/bin:/bin', SPWN_MACHINES_HYPERVISOR: 'tart' };
const bench = 'build-ubuntu-24-04';
const left = 'The fetch goes on, though the engine that began it has ended.';

afterAll(async () => {
    await unmade();
});

// value: the clones and the programs in a guest that the engine's own `tart` still runs, each as the system lists it: its pid, then its words.
function going(place: Place): readonly string[] {
    const listed = inTree(['/bin/ps', '-axo', 'pid=,command=']).stdout.split('\n');
    const works = ['clone', 'exec'].map((verb) => ` ${tartOf(place)} ${verb} `);
    return listed
        .map((one) => one.trim())
        .filter((one) => works.some((words) => one.includes(words)));
}

async function reopened(place: Place): Promise<boolean> {
    opened(place.home, env);
    return await soon(async () => await answers(place.socket));
}

// value: a clone a person runs by hand with the very program the engine uses, in a home of their own, held as the
// engine's are.
async function byHand(place: Place): Promise<string> {
    const home = homed();
    const words = [tartOf(place), 'clone', 'ghcr.io/theirs/image:latest', 'theirs'];
    started(home, words, { TART_HOME: join(home, 'vms') });
    await soon(() => going(place).some((one) => one.endsWith(' theirs')));
    return going(place).find((one) => one.endsWith(' theirs')) ?? '';
}

// value: a home whose engine was killed in the middle of a build, held at the fetch of its base or at a program asked
// in its guest, a clone run by hand beside it; and what its own `tart` still ran once the engine was gone.
async function killedBuilding(at: 'clone' | 'exec') {
    const place = placed();
    const runs = join(homed(), 'tart-runs');
    const release = join(place.machines, 'release');
    const clones = staying(holding(runs, release));
    const execs = staying(heldInside(fetching(runs), release));
    ownTart(place, at === 'clone' ? clones : execs, 'itself');
    mkdirSync(join(place.machines, 'vms'), { mode: 0o700, recursive: true });
    const engine = opened(place.home, env);
    await soon(async () => await answers(place.socket));
    const building = call(
        place,
        '{"call":"images.build","input":{"machinefile":"@spwn/ubuntu-24.04"}}',
    );
    const held = await soon(
        () =>
            existsSync(runs) &&
            new RegExp(`^${at} .*${bench}`, 'mu').test(readFileSync(runs, 'utf8')),
    );
    const listed = await call(place, '{"call":"operations.list","input":{}}');
    await Bun.sleep(500);
    engine.kill('SIGKILL');
    await engine.exited;
    await building;
    return { held, listed, place, release };
}

function removes(name: string): string {
    return JSON.stringify({
        call: 'machines.delete',
        confirmed: true,
        input: { name },
        typed: name,
    });
}

// invariant: nothing a build or a fetch of the engine started goes on unsaid once that engine is gone: the next one
// ends what a build left, says what a fetch left, and ends it when asked. It touches no `tart` it did not start.
// A machine deleted while its image is fetched ends the fetch its make began, and says the one that goes on.
describe('orphans', () => {
    test.each(['clone', 'exec'] as const)(
        'an engine killed in a build held at its %s leaves nothing running once the next one opened, and a clone run by hand goes on',
        async (at) => {
            // Given - an engine killed in the middle of a build, whose `tart` outlives it
            const { held, listed, place, release } = await killedBuilding(at);
            const outlived = going(place).filter((one) => one.includes(` ${at} `));
            const theirs = at === 'clone' ? await byHand(place) : '';

            // When - the next engine opens the home
            const opening = await reopened(place);
            const ended = await soon(() => going(place).every((one) => one === theirs));
            const after = going(place);
            writeFileSync(release, '', { mode: 0o600 });

            // Then - the build was an operation with a step, what it left was ended, and theirs alone goes on
            expect([
                held,
                operationsIn(listed),
                listed.includes('"steps":[{'),
                outlived.length,
                opening,
                ended,
                after,
            ]).toStrictEqual([
                true,
                ['images.build running'],
                true,
                1,
                true,
                true,
                at === 'clone' ? [theirs] : [],
            ]);
        },
        60_000,
    );

    test('a fetch whose engine was killed goes on, is said by images list, and images delete ends it and nothing else', async () => {
        // Given - an engine killed while its clone of macos held, and a clone a person runs by hand
        const { engine, place, release, runs } = await pullHeld('itself');
        const asked = call(place, '{"call":"images.update","input":{"image":"macos"}}');
        await soon(() => pulls(runs) > 0);
        const mine = await call(place, '{"call":"images.list","input":{}}');
        await Bun.sleep(500);
        engine.kill('SIGKILL');
        await engine.exited;
        await asked;
        const [orphan = ''] = going(place);
        const theirs = await byHand(place);

        // When - the next engine is asked what it holds, then deletes macos
        const opening = await reopened(place);
        const listed = await call(place, '{"call":"images.list","input":{}}');
        const during = going(place);
        writeFileSync(runs, '');
        const deleted = await call(
            place,
            '{"call":"images.delete","input":{"image":"macos"},"confirmed":true,"typed":"macos"}',
        );
        const after = going(place);
        const swept = readFileSync(runs, 'utf8').includes('list --format json');
        const again = await call(place, '{"call":"images.list","input":{}}');
        writeFileSync(release, '', { mode: 0o600 });

        // Then - it was said only once it had no engine, went on until asked, and ended alone
        expect([
            mine.includes(left),
            opening,
            listed.includes(left) && listed.includes('spwn-next images delete macos'),
            during.toSorted(),
            deleted,
            after,
            swept,
            again.includes(left),
        ]).toStrictEqual([
            false,
            true,
            true,
            [orphan, theirs].toSorted(),
            '{"answer":{"name":"macos"}}',
            [theirs],
            true,
            false,
        ]);
    }, 60_000);

    test('a machine deleted while its image is fetched leaves no tart running, and takes back what was half fetched', async () => {
        // Given - a make of dev, whose fetch of macos holds in its clone
        const { place, runs } = await pullHeld('itself');
        const making = call(
            place,
            '{"call":"machines.create","input":{"name":"dev","image":"macos"}}',
        );
        await soon(() => pulls(runs) > 0 && going(place).length === 1);
        writeFileSync(runs, '');

        // When - dev is deleted
        const deleted = await Promise.race([call(place, removes('dev')), heldPast(20_000)]);
        const after = going(place);
        await making;
        const listed = await call(place, '{"call":"operations.list","input":{}}');

        // Then - it says no more than that dev is gone, no clone goes on, and a list of `tart` ran after it
        expect([
            deleted,
            after,
            readFileSync(runs, 'utf8').includes('list --format json'),
            operationsIn(listed).toSorted(),
        ]).toStrictEqual([
            '{"answer":{"id":"dev","name":"dev"}}',
            [],
            true,
            ['images.update cancelled', 'machines.create cancelled'],
        ]);
    }, 60_000);

    test.each([
        [
            'another machine waits for it',
            '{"call":"machines.create","input":{"name":"lab","image":"macos"}}',
            '"name":"lab"',
        ],
        [
            'it was asked for on its own',
            '{"call":"images.update","input":{"image":"macos"}}',
            '"fetched":["macos"]',
        ],
    ])(
        'a machine deleted while its image is fetched leaves the fetch when %s, and says it',
        async (why, line, done) => {
            // Given - a fetch of macos asked by another, held in its clone, and a make of dev that waits for it
            const { place, release, runs } = await pullHeld('itself');
            const other = call(place, line);
            await soon(() => pulls(runs) > 0);
            const making = call(
                place,
                '{"call":"machines.create","input":{"name":"dev","image":"macos"}}',
            );
            await soon(async () => {
                const listed = await call(place, '{"call":"machines.list","input":{}}');
                return listed.includes('"id":"dev"');
            });

            // When - dev is deleted, then the fetch is let go
            const deleted = await Promise.race([call(place, removes('dev')), heldPast(20_000)]);
            const after = going(place).length;
            writeFileSync(release, '', { mode: 0o600 });
            const answered = await other;
            await making;

            // Then - the one clone went on for the other, which has its image
            expect([
                deleted.includes(`The fetch of macos goes on: ${why}.`),
                after,
                answered.includes(done),
                pulls(runs),
            ]).toStrictEqual([true, 1, true, 1]);
        },
        60_000,
    );
});
