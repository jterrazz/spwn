import { program as command } from '@spwn/core/kernel/configuration/place';
import { chmodSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { fileOf, fleetOf, refusedBy, textAt, told as toldBy } from './support/fleet.ts';
import { cleared } from './support/ground.ts';

afterEach(cleared);

// value: a file that gives plugins and a size, and one that takes them from it.
const above = fileOf(
    "image: '@spwn/ubuntu-24.04'\nplugins:\n    - '@spwn/node'\n    - '@spwn/bun'\nsize: { cpus: 2, memory: 4G }\n",
);
const below = fileOf("extends: '@fleet/base'\n");

describe('laying', () => {
    test.each([
        [
            'it is being edited',
            (at: string) => {
                writeFileSync(at, `${above}plugins: [`);
            },
        ],
        [
            'it holds a key nobody owns',
            (at: string) => {
                writeFileSync(at, `${above}plugin: x\n`);
            },
        ],
        [
            'its group may write it',
            (at: string) => {
                chmodSync(at, 0o664);
            },
        ],
        [
            'it is away',
            (at: string) => {
                renameSync(at, `${at}.away`);
            },
        ],
    ])(
        'a parent that cannot be read is named and hides nothing it gives: %s',
        async (_how, broken) => {
            // Given - a file that takes its plugins and its size from a parent nobody can read
            const { fleet, root } = await fleetOf({
                'machinefiles/base.yaml': above,
                'machinefiles/web.yaml': below,
            });
            broken(join(root, 'machinefiles/base.yaml'));

            // When - a plugin and a size are asked of it, with and without a copy of its own
            const said = [];
            for (const change of [
                { add: ['@spwn/git'] },
                { cpus: '4' },
                { add: ['@spwn/git'], own: 'true' },
            ]) {
                said.push(
                    await refusedBy(fleet, 'library.change', { name: '@fleet/web', ...change }),
                );
            }
            await fleet.forget();

            // Then - each is refused with the name of the parent, and the file is as it was
            const named: unknown = expect.stringContaining('@fleet/base');
            const code: unknown = expect.stringMatching(/^library\.(?:inherited|value-refused)$/u);
            const refused = { code, says: named };
            expect(said).toMatchObject([refused, refused, refused]);
            expect(textAt(root, 'machinefiles/web.yaml')).toBe(below);
        },
        20_000,
    );

    test('two parents that disagree are both named, and nothing is written over them', async () => {
        // Given - a file of two parents that give two images, and one of them plugins
        const own = fileOf("extends: ['@fleet/one', '@fleet/two']\n");
        const { fleet, root } = await fleetOf({
            'machinefiles/one.yaml': above,
            'machinefiles/two.yaml': fileOf("image: '@spwn/macos'\n"),
            'machinefiles/web.yaml': own,
        });

        // When - a plugin is asked, then the image itself
        const plugin = await refusedBy(fleet, 'library.change', {
            add: ['@spwn/git'],
            name: '@fleet/web',
        });
        const image = await refusedBy(fleet, 'library.change', {
            image: '@spwn/ubuntu-24.04',
            name: '@fleet/web',
        });
        await fleet.forget();

        // Then - the plugin is refused with both parents named, whichever key is asked
        const both: unknown = expect.stringMatching(/one.*two|two.*one/u);
        expect(plugin).toMatchObject({
            code: 'library.inherited',
            says: both,
        });
        expect(image).toMatchObject({ code: 'library.value-refused', says: both });
        expect(textAt(root, 'machinefiles/web.yaml')).toBe(own);
    }, 20_000);

    test('a change of parent asked with more is refused, with the two commands to run in turn', async () => {
        // Given - a file of one parent, and another parent
        const { fleet, root } = await fleetOf({
            'machinefiles/base.yaml': above,
            'machinefiles/other.yaml': fileOf("plugins:\n    - '@spwn/git'\n"),
            'machinefiles/web.yaml': below,
        });

        // When - the parent is changed with a plugin, a drop, a size and a copy, then alone
        const change = { extends: '@fleet/other', name: '@fleet/web' };
        const said = [];
        for (const more of [
            { add: ['@spwn/node'] },
            { drop: ['@spwn/node'] },
            { cpus: '4' },
            { own: 'true' },
        ]) {
            said.push(await refusedBy(fleet, 'library.change', { ...change, ...more }));
        }
        const kept = textAt(root, 'machinefiles/web.yaml');
        const alone = await toldBy(fleet, 'library.change', change);
        await fleet.forget();

        // Then - each names the parent first, then the rest, and the parent alone is one line
        const first = `${command} library change @fleet/web`;
        const parent = `try \`${first} --extends @fleet/other\``;
        const hand = 'or edit the file by hand';
        const code = 'library.value-refused';
        expect(said).toMatchObject([
            { code, repair: `${parent} first, then \`${first} --add @spwn/node\`, ${hand}` },
            { code, repair: `${parent} first, then \`${first} --drop @spwn/node\`, ${hand}` },
            { code, repair: `${parent} first, then \`${first} --cpus 4\`, ${hand}` },
            { code, repair: `${parent} alone, ${hand}` },
        ]);
        expect(kept).toBe(below);
        expect(alone).toMatchObject({ lines: [{ is: "extends: '@fleet/other'", line: 3 }] });
    }, 20_000);

    test('a change of parent never moves what the machine may ask, or its protection, either way', async () => {
        // Given - a parent that gives both, one that gives neither, and a file of each
        const { fleet, root } = await fleetOf({
            'machinefiles/boss.yaml': fileOf(
                "image: '@spwn/ubuntu-24.04'\nspwn: { scopes: ['machines:manage'] }\nprotected: true\n",
            ),
            'machinefiles/plain.yaml': fileOf("image: '@spwn/ubuntu-24.04'\n"),
            'machinefiles/safe.yaml': fileOf("extends: '@fleet/boss'\n"),
            'machinefiles/web.yaml': fileOf("extends: '@fleet/plain'\n"),
        });

        // When - each takes the other parent
        const said = [
            await refusedBy(fleet, 'library.change', {
                extends: '@fleet/boss',
                name: '@fleet/web',
            }),
            await refusedBy(fleet, 'library.change', {
                extends: '@fleet/plain',
                name: '@fleet/safe',
            }),
        ];
        await fleet.forget();

        // Then - both are refused with the two files named, and neither is written
        const both: unknown = expect.stringMatching(
            /@fleet\/boss.*@fleet\/plain|@fleet\/plain.*@fleet\/boss/u,
        );
        expect(said).toMatchObject([
            { code: 'library.value-refused', says: both },
            { code: 'library.value-refused', says: both },
        ]);
        expect(textAt(root, 'machinefiles/web.yaml')).toBe(fileOf("extends: '@fleet/plain'\n"));
        expect(textAt(root, 'machinefiles/safe.yaml')).toBe(fileOf("extends: '@fleet/boss'\n"));
    }, 20_000);

    test.each(['nothing: 1\n', "plugins: ['@fleet/gone']\n", "packs: ['@fleet/gone']\n"])(
        'a file that already holds a fault is repaired first, so it hides no refused value: %s',
        async (fault) => {
            // Given - a file with one fault
            const own = fileOf(`image: '@spwn/macos'\nsize: { cpus: 2, memory: 4G }\n${fault}`);
            const { fleet, root } = await fleetOf({ 'machinefiles/dev.yaml': own });

            // When - a disk no Mac takes is asked
            const said = await refusedBy(fleet, 'library.change', {
                disk: '64G',
                name: '@fleet/dev',
            });
            await fleet.forget();

            // Then - it is refused in words that name what to repair, and nothing is written
            const named: unknown = expect.stringMatching(/nothing|gone/u);
            expect(said).toMatchObject({
                code: 'library.value-refused',
                says: named,
            });
            expect(textAt(root, 'machinefiles/dev.yaml')).toBe(own);
        },
        20_000,
    );
});
