import { settled } from '@spwn/test/double';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    renameSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { installing, recordOf } from '../__setup__/bench.ts';
import { convert, folder, inWorld, planOf } from '../__setup__/store.ts';

const revision = 'dfbf8c510a15e4f824e46d2676eaed4e898449c5';
const targets = [
    ['bun', '.bun/bin/bun', 'linux'],
    ['git', 'tools', 'macos'],
    [
        'hyperframes-chrome',
        '.cache/hyperframes/chrome/chrome-headless-shell/linux-1/chrome-headless-shell-linux64/chrome-headless-shell',
        'linux',
    ],
    ['hyperframes-quiet', '.hyperframes/config.json', 'linux'],
    ['ohmyzsh', '.oh-my-zsh/oh-my-zsh.sh', 'linux'],
    ['rustup', '.cargo/bin/rustup', 'macos'],
    ['starship', '.local/bin/starship', 'linux'],
    ['uv', '.local/bin/uv', 'linux'],
] as const;

const homes: string[] = [];

function fixture(
    plugin: string,
    file: string,
    shortened: (body: string) => string = (body) => body,
) {
    const home = mkdtempSync(join(tmpdir(), 'installer-'));
    homes.push(home);
    const bin = join(home, 'bin');
    mkdirSync(bin);
    const target = join(home, file);
    mkdirSync(dirname(target), { recursive: true });
    for (const word of ['curl', 'git', 'xcode-select', 'hyperframes']) {
        writeFileSync(
            join(bin, word),
            `#!/bin/sh
if [ "$1" = -p ] && [ -f "$HOME/tools" ]; then exit 0; fi
echo "$@" >> "$HOME/calls"
exit 81
`,
            { mode: 0o755 },
        );
    }
    const body = shortened(readFileSync(join(folder, plugin, 'scripts/install.sh'), 'utf8'));
    const run = () => {
        const result = Bun.spawnSync(
            plugin === 'rustup' ? ['/bin/bash', '--posix', '-c', body] : ['/bin/sh', '-c', body],
            {
                cwd: home,
                env: { HOME: home, PATH: `${bin}:/usr/bin:/bin`, TMPDIR: home },
            },
        );
        return { errors: result.stderr.toString(), exit: result.exitCode, output: '' };
    };
    return { body, home, run, target };
}

describe('conversion', () => {
    afterEach(settled);

    afterAll(() => {
        for (const home of homes.splice(0)) {
            rmSync(home, { force: true, recursive: true });
        }
    });

    test.each(targets)(
        '%s keeps the previous install and settles once',
        async (plugin, file, os) => {
            // Given - the exact inline manifest and a complete installation with an owner edit
            const old = Bun.spawnSync(['git', 'show', `${revision}:store/plugins/${plugin}.yaml`], {
                cwd: folder,
            });
            expect(old.exitCode).toBe(0);
            const { body, home, run, target } = fixture(plugin, file);
            const edit = '{"telemetryEnabled":false,"owner":"edited"}\n';
            writeFileSync(target, edit, { mode: 0o755 });
            if (plugin === 'uv') {
                writeFileSync(`${target}x`, edit, { mode: 0o755 });
            }
            for (const proxy of plugin === 'rustup' ? ['cargo', 'rustc'] : []) {
                writeFileSync(join(dirname(target), proxy), edit, { mode: 0o755 });
            }

            // When - the approved replacement runs against the same home
            const result = await convert({
                name: `@spwn/${plugin}`,
                os,
                previous: old.stdout.toString(),
                current: readFileSync(join(folder, `${plugin}.yaml`), 'utf8'),
                body,
                run,
            });

            // Then - the approved step settles and the next plan has no work
            expect(result).toStrictEqual({
                commands: [
                    [0, ''],
                    [0, ''],
                    [0, ''],
                    [0, ''],
                ],
                before: ['script', undefined],
                after: [[body], undefined, []],
                changed: true,
                count: 1,
                steps: [],
            });
            expect([readFileSync(target, 'utf8'), existsSync(join(home, 'calls'))]).toStrictEqual([
                edit,
                false,
            ]);
        },
    );

    test.each(targets.filter(([plugin]) => plugin !== 'git' && plugin !== 'hyperframes-chrome'))(
        '%s refuses a collision before invoking a publisher',
        (plugin, file) => {
            // Given - a directory, an incomplete file or a dangling link at the destination
            const { home, run, target } = fixture(plugin, file);
            mkdirSync(target);
            const directory = run();
            rmSync(target, { recursive: true });
            const edit = plugin === 'ohmyzsh' ? '' : 'owner';
            writeFileSync(target, edit);
            const partial = run();
            expect(readFileSync(target, 'utf8')).toBe(edit);
            rmSync(target);
            symlinkSync('absent', target);
            const link = run();

            // Then - the owner has to reconcile the conflict
            expect([directory.exit, partial.exit, link.exit].every((exit) => exit !== 0)).toBe(
                true,
            );
            expect(existsSync(join(home, 'calls'))).toBe(false);
        },
    );

    test.each(targets.filter(([plugin]) => plugin === 'ohmyzsh' || plugin === 'starship'))(
        '%s accepts a complete installation the owner keeps behind a linked folder',
        (plugin, file) => {
            // Given - the folder of the installation moved elsewhere, with a link in its place
            const { home, run, target } = fixture(plugin, file);
            writeFileSync(target, 'owner', { mode: 0o755 });
            renameSync(dirname(target), join(home, 'moved'));
            symlinkSync('../moved', dirname(target));
            if (plugin === 'ohmyzsh') {
                rmSync(dirname(target));
                symlinkSync('moved', dirname(target));
            }

            // Then - nothing is fetched and the link stays
            expect(run()).toStrictEqual({ errors: '', exit: 0, output: '' });
            expect([readFileSync(target, 'utf8'), existsSync(join(home, 'calls'))]).toStrictEqual([
                'owner',
                false,
            ]);
        },
    );

    test('hyperframes-quiet hands the settings any command wrote to the official command', () => {
        // Given - the settings a first HyperFrames command leaves, its telemetry on
        const { home, run, target } = fixture('hyperframes-quiet', '.hyperframes/config.json');
        const minted = '{"telemetryEnabled":true,"commandCount":3}\n';
        writeFileSync(target, minted);

        // Then - the script writes nothing itself and asks HyperFrames for the change
        expect(run().exit).toBe(81);
        expect(readFileSync(target, 'utf8')).toBe(minted);
        expect(readFileSync(join(home, 'calls'), 'utf8')).toBe('telemetry disable\n');
    });

    test('bun installs beside a cache another Bun left', () => {
        // Given - a Bun home with a cache and no program
        const { home, run, target } = fixture('bun', '.bun/bin/bun');
        const cached = join(home, '.bun/install/cache/one');
        mkdirSync(dirname(cached), { recursive: true });
        writeFileSync(cached, 'owner');

        // Then - the publisher's script is asked for and the cache stays
        expect(run().exit).toBe(81);
        expect([existsSync(target), readFileSync(cached, 'utf8')]).toStrictEqual([false, 'owner']);
        expect(existsSync(join(home, 'calls'))).toBe(true);
    });

    // value: a run cut between two programs: the plugin, the one that is there, the one that is not.
    test.each([
        ['uv', '.local/bin/uv', '.local/bin/uvx'],
        ['uv', '.local/bin/uvx', '.local/bin/uv'],
        ['rustup', '.cargo/bin/rustup', '.cargo/bin/cargo'],
    ])('%s cut in half names %s, the file to move, and keeps it', (plugin, there, missing) => {
        // Given - one program of the two
        const { home, run } = fixture(plugin, there);
        const target = join(home, there);
        writeFileSync(target, 'owner', { mode: 0o755 });

        // Then - the sentence names that file, never its folder, and nothing is fetched over it
        expect(run()).toStrictEqual({
            errors: `${plugin}: ${target} is there without ${basename(missing)}: move that file aside, then plan again\n`,
            exit: 1,
            output: '',
        });
        expect([readFileSync(target, 'utf8'), existsSync(join(home, 'calls'))]).toStrictEqual([
            'owner',
            false,
        ]);
    });

    test.each([
        ['rustup', '.cargo/bin/rustup', '.cargo/registry/cache/one'],
        ['rustup', '.cargo/bin/rustup', '.cargo/bin/ripgrep'],
        ['rustup', '.cargo/bin/rustup', '.rustup/toolchains/stable/bin/rustc'],
        ['rustup', '.cargo/bin/rustup', '.rustup/settings.toml'],
        [
            'hyperframes-chrome',
            '.cache/hyperframes/chrome/one',
            '.cache/hyperframes/chrome/chrome-headless-shell/left.zip',
        ],
    ])('%s installs beside what another program keeps, %s aside, at %s', (plugin, file, kept) => {
        // Given - the folders of the installer used by another program, with nothing at the paths it writes
        const { home, run } = fixture(plugin, file);
        const owned = join(home, kept);
        mkdirSync(dirname(owned), { recursive: true });
        writeFileSync(owned, 'owner');

        // Then - the publisher is asked and the owner's file stays
        expect(run().errors).not.toContain('plan again');
        expect([readFileSync(owned, 'utf8'), existsSync(join(home, 'calls'))]).toStrictEqual([
            'owner',
            true,
        ]);
    });

    test.each(['.cargo/bin/cargo', '.cargo/bin/rust-gdb', '.cargo/env', '.cargo/env.fish'])(
        'rustup names %s, which its publisher would replace, and leaves it',
        (kept) => {
            // Given - a program or a shell file of the owner at a path rustup writes
            const { home, run } = fixture('rustup', '.cargo/bin/rustup');
            const owned = join(home, kept);
            writeFileSync(owned, 'owner');

            // Then - the refusal names the path and what to do, and nothing is fetched
            expect(run()).toStrictEqual({
                errors: `rustup: its installer would replace ${owned}: move it aside, then plan again\n`,
                exit: 1,
                output: '',
            });
            expect([readFileSync(owned, 'utf8'), existsSync(join(home, 'calls'))]).toStrictEqual([
                'owner',
                false,
            ]);
        },
    );

    test('rustup names at once every file its publisher would replace', () => {
        // Given - an install cut among its proxies, and a shell file of the owner
        const { home, run } = fixture('rustup', '.cargo/bin/rustup');
        const files = ['bin/rustup', 'bin/rustc', 'bin/rust-gdb', 'env'].map((file) =>
            join(home, '.cargo', file),
        );
        for (const file of files) {
            writeFileSync(file, 'owner', { mode: 0o755 });
        }

        // Then - one refusal names them all, and once they are moved the publisher is asked
        expect(run()).toStrictEqual({
            errors: `rustup: its installer would replace ${files.join(', ')}: move them aside, then plan again\n`,
            exit: 1,
            output: '',
        });
        for (const file of files) {
            renameSync(file, `${file}.aside`);
        }
        run();
        expect(existsSync(join(home, 'calls'))).toBe(true);
    });

    test('ohmyzsh clones into an empty folder', () => {
        // Given - the folder made and left empty
        const { home, run } = fixture('ohmyzsh', '.oh-my-zsh/oh-my-zsh.sh');

        // Then - git is asked for the clone
        expect(run().exit).toBe(81);
        expect(existsSync(join(home, 'calls'))).toBe(true);
    });

    // invariant: a git that never ends holds no install for ever, and none of the person's configuration runs a program or
    // changes a file of the clone, but their proxy and certificates still reach it.
    test('ohmyzsh clones with limits and with the proxy alone of the git of the person', () => {
        // Given - a git with a proxy and an address of its own, whose clone notes what it is run with
        const { home, run } = fixture('ohmyzsh', '.oh-my-zsh/oh-my-zsh.sh');
        writeFileSync(
            join(home, '.gitconfig'),
            '[http]\n\tproxy = http://proxy.example:3128\n[url "ssh://git@github.com/"]\n\tinsteadOf = https://github.com/\n[core]\n\thooksPath = /hooks\n',
        );
        writeFileSync(
            join(home, 'bin/git'),
            `#!/bin/sh
case " $* " in
*" clone "*)
    echo "$*" > "$HOME/clone"
    echo "$https_proxy $GIT_TERMINAL_PROMPT" >> "$HOME/clone"
    /usr/bin/git -C / config --list >> "$HOME/clone"
    ;;
*) exec /usr/bin/git "$@" ;;
esac
`,
            { mode: 0o755 },
        );

        // When - it is installed
        const { exit } = run();

        // Then - the limits and the proxy are given, and no key of the person's is read
        expect(exit).toBe(0);
        expect(readFileSync(join(home, 'clone'), 'utf8')).toBe(
            `-c http.lowSpeedLimit=1000 -c http.lowSpeedTime=60 clone --depth 1 https://github.com/ohmyzsh/ohmyzsh.git ${home}/.oh-my-zsh\nhttp://proxy.example:3128 0\n`,
        );
    });

    test('ohmyzsh stops a clone that lasts, and says so', () => {
        // Given - a git that never ends, and a script whose limit is one second
        const { home, run } = fixture('ohmyzsh', '.oh-my-zsh/oh-my-zsh.sh', (body) =>
            body.replace('left=600', 'left=1'),
        );
        writeFileSync(
            join(home, 'bin/git'),
            '#!/bin/sh\ncase " $* " in *" clone "*) exec sleep 60 ;; esac\n',
            { mode: 0o755 },
        );

        // When - it is installed
        const { errors, exit } = run();

        // Then - it ends, and says that nothing was installed
        expect(exit).not.toBe(0);
        expect(errors).toBe(
            'ohmyzsh: its clone from github.com did not end well, or took more than 10 minutes. Nothing was installed. Plan again later\n',
        );
    });

    test('a refusal of an installer is read in the answer, and the next install succeeds once its cause is moved', async () => {
        // Given - a folder of the owner where Oh My Zsh goes, and a git that clones
        const { body, home, run, target } = fixture('ohmyzsh', '.oh-my-zsh/oh-my-zsh.sh');
        const context = background();
        const name = '@spwn/ohmyzsh';
        const dev = inWorld('linux');
        dev.scripts.set(body, run);
        writeFileSync(join(home, '.oh-my-zsh/mine'), 'owner');
        writeFileSync(
            join(home, 'bin/git'),
            '#!/bin/sh\ncase " $* " in *" clone "*) mkdir "$HOME/.oh-my-zsh" && echo cloned > "$HOME/.oh-my-zsh/oh-my-zsh.sh" ;; esac\n',
            { mode: 0o755 },
        );

        // When - it is installed, the folder is moved aside, and it is planned and installed again
        const refused = await dev.command(...installing(name));
        const begun = await recordOf(dev.shelf, context, name);
        renameSync(join(home, '.oh-my-zsh'), join(home, 'aside'));
        const plan = await planOf(dev, name);
        const installed = await dev.command(...installing(name));
        const next = await planOf(dev, name);
        const ended = await recordOf(dev.shelf, context, name);

        // Then - the first answer says what to do, and the last plan has nothing left
        expect([refused[0], begun?.begun]).toStrictEqual([1, true]);
        expect(refused[2]).toEndWith(
            `: exit 1: ohmyzsh: ${home}/.oh-my-zsh is there without oh-my-zsh.sh: move it aside, then plan again`,
        );
        expect([plan[0], installed[0], installed[2]]).toStrictEqual([0, 0, '']);
        expect(next[1]).toContain('"steps":[]');
        expect([
            readFileSync(target, 'utf8'),
            readFileSync(join(home, 'aside/mine'), 'utf8'),
            ended?.begun,
        ]).toStrictEqual(['cloned\n', 'owner', undefined]);
    });
});
