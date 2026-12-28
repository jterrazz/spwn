import { settled } from '@spwn/test/double';

import { strict } from '../../../../../extension/strict.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { installing, updating } from '../../../__tests__/plugin/asked.ts';
import { following, inWorld } from '../../../__tests__/plugin/store.ts';
import { carries, changed } from '../../../contract/documents.ts';

const one = '@fleet/lint';
const bundled = '@fleet/bundled';
const tree = '@fleet/tree';

function manifestOf(manager: string, names: string): string {
    return `kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        ${manager}: ${names}\n`;
}

const beside = new Map([
    [one, manifestOf('uv', 'ruff')],
    [bundled, manifestOf('bun', 'serve')],
    [tree, manifestOf('apt', 'tree')],
]);

// value: an Ubuntu that holds what is given, and follows a file that names the plugins given.
function ubuntu(names: readonly string[], ...marks: readonly string[]) {
    const declared = following({ plugins: JSON.stringify(names) });
    const dev = inWorld('linux', { beside, store: true }, new Map(), declared);
    for (const mark of marks) {
        dev.held.add(mark);
    }
    return dev;
}

function noticesOf(output: string): readonly string[] | undefined {
    return output === '' ? undefined : strict(output, changed).notices;
}

afterEach(settled);

describe('refusing', () => {
    // invariant: a plugin that cannot be read now is said by its name, and never stops the update of the others.
    test.each([
        { marks: [], says: 'uv: it is not on the machine', state: 'absent' },
        { marks: ['uv', 'uv-failing'], says: 'uv: it did not answer', state: 'failing' },
    ])('a manager of the file $state leaves its plugin, and the rest is updated', async (given) => {
        // Given - a package of apt Spwn installed, and a tool of uv the file names
        const dev = ubuntu([tree, one], ...given.marks);
        const [installed] = await dev.command(...installing(tree));
        await dev.shelf.aged(background());
        dev.ran.splice(0);

        // When - everything is updated
        const [exit, said] = await dev.command(...updating());

        // Then - apt was asked, and the plugin of uv is named
        expect([installed, exit]).toStrictEqual([0, 0]);
        expect(
            dev.ran.filter(
                (line) => line.startsWith('apt-get install ') && line.includes(' --only-upgrade '),
            ),
        ).toHaveLength(1);
        expect(noticesOf(said)).toStrictEqual([
            expect.stringMatching(new RegExp(`${one}.*${given.says}`, 'u')),
        ]);
    });

    test('a list on that machine names the plugin too, and says the tools it could read', async () => {
        // Given - a tool of the owner, and a plugin whose manager is absent
        const dev = ubuntu([one, bundled], 'uv', 'uv:ruff');

        // When - the list is read
        const [exit, output] = await dev.command('plugins', 'list', '--on', 'dev');

        // Then - both are said
        expect(exit).toBe(0);
        expect(strict(output, carries).notices).toStrictEqual([
            expect.stringContaining(`${one}: left ruff, it is on the machine`),
            expect.stringContaining(`${bundled}: its tools could not be read`),
        ]);
    });

    test('a command already there is named, and no force is advised', async () => {
        // Given - a program of the owner named as the tool
        const dev = ubuntu([one], 'uv', 'command:ruff');

        // When - the plugin is installed
        const [exit, , error] = await dev.command(...installing(one));

        // Then - the reason is said
        expect(exit).not.toBe(0);
        expect(error).toContain(
            `${one}: uv installed nothing for ruff, because a command it brings is already there and is not its own: ruff`,
        );
        expect(error).not.toContain('force');
    });
});
