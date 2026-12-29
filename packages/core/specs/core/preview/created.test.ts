import { settled } from '@spwn/test/double';
import { join } from 'node:path';

import { runOnMachine } from '../../../extension/extension.ts';
import type { Extension } from '../../../extension/extension.ts';
import { defineKey } from '../../../extension/key.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import { lay } from '../__setup__/laid.ts';
import { released } from '../__setup__/machines.ts';
import { pressing } from './__setup__/pressing.ts';

afterEach(settled);

const poem: Extension = {
    grants: [runOnMachine],
    keys: [
        defineKey({
            name: 'poem',
            plan: async () => await Promise.resolve([]),
            wanted: wire.text(),
        }),
    ],
    name: 'poem',
    summary: 'Says a poem.',
};

const image = "image: '@studio/ubuntu-24.04'\n";

// value: every key a Machinefile may hold, each in a file a machine is made from.
const files: Readonly<Record<string, string>> = {
    checks: `${image}checks: {}\n`,
    extensions: `${image}extensions:\n    poem: on\n`,
    image,
    managers: `${image}managers:\n    prefer: [apt]\n`,
    packs: `${image}packs: [kit]\n`,
    plugins: `${image}plugins: [tool]\n`,
    poem: `${image}poem: hello\n`,
    settings: `${image}settings: {}\n`,
    size: `${image}size: {}\n`,
    'update-at': `${image}update-at: '03:00'\n`,
    vm: `${image}vm:\n    image:\n        bake: [tool]\n`,
};

describe('created', () => {
    afterEach(released);

    // invariant: a file a preview reads is one a machine is made from, whatever key it holds, and the machine follows it.
    test('every key a preview accepts, a create accepts', async () => {
        // Given - a file for each key
        const { on } = await pressing([poem]);
        const ended: Record<string, readonly unknown[]> = {};

        // When - each is previewed, then a machine is made from it
        for (const [key, written] of Object.entries(files)) {
            const file = `machines/${key}.yaml`;
            lay(join(on.project, file), written);
            const seen = await on.run('machinefile', 'preview', file);
            const made = await on.run('machines', 'create', `m-${key}`, '--from', file);
            const listed = await on.run('machinefile', 'list', '--on', `m-${key}`);
            ended[key] = [seen[0], seen[2], made[0], made[2], listed[1].includes(file)];
        }

        // Then - every one is read by both, and followed by its machine
        expect(ended).toStrictEqual(
            Object.fromEntries(Object.keys(files).map((key) => [key, [0, '', 0, '', true]])),
        );
    }, 30_000);

    // invariant: the hour of the file is the hour of the machine made from it.
    test('the hour a file says is kept by the machine made from it', async () => {
        // Given - a file updated at 03:00
        const { on } = await pressing();
        lay(join(on.project, 'night.yaml'), files['update-at'] ?? '');

        // When - a machine is made from it
        const [exit] = await on.run('machines', 'create', 'dev', '--from', 'night.yaml');
        const [, listed] = await on.run('machinefile', 'list', '--on', 'dev');

        // Then - the machine is updated at that hour
        expect(exit).toBe(0);
        expect(listed).toContain('"nightly":"03:00"');
    });

    // invariant: a macOS disk under 256G is refused with that floor before any machine is made: a validation refuses
    // the file, a preview and the plan of a machine say it, and a create refuses it, each naming the same least.
    test('a macOS disk no machine could have is told its one floor by every read of the file', async () => {
        // Given - a file whose image is of macOS and whose disk is 128G, and a machine to plan it on
        const { on } = await pressing();
        const file = 'small.yaml';
        lay(join(on.project, file), 'image: macos-xcode\nsize: { disk: 128G }\n');
        lay(join(on.project, 'plain.yaml'), image);
        await on.run('machines', 'create', 'dev', '--from', 'plain.yaml');

        // When - it is validated, previewed, planned, and a machine is made from it
        const said = [
            await on.run('machinefile', 'validate', '--on', 'dev', file),
            await on.run('machinefile', 'preview', file),
            await on.run('machinefile', 'plan', '--on', 'dev', file),
            await on.run('machines', 'create', 'mac', '--from', file),
        ];

        // Then - every one names 256G, and only the validation and the create refuse
        expect(said.map(([exit]) => exit)).toStrictEqual([2, 0, 0, 2]);
        expect(
            said.map(([, out, told]) => `${out}${told}`.includes('128G asked, 256G at least')),
        ).toStrictEqual([true, true, true, true]);
    });
});
