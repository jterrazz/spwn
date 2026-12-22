import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { answers, endedWithin, homed, opened, placed, soon, unmade } from '../__setup__/homes.ts';
import { call, fetching, heldInside, ownTart, staying } from '../__setup__/life.ts';

afterAll(async () => {
    await unmade();
});

// invariant: the guest an image is built in is a process of its own, which does not end with the engine: an engine
// closed in the middle of a build stops it and deletes it before it goes.
describe('closed', () => {
    test('an engine closed while it builds an image leaves no guest of the build, though the guest would stay up without it', async () => {
        // Given - an engine whose build of ubuntu-24.04 holds inside its guest, which outlives its engine
        const place = placed();
        const runs = join(homed(), 'tart-runs');
        const outliving = staying(fetching(runs));
        ownTart(place, heldInside(outliving, join(place.machines, 'release')));
        mkdirSync(join(place.machines, 'vms'), { mode: 0o700, recursive: true });
        const engine = opened(place.home, {
            PATH: '/usr/bin:/bin',
            SPWN_MACHINES_HYPERVISOR: 'tart',
        });
        await soon(async () => await answers(place.socket));
        const asked = call(place, '{"call":"images.update","input":{"image":"ubuntu-24.04"}}');
        const bench = join(place.machines, 'vms', 'build-ubuntu-24-04');
        const building = await soon(
            () =>
                existsSync(join(bench, 'running')) &&
                readFileSync(runs, 'utf8').includes('\nexec build-ubuntu-24-04 '),
        );

        // When - its stdin ends
        await engine.stdin.end();
        const ended = await endedWithin(engine);
        await asked.catch(() => '');

        // Then - the guest was stopped, then deleted, and nothing of it is left
        const last = readFileSync(runs, 'utf8')
            .split('\n')
            .filter((run) => run !== '' && !run.startsWith('list '))
            .slice(-2);
        expect([building, ended, last, existsSync(bench)]).toStrictEqual([
            true,
            0,
            ['stop --timeout 30 build-ubuntu-24-04', 'delete build-ubuntu-24-04'],
            false,
        ]);
    }, 60_000);
});
