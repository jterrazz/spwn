import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { answers, homed, opened, placed, soon, unmade } from '../__setup__/homes.ts';
import type { Place } from '../__setup__/homes.ts';
import { call, fetching, heldInside, ownTart, staying } from '../__setup__/life.ts';
import { codeOf } from '../__setup__/pulled.ts';

const name = 'build-ubuntu-24-04';
const left = { PATH: '/usr/bin:/bin', SPWN_MACHINES_HYPERVISOR: 'tart' };

afterAll(async () => {
    await unmade();
});

async function reopened(place: Place): Promise<void> {
    opened(place.home, left);
    await soon(async () => await answers(place.socket));
}

// value: a home whose engine was killed in the middle of a build of ubuntu-24.04, its build guest still up, and the
// runs its `tart` was asked. The build of the next engine is not held.
async function killed() {
    const place = placed();
    const runs = join(homed(), 'tart-runs');
    const release = join(place.machines, 'release');
    const outliving = staying(fetching(runs));
    ownTart(place, heldInside(outliving, release));
    mkdirSync(join(place.machines, 'vms'), { mode: 0o700, recursive: true });
    const engine = opened(place.home, left);
    await soon(async () => await answers(place.socket));
    const asked = Promise.allSettled([
        call(place, '{"call":"images.update","input":{"image":"ubuntu-24.04"}}'),
    ]);
    const bench = join(place.machines, 'vms', name);
    const up = await soon(
        () =>
            existsSync(join(bench, 'running')) &&
            readFileSync(runs, 'utf8').includes(`\nexec ${name} `),
    );
    engine.kill('SIGKILL');
    await engine.exited;
    await asked;
    writeFileSync(release, '');
    const stays = existsSync(join(bench, 'running'));
    writeFileSync(runs, '');
    return { bench, place, runs, up: up && stays };
}

function ends(runs: string): readonly string[] {
    return readFileSync(runs, 'utf8')
        .split('\n')
        .filter((run) => run.startsWith('stop ') || run.startsWith('delete '));
}

// invariant: a killed engine cannot stop the guest it was building in, which stays up. The next engine of the same
// home stops and removes it by the identity its record kept, once it answers, and touches no guest it cannot prove.
// value: the delete of a guest nothing proves, then the same line with the mark of the question it was answered by.
async function answered(place: Parameters<typeof call>[0], image: string): Promise<string> {
    const line = { call: 'images.delete', confirmed: true, input: { image }, typed: image };
    const asked = await call(place, JSON.stringify(line));
    const seen = /"seen":"(?<mark>[^"]+)"/u.exec(asked)?.groups?.mark;
    return await call(place, JSON.stringify({ ...line, seen }));
}

describe('killed', () => {
    test('the next engine removes the guest a killed one was building in, and the next update works', async () => {
        // Given - an engine killed in the middle of a build, its guest still up
        const { bench, place, runs, up } = await killed();

        // When - the next engine answers, and is asked for the image once the guest is gone
        await reopened(place);
        const gone = await soon(() => !existsSync(bench));
        const ended = ends(runs);
        const updated = await call(
            place,
            '{"call":"images.update","input":{"image":"ubuntu-24.04"}}',
        );

        // Then - it was stopped, then deleted, and the update made the image
        expect([up, gone, ended, updated]).toStrictEqual([
            true,
            true,
            [`stop --timeout 30 ${name}`, `delete ${name}`],
            '{"answer":{"current":[],"fetched":["ubuntu-24.04"]}}',
        ]);
    }, 60_000);

    test('a guest the next engine cannot prove is left up, said in the images, and goes with its own delete', async () => {
        // Given - a guest left up whose identity can no longer be read
        const { bench, place, runs, up } = await killed();
        rmSync(join(bench, '.spwn-guest'));

        // When - the next engine answers, is given time to act, then is asked what it holds and for the image
        await reopened(place);
        await Bun.sleep(3000);
        const kept = [existsSync(join(bench, 'running')), ends(runs)];
        const listed = await call(place, '{"call":"images.list","input":{}}');
        const doctor = await call(place, '{"call":"engine.doctor","input":{"path":""}}');
        const refused = await call(
            place,
            '{"call":"images.update","input":{"image":"ubuntu-24.04"}}',
        );
        const deleted = await answered(place, name);

        // Then - nothing touched it, both answers name it, and its delete stopped it first
        expect([
            up,
            kept,
            listed.includes(`"name":"${name}"`) && listed.includes('"state":"interrupted"'),
            [listed, doctor].every((said) =>
                said.includes(`spwn-next images delete ${name} --confirm`),
            ),
            codeOf(refused),
            deleted,
            ends(runs),
            existsSync(bench),
        ]).toStrictEqual([
            true,
            [true, []],
            true,
            true,
            'image.build-left',
            `{"answer":{"name":"${name}"}}`,
            [`stop --timeout 30 ${name}`, `delete ${name}`],
            false,
        ]);
    }, 60_000);

    test('images delete leaves a build guest it cannot prove, and names it', async () => {
        // Given - a guest left up that the next engine cannot prove, with no image made
        const { bench, place, runs, up } = await killed();
        rmSync(join(bench, '.spwn-guest'));
        await reopened(place);

        // When - the image is deleted by its own name, then that guest by its own, the doubt answered
        const refused = await call(
            place,
            '{"call":"images.delete","input":{"image":"ubuntu-24.04"},"confirmed":true,"typed":"ubuntu-24.04"}',
        );
        const kept = [ends(runs), existsSync(join(bench, 'running'))];
        const deleted = await answered(place, name);

        // Then - nothing touched the guest until its own name was typed for it, as the refusal says
        expect([
            up,
            codeOf(refused),
            refused.includes(`spwn-next images delete ${name} --confirm ${name}`),
            kept,
            deleted,
            existsSync(bench),
        ]).toStrictEqual([
            true,
            'image.build-left',
            true,
            [[], true],
            `{"answer":{"name":"${name}"}}`,
            false,
        ]);
    }, 60_000);
});
