import { background } from '@spwn/core/kernel/confirmation/context';
import { held as failure } from '@spwn/core/kernel/failure/failure';

import { changing, refusal, world } from '../../../__tests__/library/world.ts';

const context = background();

describe('change', () => {
    test('a pack is added by one line, and every comment stays', async () => {
        // Given - a Machinefile with a comment on its list
        const { library, yours } = world();

        // When - a pack is added
        const answer = await library.change(context, changing('dev', { add: ['tools'] }));

        // Then - the file differs by that line alone
        expect(answer.lines).toStrictEqual([{ is: "  - 'tools'", line: 6 }]);
        expect(yours.text('machinefiles/dev.yaml')).toBe(
            [
                'kind: machinefile',
                'summary: Dev.',
                "image: '@spwn/ubuntu'",
                'packs:',
                "  - '@spwn/agent-ready' # the agents",
                "  - 'tools'",
                'size: { cpus: 2, memory: 4G } # small',
                '',
            ].join('\n'),
        );
    });

    test('a change asked twice writes nothing the second time', async () => {
        // Given - a pack already added
        const { library, yours } = world();
        await library.change(context, changing('dev', { add: ['tools'] }));
        const before = yours.text('machinefiles/dev.yaml');

        // When - it is added again
        const answer = await library.change(context, changing('dev', { add: ['tools'] }));

        // Then - nothing changed
        expect([answer.changed, answer.lines]).toStrictEqual([false, []]);
        expect(yours.text('machinefiles/dev.yaml')).toBe(before);
    });

    test('size, image and parent each change their own line', async () => {
        // Given - a Machinefile
        const { library } = world();

        // When - each is changed
        const size = await library.change(context, changing('dev', { cpus: '8', disk: '90G' }));
        const image = await library.change(context, changing('dev', { image: '@spwn/macos' }));
        const parent = await library.change(context, changing('dev', { extends: '@fleet/base' }));

        // Then - one line each
        expect(size.lines).toStrictEqual([
            {
                is: 'size: { cpus: 8, memory: 4G, disk: 90G } # small',
                line: 6,
                was: 'size: { cpus: 2, memory: 4G } # small',
            },
        ]);
        expect(image.lines).toStrictEqual([
            { is: "image: '@spwn/macos'", line: 3, was: "image: '@spwn/ubuntu'" },
        ]);
        expect(parent.lines).toStrictEqual([{ is: "extends: '@fleet/base'", line: 7 }]);
    });

    test('a list that comes from a parent is refused, with the file that holds it', async () => {
        // Given - a file of a folder with no list of its own
        const { fleet, library } = world();
        const before = fleet.text('machinefiles/web.yaml');

        // When - a plugin and a size are asked of it
        const asked = [
            await refusal(library.change(context, changing('@fleet/web', { add: ['@spwn/git'] }))),
            await refusal(library.change(context, changing('@fleet/web', { cpus: '8' }))),
            await refusal(
                library.change(context, changing('@fleet/web', { drop: ['@fleet/lint'] })),
            ),
        ];

        // Then - each is refused, and the file is as it was
        expect(asked).toStrictEqual(Array.from({ length: 3 }, () => 'library.inherited'));
        expect(fleet.text('machinefiles/web.yaml')).toBe(before);
    });

    test('with own, all it inherits is copied first and nothing is lost', async () => {
        // Given - a file that inherits two plugins and a size
        const { fleet, library } = world();

        // When - a plugin is added and the processors changed in its own copy
        await library.change(
            context,
            changing('@fleet/web', { add: ['@spwn/git'], cpus: '8', own: 'true' }),
        );

        // Then - the inherited plugins, the pinned one whole, and the memory are all there
        expect(fleet.text('machinefiles/web.yaml')).toBe(
            [
                'kind: machinefile',
                'summary: Web.',
                "extends: '@fleet/base'",
                'size: { cpus: 8, memory: 4G }',
                'plugins:',
                "    - '@fleet/lint'",
                "    - { name: '@fleet/node', version: '24' }",
                "    - '@spwn/git'",
                '',
            ].join('\n'),
        );
    });

    test('a plugin that comes from a pack is not dropped here', async () => {
        // Given - a Machinefile whose pack holds git
        const { library } = world();

        // When - git is dropped
        const asked = library.change(context, changing('dev', { drop: ['@spwn/git'] }));

        // Then - the pack is named
        await expect(asked).rejects.toThrow('@spwn/agent-ready');
        await expect(refusal(asked)).resolves.toBe('library.through-pack');
    });

    test('a drop says nothing is uninstalled', async () => {
        // Given - a Machinefile with one pack
        const { library } = world();

        // When - the pack is dropped
        const answer = await library.change(
            context,
            changing('dev', { drop: ['@spwn/agent-ready'] }),
        );

        // Then - its line alone is gone, and the answer says what takes it back
        expect(answer.lines).toStrictEqual([
            { is: 'packs: []', line: 4, was: 'packs:' },
            { line: 5, was: "  - '@spwn/agent-ready' # the agents" },
        ]);
        expect(answer.notices?.join(' ')).toContain('--remove');
    });

    test.each([
        ['a piece of his in a shared file', 'base', { add: ['tools'] }, 'unreachable-piece'],
        ['a file that ships', '@spwn/agent-ready', { add: ['@spwn/git'] }, 'not-yours'],
        ['nothing', 'base', {}, 'value-refused'],
        ['the same both ways', 'base', { add: ['tools'], drop: ['tools'] }, 'value-refused'],
        ['a plugin as an image', 'base', { image: '@spwn/git' }, 'value-refused'],
        ['processors in words', 'base', { cpus: 'many' }, 'value-refused'],
        ['a size for a pack', 'tools-base', { cpus: '2' }, 'value-refused'],
        ['a piece there is not', 'base', { add: ['@spwn/ghost'] }, 'no-file'],
    ] as const)('%s is refused', async (_what, name, change, code) => {
        // Given - the same world, read before
        const { fleet, library } = world();
        const before = new Map(fleet.files);

        // When - it is asked
        const named = name.startsWith('@') ? name : `@fleet/${name}`;
        const asked = await refusal(library.change(context, changing(named, change)));

        // Then - in its own words, and no file changed
        expect(asked).toBe(`library.${code}`);
        expect(fleet.files).toStrictEqual(before);
    });

    test('an amount no create could read is refused, with how to write one', async () => {
        // Given - amounts of no unit, of none at all, and under a whole gigabyte of disk
        const { library, yours } = world();
        const before = yours.text('machinefiles/dev.yaml');
        const asked = [{ memory: 'lots' }, { memory: '0G' }, { cpus: '1.5' }, { disk: '512M' }];

        // When - each is asked
        const said = await Promise.all(
            asked.map(async (one) => await refusal(library.change(context, changing('dev', one)))),
        );

        // Then - none is written
        expect(said).toStrictEqual(asked.map(() => 'library.value-refused'));
        expect(yours.text('machinefiles/dev.yaml')).toBe(before);
    });

    test('a value its owner refuses leaves the file as it was', async () => {
        // Given - a judge that refuses a small disk
        const { library, yours } = world({
            judge: (raw) => (raw.includes('disk: 1G') ? ['size: give a larger disk'] : []),
        });
        const before = yours.text('machinefiles/dev.yaml');

        // When - one is asked
        const asked = library.change(context, changing('dev', { disk: '1G' }));

        // Then - in the words of whoever refuses it
        await expect(asked).rejects.toThrow('give a larger disk');
        expect(yours.text('machinefiles/dev.yaml')).toBe(before);
    });

    test('a shared piece says every Machinefile and machine it touches, and a plan writes nothing', async () => {
        // Given - a pack two files reach, one through its parent, and machines by name and by path
        const { fleet, library } = world();
        const before = new Map(fleet.files);

        // When - a change of it is foretold, and the file is shown
        const plan = await library.changing(
            context,
            changing('@fleet/tools-base', { add: ['@spwn/git'] }),
        );
        const shown = await library.show(context, { name: '@fleet/tools-base' });

        // Then - both are named, and nothing is written
        expect(plan.steps).toStrictEqual([
            'Add line 4: plugins:',
            "Add line 5:     - '@spwn/git'",
            'Machinefiles it touches: @fleet/base, @fleet/web',
            'Machines that follow one, none changed until you apply: one, two',
            'These files cannot be read, and may name it too: torn',
        ]);
        expect(shown.touches).toStrictEqual(['@fleet/base', '@fleet/web']);
        expect(fleet.files).toStrictEqual(before);
    });

    test('machines nobody can read are never said to be none', async () => {
        // Given - a Mac whose machines cannot be read
        const { library, yours } = world({
            following: async () => await Promise.reject(new Error('no such folder')),
        });
        const before = yours.text('machinefiles/dev.yaml');

        // When - a change is asked
        const asked = library.change(context, changing('dev', { cpus: '8' }));

        // Then - it is refused, and nothing is written
        await expect(asked).rejects.toThrow('the machines of this Mac');
        expect(yours.text('machinefiles/dev.yaml')).toBe(before);
    });

    test('a save between the read and the write is kept, and the change goes over it', async () => {
        // Given - a file saved by someone else just before the first write
        const { library, yours } = world({ saves: 1 });

        // When - a pack is added
        await library.change(context, changing('dev', { add: ['tools'] }));

        // Then - their line and the pack are both there
        expect(yours.text('machinefiles/dev.yaml')).toContain('# saved 1');
        expect(yours.text('machinefiles/dev.yaml')).toContain("- 'tools'");
    });

    test('a file that keeps changing is refused after three tries', async () => {
        // Given - a save before every write
        const { library, yours } = world({ saves: 9 });

        // When - a pack is added
        const asked = await refusal(library.change(context, changing('dev', { add: ['tools'] })));

        // Then - it is refused, and the last save stands
        expect(asked).toBe('library.meanwhile');
        expect(yours.text('machinefiles/dev.yaml')).toContain('# saved 3');
        expect(yours.text('machinefiles/dev.yaml')).not.toContain("- 'tools'");
    });

    test('a file changed since it was shown is refused at once', async () => {
        // Given - a file shown, then saved by someone else
        const { library, yours } = world();
        const { sum } = await library.show(context, { name: 'dev' });
        const file = 'machinefiles/dev.yaml';
        yours.files.set(file, new TextEncoder().encode(`${yours.text(file)}# theirs\n`));

        // When - a change is asked of the text that was shown
        const asked = library.change(context, changing('dev', { add: ['tools'], seen: sum }));

        // Then - it is refused
        expect(failure(await asked.catch((error: unknown) => error))?.mode.code).toBe(
            'library.meanwhile',
        );
    });
});
