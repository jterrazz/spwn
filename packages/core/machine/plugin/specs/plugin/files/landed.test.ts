import { settled } from '@spwn/test/double';
import { createHash } from 'node:crypto';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { bench, installing } from '../../../__tests__/plugin/bench.ts';

const context = background();

const closed =
    'which is none of the files Spwn keeps a block in: `~/.zshrc`, `~/.zprofile`, `~/.gitconfig`, `~/.ssh/config`, written exactly so, and no other';

const trusted =
    'a file never lands in `~/.ssh/`, a file a shell reads at its start, its login or its logout, `~/.inputrc`, `~/Library/LaunchAgents/`, `~/Library/LaunchDaemons/` or a folder named `bin`';

const owned =
    "lands in a folder Spwn keeps its own files in: no file of a plugin lands in `~/.spwn` or in Spwn's folder of `~/.config`, `~/.local/state` or `~/.local/share`";

// value: what an install of a plugin whose files are the lines given answers, with what it left behind it.
async function refused(lines: string): Promise<readonly unknown[]> {
    const { dev, root, shelf } = bench();
    root.library.set('evil', `kind: plugin\nsummary: 'Evil.'\nfiles:\n${lines}`);
    root.files.set('evil/keys', 'keys');
    const told = await dev.command(...installing('evil'));
    const rows = await shelf.rows(context);
    return [told, [...rows.keys()], root.asked, dev.ran.filter((line) => line !== 'uname -s')];
}

function unfit(sentence: string): readonly unknown[] {
    return [[2, '', `plugins.unfit: evil: ${sentence}`], [], [], []];
}

describe('landed', () => {
    afterEach(settled);

    // invariant: the files a block is kept in are four, written exactly so: every other file a shell, git
    // or ssh reads, another spelling of one of the four, and any path at all, is refused before anything is read.
    test.each([
        ['~/.bashrc'],
        ['~/.zshenv'],
        ['~/.zlogin'],
        ['~/.profile'],
        ['/etc/zlogin'],
        ['/etc/zshrc'],
        ['~/.ZSHRC'],
        ['~/.zshrc '],
        ['~/./.zshrc'],
        ['~/.ssh/../.zshrc'],
        ['~/.ssh/authorized_keys'],
        ['~/.ssh/config.d/spwn'],
        ['~/.config/git/config'],
        ['~/.gitconfig.local'],
        ['.zshrc'],
        ['$HOME/.zshrc'],
        ['~root/.zshrc'],
    ])('a file included in %s is refused as unfit before anything is read or run', async (into) => {
        // Given - a plugin whose file is loaded from that path
        const lines = `    - from: keys\n      include-in: ${JSON.stringify(into)}\n`;

        // When - it is installed
        const got = await refused(lines);

        // Then - refused whole, nothing recorded, root never asked, nothing run
        expect(got).toStrictEqual(
            unfit(`its file is included in ${JSON.stringify(into)}, ${closed}`),
        );
    });

    test.each([
        [
            'a file included whose name a shell reads as more than a path',
            "    - from: 'a b;c'\n      include-in: ~/.zshrc\n",
            'its file "a b;c" is included by a line Spwn generates, and is named by more than letters, digits and `._-`: a file a block loads is named by those alone',
        ],
        [
            'a whole file that lands among the marks of Spwn',
            '    - from: keys\n      to: ~/.config/spwn-next/placed/x\n',
            `its file "~/.config/spwn-next/placed/x" ${owned}`,
        ],
        [
            'a whole file that lands in the folder of another channel of Spwn',
            '    - from: keys\n      to: ~/.config/Spwn/included/x\n',
            `its file "~/.config/Spwn/included/x" ${owned}`,
        ],
        [
            'a whole file that lands in ~/.spwn',
            '    - from: keys\n      to: ~/.spwn/x\n',
            `its file "~/.spwn/x" ${owned}`,
        ],
        [
            'a whole file that lands in a folder named bin, whatever its mode',
            "    - from: keys\n      to: ~/.local/bin/run\n      mode: '0755'\n",
            `its file "~/.local/bin/run" lands where the machine runs or trusts what it finds: ${trusted}`,
        ],
        [
            'a file merged into a JSON file outside the closed list, one that runs code beyond an agent',
            '    - from: keys\n      merge-into: ~/.vscode/settings.json\n',
            'its file is merged into "~/.vscode/settings.json", which is none of the files Spwn merges into: `~/.claude/settings.json`, written exactly so, and no other',
        ],
        [
            'a file merged into a spelling of the one file, in another case',
            '    - from: keys\n      merge-into: ~/.Claude/settings.json\n',
            'its file is merged into "~/.Claude/settings.json", which is none of the files Spwn merges into: `~/.claude/settings.json`, written exactly so, and no other',
        ],
        [
            'a whole file one part of whose path ends with a space',
            '    - from: keys\n      to: "~/.config/tool /x"\n',
            'its file "~/.config/tool /x" lands at a path one part of which starts or ends with a space: a mark of Spwn\'s names a path by its words, and such a part is not read back as it was written',
        ],
        [
            'a whole file whose path holds a pattern',
            '    - from: keys\n      to: "~/.config/tool/* x"\n',
            'its file "~/.config/tool/* x" lands at a path that holds `*`, `?` or `[`: a shell reads such a path as a pattern of other files',
        ],
        [
            'two files that land at one place, read as a Mac reads it',
            '    - from: keys\n      to: ~/.config/tool/a\n    - from: keys\n      to: ~/.config/Tool/A\n',
            'two of its files land at "~/.config/Tool/A": a plugin puts one file at one place',
        ],
        [
            'two files included in one file',
            '    - from: keys\n      include-in: ~/.zshrc\n    - from: keys\n      include-in: ~/.zshrc\n',
            'two of its files land at "~/.zshrc": a plugin puts one file at one place',
        ],
    ])('%s is refused as unfit before anything is read or run', async (_what, lines, sentence) => {
        // Given - a plugin with those files

        // When - it is installed
        const got = await refused(lines);

        // Then - refused whole, nothing recorded, root never asked, nothing run
        expect(got).toStrictEqual(unfit(sentence));
    });

    // invariant: a file is placed as text: one that is no UTF-8, holds a NUL or is past 64 KiB is refused before a
    // plan is shown, since it could not ride as a word of its step.
    test.each([
        ['holds a NUL', 'a\0b'],
        ['is past 64 KiB', 'x'.repeat(64 * 1024 + 1)],
    ])('a file that %s is refused as unfit', async (_what, text) => {
        // Given - a plugin whose file holds that
        const { dev, root } = bench();
        root.library.set(
            'evil',
            "kind: plugin\nsummary: 'Evil.'\nfiles:\n    - from: keys\n      to: ~/.config/k\n",
        );
        root.files.set('evil/keys', text);

        // When - it is installed
        const told = await dev.command(...installing('evil'));

        // Then - refused, nothing run
        expect([told, dev.ran.filter((line) => line !== 'uname -s')]).toStrictEqual([
            [
                2,
                '',
                'plugins.unfit: evil: its file "keys" is no text of at most 64 KiB, in UTF-8 with no NUL: a file is placed as text',
            ],
            [],
        ]);
    });

    // invariant: through the calls themselves, a file whose text names a program that reaches root is planned by its
    // lines and installed: the guard of a user step reads the step, never the text it places.
    test('a plugin whose file names sudo in its text is planned by its lines and installed', async () => {
        // Given - dev, and a plugin of a prompt whose file holds a module named sudo
        const { dev, root } = bench();
        const text = '[sudo]\ndisabled = false\n';
        root.library.set(
            'prompt',
            "kind: plugin\nsummary: 'A prompt.'\nfiles:\n    - from: starship.toml\n      to: ~/.config/starship.toml\n",
        );
        root.files.set('prompt/starship.toml', text);

        // When - it is planned, then installed
        const planned = await dev.command('plugins', 'plan', '--on', 'dev', 'prompt');
        const installed = await dev.command(...installing('prompt'));

        // Then - the plan says the whole sum and the lines, and the install is carried
        const does = `prompt: place ~/.config/starship.toml, 2 lines, mode 0644, sha256 ${createHash('sha256').update(text).digest('hex')}:\n+[sudo]\n+disabled = false`;
        expect([
            planned[0],
            planned[1].includes(JSON.stringify(does)),
            installed[0],
            installed[2],
        ]).toStrictEqual([0, true, 0, '']);
    });
});
