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
const files = {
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

    test.each(Object.entries(files))(
        'preview and creation accept %s and the machine follows the same file',
        async (key, written) => {
            // Given - a project file with one of the keys a preview accepts
            const { on } = await pressing([poem]);
            const file = `machines/${key}.yaml`;
            const machine = `m-${key}`;
            lay(join(on.project, file), written);

            // When - the reader previews it and creates a machine from that same file
            const seen = await on.run('machinefile', 'preview', file);
            const made = await on.run('machines', 'create', machine, '--from', file);
            const [exit, out, error] = await on.run('machinefile', 'list', '--on', machine);

            // Then - the new machine follows exactly that project file
            expect([seen[0], made[0], exit]).toStrictEqual([0, 0, 0]);
            expect([seen[2], made[2], error]).toStrictEqual(['', '', '']);
            const listed: unknown = JSON.parse(out);
            expect(listed).toMatchObject({ files: [{ file, source: 'project' }], machine });
        },
    );

    test.each([
        ['cpus: 900', 'more than the 128 no Mac goes past'],
        ['memory: lots', 'lots'],
    ])('a size no Mac could give, %s, refuses the file as it is validated', async (size, says) => {
        // Given - a file that asks it
        const { on } = await pressing();
        lay(join(on.project, 'big.yaml'), `${image}size: { ${size} }\n`);
        lay(join(on.project, 'plain.yaml'), image);
        await on.run('machines', 'create', 'dev', '--from', 'plain.yaml');

        // When - it is validated
        const [exit, out, told] = await on.run(
            'machinefile',
            'validate',
            '--on',
            'dev',
            'big.yaml',
        );

        // Then - it is refused in the words of the size
        expect(exit).toBe(2);
        expect(`${out}${told}`).toContain(says);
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
