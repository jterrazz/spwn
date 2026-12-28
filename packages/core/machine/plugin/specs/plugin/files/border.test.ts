import {
    existsSync,
    lstatSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import {
    applied,
    at2,
    begin,
    end,
    home,
    manifestOf,
    modeOf,
    planned,
    plugin,
    removed,
    roots,
    run,
    runsOf,
    zsh,
} from '../../../__tests__/plugin/files/home.ts';
import { loadedAt, marks } from '../../../internal/domain/filed.ts';
import { included } from '../../../internal/domain/landed.ts';

// value: a `.zshrc` shaped as a real one: a shebang-less script with tabs, CRLF on one line, bytes that are no UTF-8,
// a NUL, a line that looks like a marker of another program, trailing spaces, and no line end at its end.
function zshrc(): Buffer {
    const opening =
        '# ~/.zshrc of the owner\nexport PATH="$HOME/bin:$PATH"\n\talias ll="ls -la"  \n';
    const conda = '# >>> conda initialize >>>\r\n__conda_setup="$(conda shell.zsh hook)"\n';
    const closing = '# <<< conda initialize <<<\n\n\nsetopt HIST_IGNORE_DUPS\nPROMPT="%~ %# "';
    const first = Buffer.from(`${opening}${conda}`);
    const odd = Buffer.from([0xff, 0xfe, 0x00, 0x41, 0x0a]);
    const last = Buffer.from(closing);
    return Buffer.concat([first, odd, last]);
}

// value: the bytes of a file with the one block between the markers cut out, by this test's own reading of them.
function outside(bytes: Buffer): Buffer {
    const from = bytes.indexOf(`${begin}\n`);
    const to = bytes.indexOf(`${end}\n`);
    return from === -1 || to === -1
        ? bytes
        : Buffer.concat([bytes.subarray(0, from), bytes.subarray(to + end.length + 1)]);
}

// value: a plugin whose file names the editor of Git, included in his .gitconfig.
function editing(editor: string) {
    return manifestOf(
        [{ from: 'files/git.inc', 'include-in': '~/.gitconfig' }],
        [`[core]\n\teditor = ${editor}\n`],
    );
}

describe('border', () => {
    afterEach(() => {
        for (const root of roots.splice(0)) {
            rmSync(root, { force: true, recursive: true });
        }
    });

    // invariant: every byte of the owner's file outside Spwn's two markers is kept, whatever those bytes are; where
    // his file had no line end at its end, one is added before the block and goes back with it.
    test('a real-shaped .zshrc keeps every byte outside the markers, written, written again and taken back', async () => {
        // Given - a home whose .zshrc holds tabs, CRLF, bytes that are no UTF-8, a NUL, and no line end at its end
        const at = home();
        const his = zshrc();
        writeFileSync(join(at, '.zshrc'), his, { mode: 0o640 });

        // When - the block is written, planned again, written again from a changed plugin, and taken back
        const first = await applied(at, zsh);
        const written = readFileSync(join(at, '.zshrc'));
        const again = await planned(at, zsh);
        const moved = await applied(at, zsh, { plugin, sum: `sha256:${'b'.repeat(64)}` });
        const rewritten = readFileSync(join(at, '.zshrc'));
        const kept = readFileSync(join(at, loadedAt(plugin, 'files/zshrc.zsh')), 'utf8');
        const taken = await removed(at);
        const after = readFileSync(join(at, '.zshrc'));

        // Then - his bytes are there whole each time, the block after them, and at the end the file is his again
        const loaded = loadedAt(plugin, 'files/zshrc.zsh');
        const block = `${begin}\nif [ -r "$HOME/${loaded}" ]; then . "$HOME/${loaded}"; fi\n${end}\n`;
        const ended = Buffer.concat([his, Buffer.from('\n')]);
        const blocked = Buffer.concat([ended, Buffer.from(block)]);
        expect([
            first,
            written.equals(blocked),
            outside(written).equals(ended),
            again,
            moved.exits,
            rewritten.equals(written),
            taken,
            after.equals(his),
            modeOf(at, '.zshrc'),
            [kept, existsSync(join(at, loaded))],
            existsSync(join(at, marks)) ? readdirSync(join(at, marks)) : [],
        ]).toStrictEqual([
            { exits: [0, 0], said: [] },
            true,
            true,
            [],
            [0, 0],
            true,
            [0, 0],
            true,
            0o640,
            ['export EDITOR=zed\n', false],
            [],
        ]);
    });

    // invariant: the line end Spwn added before its block is taken back only while it is still Spwn's to take: every
    // byte before the block as it was when Spwn added it, and nothing after the block. A byte of his written since
    // on either side, and the block alone is cut: what is left is, byte for byte, what he has outside the markers.
    test.each([
        ['nothing', (text: string): string => text, 'foo'],
        [
            'a line of his before the block',
            (text: string): string => text.replace(`foo\n${begin}`, `foo\nbar\n${begin}`),
            'foo\nbar\n',
        ],
        ['another first line', (text: string): string => text.replace('foo\n', 'fou\n'), 'fou\n'],
        ['a line of his after the block', (text: string): string => `${text}baz\n`, 'foo\nbaz\n'],
        [
            'the line end after the end marker removed',
            (text: string): string => text.slice(0, -1),
            'foo',
        ],
        [
            'a line of his before the block and the line end after the end marker removed',
            (text: string): string =>
                text.replace(`foo\n${begin}`, `foo\nbar\n${begin}`).slice(0, -1),
            'foo\nbar\n',
        ],
    ])(
        'a block written after a file with no line end, then %s changed by him, is taken back with every byte of his kept',
        async (_what, edit, left) => {
            // Given - a .zshrc with no line end at its end, the block written after it, then his edit
            const at = home();
            writeFileSync(join(at, '.zshrc'), 'foo');
            const written = await applied(at, zsh);
            const blocked = readFileSync(join(at, '.zshrc'), 'utf8');
            const his = edit(blocked);
            writeFileSync(join(at, '.zshrc'), his);

            // When - the plugin's files are taken back
            const taken = await removed(at);
            const after = readFileSync(join(at, '.zshrc'));

            // Then - the block is gone, and what is left is his bytes outside the markers, less only Spwn's own line end
            const [body = ''] = blocked.slice(4).split(end);
            expect([
                written.exits,
                blocked.startsWith(`foo\n${begin}\n`),
                taken,
                after.toString('utf8'),
                outside(Buffer.from(his)).toString('utf8').startsWith(left),
                after.includes(begin) || after.includes(end) || body === '',
            ]).toStrictEqual([[0, 0], true, [0, 0], left, true, false]);
        },
    );

    // invariant: the sum of the bytes before the block rides with the mark through a block written again, and a mark
    // that holds no such sum takes no line end back.
    test('the added line end goes back after a block written again, and stays under a mark with no sum of the bytes before', async () => {
        // Given - two homes whose .zshrc had no line end; one block written again, one mark cut to its first line
        const [again, bare] = [home(), home()];
        writeFileSync(join(again, '.zshrc'), 'foo');
        writeFileSync(join(bare, '.zshrc'), 'foo');
        await applied(again, zsh);
        const rewritten = await applied(again, zsh, { plugin, sum: `sha256:${'b'.repeat(64)}` });
        await applied(bare, zsh);
        const lines = readdirSync(join(bare, marks)).map((name) => {
            const mark = readFileSync(join(bare, marks, name), 'utf8');
            const [first = ''] = mark.split('\n');
            writeFileSync(join(bare, marks, name), `${first}\n`);
            return mark.split('\n').length - 1;
        });

        // When - both are taken back
        const taken = [await removed(again), await removed(bare)];

        // Then - the first is his file again, the second keeps the line end no sum vouches for
        expect([
            rewritten.exits,
            lines.toSorted((one, other) => one - other),
            taken,
            readFileSync(join(again, '.zshrc'), 'utf8'),
            readFileSync(join(bare, '.zshrc'), 'utf8'),
        ]).toStrictEqual([
            [0, 0],
            [1, 2],
            [
                [0, 0],
                [0, 0],
            ],
            'foo',
            'foo\n',
        ]);
    });

    // invariant: each of the four files takes its own line, and ssh's block opens its file.
    test('each of the four files gets the line its reader reads, ssh before the first host', async () => {
        // Given - a home with an ssh configuration and a gitconfig of the owner's
        const at = home();
        mkdirSync(join(at, '.ssh'), { mode: 0o700 });
        writeFileSync(join(at, '.ssh/config'), 'Host mini\n    User ops\n', { mode: 0o600 });
        writeFileSync(join(at, '.gitconfig'), '[user]\n\tname = Him\n');
        const manifest = manifestOf(
            included.map((into, index) => ({ from: `f${String(index)}`, 'include-in': into })),
            ['a\n', 'b\n', '[alias]\n\tst = status\n', 'Host *\n    AddKeysToAgent yes\n'],
        );

        // When - the plan is carried, then planned again
        const carried = await applied(at, manifest);
        const again = await planned(at, manifest);

        // Then - four files loaded by four blocks, his lines kept, nothing left to plan
        expect([
            carried.exits.every((exit) => exit === 0),
            carried.exits.length,
            again,
            readFileSync(join(at, '.zprofile'), 'utf8'),
            readFileSync(join(at, '.gitconfig'), 'utf8'),
            readFileSync(join(at, '.ssh/config'), 'utf8'),
            modeOf(at, '.zprofile'),
            modeOf(at, at2(3)),
        ]).toStrictEqual([
            true,
            8,
            [],
            `${begin}\nif [ -r "$HOME/${at2(1)}" ]; then . "$HOME/${at2(1)}"; fi\n${end}\n`,
            `[user]\n\tname = Him\n${begin}\n[include]\n\tpath = ~/${at2(2)}\n${end}\n`,
            `${begin}\nInclude ~/${at2(3)}\n${end}\nHost mini\n    User ops\n`,
            0o600,
            0o600,
        ]);
    });

    // invariant: his .gitconfig keeps one block however often the plugin is applied, and his own lines to the byte.
    test('the one block of a plugin is read by Git through two applies, and his own lines through its taking back', async () => {
        // Given - his .gitconfig with an include of his own, and a plugin that gives one
        const at = home();
        const his = '[include]\n\tpath = ~/mine.inc\n[user]\n\tname = Him\n';
        writeFileSync(join(at, '.gitconfig'), his);
        writeFileSync(join(at, 'mine.inc'), '[alias]\n\tst = status\n');
        const asked = (key: string): string =>
            Bun.spawnSync(['git', 'config', '--global', '--includes', '--get-all', key], {
                cwd: at,
                env: { HOME: at, PATH: '/usr/bin:/bin' },
            })
                .stdout.toString()
                .trim();
        const read = () => ['core.editor', 'alias.st', 'user.name'].map(asked);

        // When - it is applied, applied again as it is, applied with another text, then taken back
        const first = await applied(at, editing('zed'));
        const one = read();
        const same = await planned(at, editing('zed'));
        const next = { plugin, sum: `sha256:${'b'.repeat(64)}` };
        const second = await applied(at, editing('vim'), next);
        const two = read();
        const blocks = readFileSync(join(at, '.gitconfig'), 'utf8').split('path = ').length - 1;
        const taken = await removed(at);

        // Then - one block beside his include, and his file byte for byte at the end
        expect([first.exits, one, same]).toStrictEqual([[0, 0], ['zed', 'status', 'Him'], []]);
        expect([second.exits.every((exit) => exit === 0), two, blocks]).toStrictEqual([
            true,
            ['vim', 'status', 'Him'],
            2,
        ]);
        expect([taken, readFileSync(join(at, '.gitconfig'), 'utf8')]).toStrictEqual([[0, 0], his]);
    });

    // invariant: a block the owner took out is never written back, one he edited is his and left, and markers that do
    // not pair leave the file as it is; each is said by the plan and none is a step.
    test('a block he took out, edited or broke is left, and the plan says so', async () => {
        // Given - three homes where the block was written, then taken out, edited, and cut of its end marker
        const [gone, edited, broken] = [home(), home(), home()];
        for (const at of [gone, edited, broken]) {
            writeFileSync(join(at, '.zshrc'), 'his\n');
            await applied(at, zsh);
        }
        const whole = readFileSync(join(edited, '.zshrc'), 'utf8');
        writeFileSync(join(gone, '.zshrc'), 'his\n');
        writeFileSync(join(edited, '.zshrc'), whole.replace('if [ -r', 'true || if [ -r'));
        writeFileSync(join(broken, '.zshrc'), whole.replace(`${end}\n`, ''));

        // When - each is planned again from a plugin whose file changed, and the broken one's step of before is run
        const changed = { plugin, sum: `sha256:${'c'.repeat(64)}` };
        const plans = [
            await applied(gone, zsh, changed),
            await applied(edited, zsh, changed),
            await applied(broken, zsh, changed),
        ];

        // Then - only the loaded file is placed again; no block is written, and each file is as he left it
        expect([
            plans.map((one) => one.exits),
            plans.map((one) => one.said),
            readFileSync(join(gone, '.zshrc'), 'utf8'),
            readFileSync(join(edited, '.zshrc'), 'utf8') ===
                whole.replace('if [ -r', 'true || if [ -r'),
            readFileSync(join(broken, '.zshrc'), 'utf8') === whole.replace(`${end}\n`, ''),
        ]).toStrictEqual([
            [[0], [0], [0]],
            [
                [
                    `${plugin}: its block was taken out of ~/.zshrc since Spwn wrote it: it is not written back`,
                ],
                [
                    `${plugin}: its block in ~/.zshrc is not as Spwn wrote it: it is the owner's now, and left`,
                ],
                [
                    `${plugin}: the markers of its block do not pair in ~/.zshrc: the file is left as it is until its owner mends or removes them`,
                ],
            ],
            'his\n',
            true,
            true,
        ]);
    });

    // invariant: what the plan saw is checked again by the step itself, on the machine, when it runs: a file that
    // changed in between, a link, or a folder stops the step with every byte as it was.
    test('a step run over a file that is no longer what the plan saw writes nothing', async () => {
        // Given - plans made on fresh homes, each then changed before its step runs
        const [appeared, linked, edited, folder] = [home(), home(), home(), home()];
        const fresh = await runsOf(appeared);
        writeFileSync(join(appeared, '.zshrc'), `mine\n${begin}\nhis own\n${end}\n`);
        const overLink = await runsOf(linked);
        writeFileSync(join(linked, 'real'), 'elsewhere\n');
        symlinkSync(join(linked, 'real'), join(linked, '.zshrc'));
        writeFileSync(join(edited, '.zshrc'), 'his\n');
        await applied(edited, zsh);
        const rewrite = await runsOf(edited, { plugin, sum: `sha256:${'d'.repeat(64)}` });
        const before = readFileSync(join(edited, '.zshrc'), 'utf8').replace('if [ -r', 'if [ -x');
        writeFileSync(join(edited, '.zshrc'), before);
        const overFolder = await runsOf(folder);
        mkdirSync(join(folder, '.zshrc'));

        // When - each block step runs
        const exits = [
            run(appeared, fresh[1] ?? []),
            run(linked, overLink[1] ?? []),
            run(edited, rewrite[1] ?? []),
            run(folder, overFolder[1] ?? []),
        ];

        // Then - each is refused, and nothing of his moved
        expect([
            exits.map((exit) => exit !== 0),
            readFileSync(join(appeared, '.zshrc'), 'utf8'),
            readFileSync(join(linked, 'real'), 'utf8'),
            lstatSync(join(linked, '.zshrc')).isSymbolicLink(),
            readFileSync(join(edited, '.zshrc'), 'utf8') === before,
            readdirSync(folder).toSorted(),
        ]).toStrictEqual([
            [true, true, true, true],
            `mine\n${begin}\nhis own\n${end}\n`,
            'elsewhere\n',
            true,
            true,
            ['.config', '.zshrc'],
        ]);
    });
});
