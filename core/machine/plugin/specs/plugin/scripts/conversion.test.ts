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
import { dirname, join } from 'node:path';

import { convert, folder } from '../__setup__/store.ts';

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

function fixture(plugin: string, file: string) {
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
    const body = readFileSync(join(folder, plugin, 'scripts/install.sh'), 'utf8');
    const run = () => {
        const result = Bun.spawnSync(
            plugin === 'rustup' ? ['/bin/bash', '--posix', '-c', body] : ['/bin/sh', '-c', body],
            {
                cwd: home,
                env: { HOME: home, PATH: `${bin}:/usr/bin:/bin`, TMPDIR: home },
            },
        );
        return { exit: result.exitCode, output: result.stderr.toString() };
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

    test.each(targets.filter(([plugin]) => plugin !== 'git'))(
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
            expect(run()).toStrictEqual({ exit: 0, output: '' });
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

    test('uv refuses half an installation and keeps it', () => {
        // Given - uv without uvx
        const { home, run, target } = fixture('uv', '.local/bin/uv');
        writeFileSync(target, 'owner', { mode: 0o755 });

        // Then - nothing is fetched over the owner's program
        expect(run().exit).toBe(1);
        expect([readFileSync(target, 'utf8'), existsSync(join(home, 'calls'))]).toStrictEqual([
            'owner',
            false,
        ]);
    });
});
