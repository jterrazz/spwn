import { chmodSync, renameSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, unmade } from '../__setup__/homes.ts';
import { openedOver } from './__setup__/fleet.ts';
import { asked, done, refusal } from './__setup__/repairs.ts';

afterAll(async () => {
    await unmade();
});

describe('tart', () => {
    // invariant: an engine whose tart is gone, or that others may change, starts no machine and says which, and its own
    // tart put back starts the same machine.
    test.each([
        [
            'gone',
            'hypervisor.tart-missing',
            (tart: string) => {
                renameSync(tart, `${tart}.away`);
            },
            (tart: string) => {
                renameSync(`${tart}.away`, tart);
            },
        ],
        [
            'open to others',
            'hypervisor.tart-untrusted',
            (tart: string) => {
                chmodSync(tart, 0o777);
            },
            (tart: string) => {
                chmodSync(tart, 0o700);
            },
        ],
    ] as const)(
        'a tart %s starts no machine and is named, and the machine starts once it is back',
        async (_does, code, taken, back) => {
            // Given - a machine made, and never started
            const { engine, place } = await openedOver('linux');
            const made = asked(place, 'machines', 'create', 'dev', '--image', 'base');
            const tart = join(place.data, 'tart/tart.app/Contents/MacOS/tart');

            // When - it is started without the engine's own tart, then with it
            taken(tart);
            const refused = asked(place, 'machines', 'start', 'dev');
            back(tart);
            const repaired = asked(place, 'machines', 'start', 'dev');
            await engine.stdin.end();
            const ended = await endedWithin(engine);

            // Then - the refusal names what is wrong with the tart, and the same machine starts after
            expect([made, refused, repaired].map((ran) => refusal(ran))).toStrictEqual([
                done,
                [1, 'machine.host-failed', code],
                done,
            ]);
            expect(ended).toBe(0);
        },
        120_000,
    );
});
