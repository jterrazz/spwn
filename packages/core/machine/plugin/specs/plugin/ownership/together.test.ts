import { settled } from '@spwn/test/double';

import { strict } from '../../../../../extension/strict.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { installing, removal, updating } from '../../../__tests__/plugin/asked.ts';
import { following, inWorld, planOf } from '../../../__tests__/plugin/store.ts';
import type { World } from '../../../__tests__/plugin/world.adapter.ts';
import { carries, changed, planned } from '../../../contract/documents.ts';

const one = '@fleet/lint';
const two = '@fleet/check';

function manifestOf(manager: string, names: string): string {
    return `kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        ${manager}: ${names}\n`;
}

const beside = new Map([
    [one, manifestOf('uv', 'ruff')],
    [two, manifestOf('uv', 'ruff')],
]);

// value: an Ubuntu that holds what is given, and follows a file that names the plugins given.
function ubuntu(
    names: readonly string[],
    files: ReadonlyMap<string, string>,
    ...marks: readonly string[]
) {
    const declared = following({ plugins: JSON.stringify(names) });
    const dev = inWorld('linux', { beside: files, store: true }, new Map(), declared);
    for (const mark of marks) {
        dev.held.add(mark);
    }
    return dev;
}

// value: each command that changed a tool of uv.
function acts(dev: World): readonly string[] {
    return dev.ran.filter((line) => /^uv tool (?:install|uninstall|upgrade)/u.test(line));
}

function noticesOf(output: string): readonly string[] | undefined {
    return output === '' ? undefined : strict(output, changed).notices;
}

afterEach(settled);

describe('together', () => {
    // invariant: a tool Spwn installed for one plugin is Spwn's for the next one too, whenever that one comes.
    test.each([
        { first: one, last: two },
        { first: two, last: one },
    ])(
        'installed for $first then named by $last, it stays until neither names it',
        async ({ first, last }) => {
            // Given - the tool installed for one plugin
            const dev = ubuntu([one, two], beside, 'uv');
            const [installed] = await dev.command(...installing(first));

            // When - the other is planned, then installed, and each is removed
            const [, output] = await planOf(dev, last);
            const [joined, said] = await dev.command(...installing(last));
            const rows = await dev.shelf.rows(background());
            const [, left] = await dev.command(...removal(first));
            const between = dev.held.has('uv:ruff');
            const [, gone] = await dev.command(...removal(last));

            // Then - one install and one removal, two records, and nothing said of a stranger
            const { notices, steps } = strict(output, planned);
            expect([installed, joined, steps, notices]).toStrictEqual([0, 0, [], undefined]);
            expect([noticesOf(said), rows.size, between]).toStrictEqual([undefined, 2, true]);
            expect([noticesOf(left), noticesOf(gone)]).toStrictEqual([
                [`${first}: left ruff, another plugin needs it`],
                undefined,
            ]);
            expect(acts(dev)).toStrictEqual([
                'uv tool install ruff==1.0.0',
                'uv tool uninstall ruff',
            ]);
        },
    );

    test('the second plugin removed first, the tool stays for the first', async () => {
        // Given - one tool, two plugins installed one after the other
        const dev = ubuntu([one, two], beside, 'uv');
        await dev.command(...installing(one));
        await dev.command(...installing(two));

        // When - the second is removed, then the first
        const [, left] = await dev.command(...removal(two));
        const between = dev.held.has('uv:ruff');
        const [, gone] = await dev.command(...removal(one));

        // Then - it stayed, then went
        expect([noticesOf(left), between]).toStrictEqual([
            [`${two}: left ruff, another plugin needs it`],
            true,
        ]);
        expect([noticesOf(gone), dev.held.has('uv:ruff')]).toStrictEqual([undefined, false]);
    });

    test('both removed at once, the tool goes and nothing is said to stay', async () => {
        // Given - the same machine
        const dev = ubuntu([one, two], beside, 'uv');
        await dev.command(...installing(one));
        await dev.command(...installing(two));

        // When - both are removed by one command
        const [exit, said] = await dev.command(...removal(one, two));
        const rows = await dev.shelf.rows(background());

        // Then - one command, no word, no record
        expect([exit, noticesOf(said), dev.held.has('uv:ruff')]).toStrictEqual([
            0,
            undefined,
            false,
        ]);
        expect(rows).toStrictEqual(new Map());
    });

    test('a list asks uv for its tools once, however many plugins name one', async () => {
        // Given - a tool of the owner, which two plugins of the file name
        const dev = ubuntu([one, two], beside, 'uv', 'uv:ruff');

        // When - the list is read
        const [exit, output] = await dev.command('plugins', 'list', '--on', 'dev');

        // Then - both plugins are said, by one question
        expect(exit).toBe(0);
        expect(strict(output, carries).notices).toStrictEqual([
            expect.stringContaining(`${one}, ${two}: left ruff, it is on the machine`),
        ]);
        expect(dev.ran.filter((line) => line.includes('uv tool list'))).toHaveLength(1);
    });

    // invariant: the plugin that takes a receipt over takes the version with it, or nothing would say the tool behind.
    test('the plugin that remains goes on updating the tool', async () => {
        // Given - the first plugin removed, and the tool behind the index
        const dev = ubuntu([one, two], beside, 'uv');
        await dev.command(...installing(one));
        await dev.command(...installing(two));
        await dev.command(...removal(one));
        const rows = await dev.shelf.rows(background());
        await dev.shelf.aged(background());
        dev.held.add('uv-behind:ruff');
        dev.ran.splice(0);

        // When - the other is updated
        const [exit, said] = await dev.command(...updating(two));

        // Then - it is updated, with no word, and its record says the version
        expect([exit, noticesOf(said)]).toStrictEqual([0, undefined]);
        expect(acts(dev)).toStrictEqual(['uv tool install ruff==1.0.0']);
        expect([...rows.values()].join('')).toContain('"version":"1.0.0"');
    });

    test("a copy put in the place of Spwn's is no copy to share", async () => {
        // Given - the tool of the first plugin, installed again by hand
        const dev = ubuntu([one, two], beside, 'uv');
        await dev.command(...installing(one));
        dev.held.delete('uv:ruff');
        dev.held.add('uv:ruff');

        // When - the second plugin is installed
        const [exit, said] = await dev.command(...installing(two));
        const rows = await dev.shelf.rows(background());

        // Then - it is said, and no record is written for it
        expect([exit, noticesOf(said)]).toStrictEqual([
            0,
            [expect.stringContaining('Spwn does not know who installed it')],
        ]);
        expect(rows).toHaveProperty('size', 1);
    });

    // invariant: the record of a plugin says nothing of a tool its file names only since.
    test('a plugin whose file comes to name a tool of its owner leaves that tool', async () => {
        // Given - a plugin installed, then edited to name a tool its owner installed at an older version
        const files = new Map(beside);
        const dev = ubuntu([one], files, 'uv', 'uv:black', 'uv-behind:black');
        await dev.command(...installing(one));
        files.set(one, manifestOf('uv', 'black'));

        // When - it is installed again
        const [exit, said] = await dev.command(...installing(one));

        // Then - the owner's tool is as it was, and said
        expect([exit, noticesOf(said)]).toStrictEqual([
            0,
            [expect.stringContaining(`${one}: left black, it is on the machine`)],
        ]);
        expect([acts(dev), dev.held.has('uv-behind:black')]).toStrictEqual([
            ['uv tool install ruff==1.0.0'],
            true,
        ]);
    });
});
