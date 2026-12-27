import {
    chmodSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    readlinkSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Step } from '../../../../../kernel/step/step.ts';
import { bun } from '../../../internal/domain/providers/bun.ts';

const homes: string[] = [];

// value: a Bun whose global packages each give one command, `<name>-run`, by a link beside its own to the package's
// folder, as Bun 1.5.0 lays them on Ubuntu 24.04.
const program = String.raw`#!/bin/sh
b="$HOME/.bun/bin"; g="$HOME/.bun/install/global/node_modules"
[ "$1 $2" != "pm bin" ] || { echo "$b"; exit 0; }
[ "$1 $2" != "pm ls" ] || { echo "$HOME/.bun/install/global node_modules (1 installed)"; exit 0; }
p=$3; case ${'$'}{p#@} in *@*) p=${'$'}{p%@*} ;; esac; n=${'$'}{p##*/}-run
case "$1" in
add) mkdir -p "$b" "$g/$p"; printf '#!/bin/sh\necho ran "$@"\n' >"$g/$p/cli.js"; chmod +x "$g/$p/cli.js"; ln -sf "../install/global/node_modules/$p/cli.js" "$b/$n" ;;
remove) rm -rf "$b/$n" "$g/$p/cli.js" ;;
esac
`;

// value: the file Spwn places for a command, whole.
const placed = (home: string, name: string) =>
    `#!/bin/sh\n# Spwn runs here a command Bun installed.\nexec '${home}/.bun/bin/${name}' "$@"\n`;

// value: a home with that Bun, and what runs a step of Spwn in it and says what a command is in the folder of links.
function ground() {
    const home = mkdtempSync(join(tmpdir(), 'spwn-bunlinks-'));
    homes.push(home);
    const [bin, folder] = [join(home, 'bin'), join(home, '.local/bin')];
    mkdirSync(bin);
    writeFileSync(join(bin, 'bun'), program);
    chmodSync(join(bin, 'bun'), 0o755);
    const run = (words: readonly string[]) => {
        const env = { HOME: home, PATH: `${bin}:/usr/bin:/bin` };
        const done = Bun.spawnSync([...words], { cwd: '/', env });
        return { exit: done.exitCode, output: done.stdout.toString() };
    };
    const carry = (step: Step | undefined) => run(step?.run() ?? ['false']).exit;
    const at = (name: string) => {
        try {
            return readlinkSync(join(folder, name)).replace(home, '~');
        } catch {
            const file = join(folder, name);
            if (!existsSync(file)) {
                return 'nothing';
            }
            return readFileSync(file, 'utf8') === placed(home, name) ? "Spwn's" : 'their file';
        }
    };
    return { at, carry, folder, run };
}

const plugin = '@fleet/tool';
const installs = (pkg: string) => bun.install?.({ pkg, plugin, version: '1.0.0' });
const removes = (pkg: string) => bun.remove?.([pkg], plugin)[0];

describe('bunlinks', () => {
    afterEach(() => {
        for (const home of homes.splice(0)) {
            rmSync(home, { force: true, recursive: true });
        }
    });

    test('the command of a package has its file, which runs it, and a removal takes back that one alone', () => {
        // Given - two packages, one of a scope
        const { at, carry, folder, run } = ground();
        const exits = ['tool', '@makers/other'].map((one) => carry(installs(one)));
        const linked = [at('tool-run'), at('other-run')];
        const ran = run([join(folder, 'tool-run'), 'a b', 'c']);

        // When - one is removed
        const removed = carry(removes('tool'));

        // Then - both had theirs, and the other still has
        expect([exits, linked, ran]).toStrictEqual([
            [0, 0],
            ["Spwn's", "Spwn's"],
            { exit: 0, output: 'ran a b c\n' },
        ]);
        expect([removed, at('tool-run'), at('other-run')]).toStrictEqual([0, 'nothing', "Spwn's"]);
    });

    test.each([
        [
            'a file',
            'their file',
            (at: string) => {
                writeFileSync(at, 'mine');
            },
        ],
        [
            'a link that leads nowhere',
            '/nowhere',
            (at: string) => {
                symlinkSync('/nowhere', at);
            },
        ],
    ])('%s of the person by that name stays, before and after', (_what, kept, lay) => {
        // Given - that name already taken
        const { at, carry, folder } = ground();
        mkdirSync(folder, { recursive: true });
        lay(join(folder, 'tool-run'));

        // When - the package is installed, then removed
        const exits = [carry(installs('tool')), carry(removes('tool'))];

        // Then - it is as it was
        expect([exits, at('tool-run')]).toStrictEqual([[0, 0], kept]);
    });

    test('a package from before the links is seen, and one step links it', () => {
        // Given - a package with no link, and a file by a name a new package gives
        const { at, carry, folder, run } = ground();
        carry(installs('tool'));
        rmSync(join(folder, 'tool-run'));
        writeFileSync(join(folder, 'new'), 'mine');
        const words = bun.links?.asks(['tool'], ['new', 'free']) ?? [];

        // When - Spwn looks, puts the link, and looks again
        const before = run(words);
        const exit = carry(bun.links?.put('tool', plugin));
        const after = run(words);

        // Then - the link was missing and is there; the name taken is said both times
        expect([before.output, after.output]).toStrictEqual([
            'taken new\nmissing tool\n',
            'taken new\n',
        ]);
        expect([before.exit, exit, after.exit, at('tool-run')]).toStrictEqual([0, 0, 0, "Spwn's"]);
    });

    test('a link its own program led elsewhere in its package is no other file, and stays', () => {
        // Given - a tool whose program put its own link in the place of Spwn's, as agent-browser does
        const { at, carry, folder, run } = ground();
        carry(installs('tool'));
        const its = '../../.bun/install/global/node_modules/tool/cli.js';
        rmSync(join(folder, 'tool-run'));
        symlinkSync(its, join(folder, 'tool-run'));

        // When - Spwn looks for that name, and the tool is removed
        const { output } = run(bun.links?.asks([], ['tool-run']) ?? []);
        const left = run(bun.links?.left?.asks(['tool', 'none']) ?? []);
        const removed = carry(removes('tool'));

        // Then - the name is not said taken, and the link, no longer Spwn's, is left and said
        expect([output, removed, at('tool-run')]).toStrictEqual(['', 0, its]);
        expect(bun.links?.left?.names(left.output)).toStrictEqual(['tool-run']);
    });

    test('a link an engine before this one placed goes with its package, and is said by nothing', () => {
        // Given - a package whose command has the link itself
        const { at, carry, folder, run } = ground();
        carry(installs('tool'));
        rmSync(join(folder, 'tool-run'));
        symlinkSync(join(folder, '../../.bun/bin/tool-run'), join(folder, 'tool-run'));

        // When - Spwn looks at it, and the package is removed
        const looks = [
            run(bun.links?.asks(['tool'], ['tool-run']) ?? []),
            run(bun.links?.left?.asks(['tool']) ?? []),
        ];
        const removed = carry(removes('tool'));

        // Then - nothing was missing, taken or left, and it is gone
        const nothing = { exit: 0, output: '' };
        expect([looks, removed, at('tool-run')]).toStrictEqual([[nothing, nothing], 0, 'nothing']);
    });

    test('a file of Spwn a person changed since stays', () => {
        // Given - the file of a command, with a word of the person
        const { at, carry, folder, run } = ground();
        carry(installs('tool'));
        writeFileSync(join(folder, 'tool-run'), '# mine\n', { flag: 'a' });

        // When - Spwn looks at it, and the package is removed
        const left = run(bun.links?.left?.asks(['tool']) ?? []);
        const removed = carry(removes('tool'));

        // Then - it is said, and is as it was
        expect([left.output, removed, at('tool-run')]).toStrictEqual([
            'left tool-run\n',
            0,
            'their file',
        ]);
    });

    // invariant: a command with no file in the folder of links, where none can be put, is known before Bun runs; one whose
    // file is there needs nothing written.
    test('a folder of links that cannot be written is said when a command has no file in it', () => {
        // Given - a package installed, then the folder of links closed, and a home where it cannot be made
        const { carry, folder, run } = ground();
        carry(installs('tool'));
        const bare = ground();
        mkdirSync(join(bare.folder, '../../.bun/bin'), { recursive: true });
        const asks = (one: ReturnType<typeof ground>, commands: readonly string[]) =>
            one.run(bun.commands?.there('tool', commands) ?? []).output;
        const open = asks({ ...bare, run }, ['tool-run', 'tool-more']);
        const makes = asks(bare, ['tool-run']);
        chmodSync(folder, 0o555);
        chmodSync(join(bare.folder, '../..'), 0o555);

        // When - the commands of its next version are asked about
        const same = asks({ ...bare, run }, ['tool-run']);
        const more = asks({ ...bare, run }, ['tool-run', 'tool-more']);
        const none = asks(bare, ['tool-run']);
        chmodSync(folder, 0o755);
        chmodSync(join(bare.folder, '../..'), 0o755);

        // Then - only a command that would have no file is said
        expect([open, makes, same, more, none]).toStrictEqual([
            '',
            '',
            '',
            'unlinked\n',
            'unlinked\n',
        ]);
        expect(bun.commands?.unlinked(more)).toBe(true);
    });

    test('an install that fails fails its step, and links nothing', () => {
        // Given - a machine with no Bun
        const { at, carry, folder } = ground();
        rmSync(join(folder, '../../bin/bun'));

        // When - the package is installed
        const exit = carry(installs('tool'));

        // Then - the step says so
        expect([exit, at('tool-run')]).toStrictEqual([127, 'nothing']);
    });
});
