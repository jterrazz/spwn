import { chmodSync, renameSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, unmade } from '../__setup__/homes.ts';
import { openedOver } from './__setup__/fleet.ts';
import { answer, asked, done, refusal } from './__setup__/repairs.ts';

afterAll(async () => {
    await unmade();
});

describe('tart', () => {
    // invariant: an engine whose tart is gone, or that others may change, starts no machine and says which, and its own
    // tart put back starts the same machine. While it is gone the machine is still listed, unread and saying why.
    test.each([
        [
            'gone',
            'hypervisor.tart-missing',
            [
                ...done,
                {
                    machines: [
                        {
                            id: 'dev',
                            name: 'dev',
                            note: "the engine's own tart is not in its folder of data, so no machine of its own is run or read: install Spwn again, which places its own tart, then open it again",
                            state: 'unread',
                        },
                    ],
                },
            ],
            {
                back: (tart: string) => {
                    renameSync(`${tart}.away`, tart);
                },
                taken: (tart: string) => {
                    renameSync(tart, `${tart}.away`);
                },
            },
        ],
        [
            'open to others',
            'hypervisor.tart-untrusted',
            [1, 'machine.host-failed', 'hypervisor.tart-untrusted', undefined],
            {
                back: (tart: string) => {
                    chmodSync(tart, 0o700);
                },
                taken: (tart: string) => {
                    chmodSync(tart, 0o777);
                },
            },
        ],
    ] as const)(
        'a tart %s starts no machine and is named, and the machine starts once it is back',
        async (_does, code, list, { back, taken }) => {
            // Given - a machine made, and never started
            const { engine, place } = await openedOver('linux');
            const made = asked(place, 'machines', 'create', 'dev', '--image', 'base');
            const tart = join(place.data, 'tart/tart.app/Contents/MacOS/tart');

            // When - it is started without the engine's own tart, then with it
            taken(tart);
            const listed = asked(place, 'machines', 'list');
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
            expect([...refusal(listed), answer(listed)]).toStrictEqual([...list]);
            expect(ended).toBe(0);
        },
        120_000,
    );
});
