import { judgeOf, realKernel } from '@spwn/core/engine/system';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';
import { chmodSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { lookoutOn } from '../looked.ts';
import { openedFleet, parent } from './support/fleet.ts';
import { cleared, short } from './support/ground.ts';
import { lay } from './support/laid.ts';

afterEach(cleared);

const judge = judgeOf(
    realKernel((code) => {
        throw new Error(`the proof asked to end with ${String(code)}`);
    }),
);

// value: the time one look and its pace take, and as much again for a busy computer.
const patience = 6000;

describe('looked', () => {
    // invariant: nobody watching, no folder is looked at; whoever watches is told what was edited, one look serves all
    // of them, and the last to leave ends it.
    test(
        'a folder is looked at only while somebody watches, and one look serves everybody',
        async () => {
            // Given - a folder of one plugin, and a count of the looks at it
            const root = join(short(), 'fleet');
            lay(join(root, 'plugins/lint.yaml'), "kind: plugin\nsummary: 'Lint.'\n");
            let looks = 0;
            const lookout = lookoutOn({
                at: async () => {
                    looks += 1;
                    return await Promise.resolve([join(root, 'plugins')]);
                },
                judge,
            });
            const before = looks;

            // When - two watch, the file is edited, they are told, then both leave
            const one = Promise.withResolvers<undefined>();
            const two = Promise.withResolvers<undefined>();
            const leaves = [one, two].map((told) =>
                lookout.follow(() => {
                    told.resolve(undefined);
                }),
            );
            const opened = looks;
            await Bun.sleep(100);
            writeFileSync(join(root, 'plugins/lint.yaml'), "kind: plugin\nsummary: 'Edited.'\n");
            await Promise.all([one.promise, two.promise]);
            for (const leave of leaves) {
                leave();
            }
            const left = looks;
            await Bun.sleep(2500);

            // Then - none before anybody came, one for the two of them, and none once they left
            expect([before, opened, left >= 2, looks]).toStrictEqual([0, 1, true, left]);
        },
        patience * 2,
    );

    // invariant: a page that comes with an answer older than the files is told at once, so what was edited while nobody
    // watched is never kept.
    test('whoever comes with an older answer is told at once, and a newer answer is left alone', async () => {
        // Given - a folder whose file was written long after 1970 and long before the year 3000
        const root = join(short(), 'fleet');
        lay(join(root, 'plugins/lint.yaml'), "kind: plugin\nsummary: 'Lint.'\n");
        const lookout = lookoutOn({
            at: async () => await Promise.resolve([join(root, 'plugins')]),
            judge,
        });

        // When - one comes with an answer read before it, one with an answer read after it
        const told: string[] = [];
        const older = Promise.withResolvers<undefined>();
        const leaves = [
            lookout.follow(
                () => {
                    told.push('newer');
                },
                Date.UTC(3000, 0, 1),
            ),
            lookout.follow(() => {
                told.push('older');
                older.resolve(undefined);
            }, 0),
        ];
        await older.promise;
        for (const leave of leaves) {
            leave();
        }

        // Then - the first alone is told
        expect(told).toStrictEqual(['older']);
    });

    // invariant: a right given to others changes what is seen, though no byte of the file did.
    test(
        'a file given to its group is seen as a change',
        async () => {
            // Given - a folder watched
            const root = join(short(), 'fleet');
            const file = join(root, 'plugins/lint.yaml');
            lay(file, "kind: plugin\nsummary: 'Lint.'\n");
            const lookout = lookoutOn({
                at: async () => await Promise.resolve([join(root, 'plugins')]),
                judge,
            });
            const told = Promise.withResolvers<string>();
            const leave = lookout.follow(() => {
                told.resolve('told');
            });
            await Bun.sleep(100);

            // When - its rights change
            chmodSync(file, 0o666);

            // Then - whoever watches is told
            await expect(told.promise).resolves.toBe('told');
            leave();
        },
        patience,
    );

    // invariant: a page that watches what a Machinefile is made of is told what another program saves in its parent.
    test('a watched composition tells an edit made outside within three seconds', async () => {
        // Given - the composition of a file, watched by a page that has its first answer
        const { fleet, root } = await openedFleet();
        const [context, cancel] = withCancel(background());
        const [first, second] = [Promise.withResolvers<string>(), Promise.withResolvers<string>()];
        const call = { call: 'machinefile.show', input: { machinefile: '@fleet/keep' } };
        const ended = fleet.core.calls
            .find((one) => one.meta().name === 'facts.watch')
            ?.invoke(context, JSON.stringify({ want: [JSON.stringify(call)] }), (document) => {
                const said = JSON.stringify(document);
                if (said.includes('@spwn/bun')) {
                    second.resolve('told');
                } else if (said.includes('@spwn/node')) {
                    first.resolve('read');
                }
            });
        const before = await first.promise;

        // When - another program writes the parent
        writeFileSync(join(root, 'machinefiles/shared.yaml'), `${parent}    - '@spwn/bun'\n`);
        const seen = await Promise.race([second.promise, Bun.sleep(3000).then(() => 'late')]);
        cancel();
        await ended?.catch(() => undefined);
        await fleet.forget();

        // Then - the page is told what the file now gives
        expect([before, seen]).toStrictEqual(['read', 'told']);
    }, 20_000);
});
