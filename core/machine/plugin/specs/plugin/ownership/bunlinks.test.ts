import {
    chmodSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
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
p=$3; case ${'$'}{p#@} in *@*) p=${'$'}{p%@*} ;; esac; n=${'$'}{p##*/}-run
case "$1" in
add) mkdir -p "$b" "$g/$p"; echo "$p" >"$g/$p/cli.js"; ln -sf "../install/global/node_modules/$p/cli.js" "$b/$n" ;;
remove) rm -rf "$b/$n" "$g/$p/cli.js" ;;
esac
`;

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
            return existsSync(join(folder, name)) ? 'their file' : 'nothing';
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

    test('the command of a package is linked, and a removal takes back that link alone', () => {
        // Given - two packages, one of a scope
        const { at, carry } = ground();
        const exits = ['tool', '@makers/other'].map((one) => carry(installs(one)));
        const linked = [at('tool-run'), at('other-run')];

        // When - one is removed
        const removed = carry(removes('tool'));

        // Then - both were linked, and the other still is
        expect([exits, linked]).toStrictEqual([
            [0, 0],
            ['~/.bun/bin/tool-run', '~/.bun/bin/other-run'],
        ]);
        expect([removed, at('tool-run'), at('other-run')]).toStrictEqual([
            0,
            'nothing',
            '~/.bun/bin/other-run',
        ]);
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
        expect([before.exit, exit, after.exit, at('tool-run')]).toStrictEqual([
            0,
            0,
            0,
            '~/.bun/bin/tool-run',
        ]);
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
        const removed = carry(removes('tool'));

        // Then - the name is not said taken, and the link, no longer Spwn's, is left
        expect([output, removed, at('tool-run')]).toStrictEqual(['', 0, its]);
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
