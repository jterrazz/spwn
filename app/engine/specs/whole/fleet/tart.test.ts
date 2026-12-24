import { chmodSync, renameSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, unmade } from '../__setup__/homes.ts';
import { openedOver, said } from './__setup__/fleet.ts';
import { answer, asked, done, refusal } from './__setup__/repairs.ts';

afterAll(async () => {
    await unmade();
});

// value: every command that says what it would change of a machine, asked for its plan.
const planned = [
    ['create', 'lab', '--image', 'base'],
    ['start', 'dev'],
    ['stop', 'dev'],
    ['restart', 'dev'],
    ['edit', 'dev', '--cpus', '2'],
    ['delete', 'dev'],
    ['cleanup', 'dev'],
];
const why =
    "the engine's own tart is not in its folder of data, so no machine of its own is run or read: install Spwn again, which places its own tart, then open it again";

// value: what the plain list says, by what is wrong with the tart: the machine unread and why under it, or nothing.
const plain = {
    'hypervisor.tart-missing': [0, `dev\tunread\n${why}\n`],
    'hypervisor.tart-untrusted': [1, ''],
};

const untrusted = 'hypervisor.tart-untrusted';
const listUntrusted = [1, 'machine.host-failed', untrusted, undefined] as const;

// value: what an engine says of its own tart moved aside within its folder. On Linux it is missing. A Mac would place it
// again, never over a file it did not put there, and the one moved aside is such a file: the folder is refused.
// A plan places nothing, so it says there too that the tart is missing.
const mac = process.platform === 'darwin';

describe('tart', () => {
    // invariant: an engine whose tart is gone, or that others may change, starts no machine and says which, and its own
    // tart put back starts the same machine. While it is gone the machine is still listed, unread and saying why.
    test.each([
        [
            'gone',
            mac ? untrusted : 'hypervisor.tart-missing',
            mac
                ? listUntrusted
                : [...done, { machines: [{ id: 'dev', name: 'dev', note: why, state: 'unread' }] }],
            {
                back: (tart: string) => {
                    renameSync(`${tart}.away`, tart);
                },
                planning: 'hypervisor.tart-missing',
                taken: (tart: string) => {
                    renameSync(tart, `${tart}.away`);
                },
            },
        ],
        [
            'open to others',
            untrusted,
            listUntrusted,
            {
                back: (tart: string) => {
                    chmodSync(tart, 0o700);
                },
                planning: untrusted,
                taken: (tart: string) => {
                    chmodSync(tart, 0o777);
                },
            },
        ],
    ] as const)(
        'a tart %s starts no machine and is named, and the machine starts once it is back',
        async (_does, code, list, { back, planning, taken }) => {
            // Given - a machine made, and never started
            const { engine, place } = await openedOver('linux');
            const made = asked(place, 'machines', 'create', 'dev', '--image', 'base');
            const tart = join(place.data, 'tart/tart.app/Contents/MacOS/tart');

            // When - it is started without the engine's own tart, then with it
            taken(tart);
            const listed = asked(place, 'machines', 'list');
            const drawn = said(place, ['machines', 'list']);
            const plans = planned.map((words) => asked(place, 'machines', ...words, '--plan'));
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
            expect([drawn.exit, drawn.stdout]).toStrictEqual(plain[code]);
            expect(plans.map((ran) => refusal(ran))).toStrictEqual(
                planned.map(() => [1, 'machine.host-failed', planning]),
            );
            expect(ended).toBe(0);
        },
        120_000,
    );
});
