import { chmodSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { noGit } from '../../../../../engine/system/contract/chosen.ts';
import { atHome } from '../../../internal/domain/setting.ts';

// value: the words of a step run as a machine runs a setting's step, through this computer's own `/bin/sh` started in
// `/`, with the HOME given or none: its exit and what it printed.
function ranAtHome(
    home: string | undefined,
    words: readonly string[],
): { exit: number; output: string } {
    const done = Bun.spawnSync([...atHome(words)], {
        cwd: '/',
        env: { PATH: '/usr/bin:/bin', ...(home === undefined ? {} : { HOME: home }) },
        stderr: 'pipe',
        stdout: 'pipe',
    });
    return { exit: done.exitCode ?? -1, output: done.stdout.toString() };
}

// value: a git step run on a Mac without the developer tools, whose system and tools are stand-ins and whose Homebrew
// keeps its Git, or none, in the home.
function ranGit(home: string): { errors: string; exit: number; output: string } {
    const [shell = '', flag = '', script = '', ...rest] = atHome(['git', 'config', "it's"]);
    const lines = script
        .replace('/opt/homebrew/bin/git', join(home, 'brewed'))
        .replace('/usr/local/bin/git', join(home, 'none'));
    const done = Bun.spawnSync([shell, flag, lines, ...rest], {
        cwd: '/',
        env: { HOME: home, PATH: `${home}:/usr/bin:/bin` },
        stderr: 'pipe',
        stdout: 'pipe',
    });
    return {
        errors: done.stderr.toString(),
        exit: done.exitCode ?? -1,
        output: done.stdout.toString(),
    };
}

function program(path: string, body: string): void {
    writeFileSync(path, `#!/bin/sh\n${body}\n`);
    chmodSync(path, 0o755);
}

describe('home', () => {
    test("a step that runs git on a Mac takes Homebrew's when its own is Apple's stand-in, and with neither ends in a sentence", () => {
        // Given - a Mac without the developer tools
        const made = mkdtempSync(join(tmpdir(), 'setting-git-'));
        const home = realpathSync(made);
        try {
            program(join(home, 'uname'), 'echo Darwin');
            program(join(home, 'xcode-select'), 'exit 2');

            // When - a step runs git without Homebrew's, then with it
            const none = ranGit(home);
            program(join(home, 'brewed'), `printf '%s|' "$PWD" "$@"`);
            const brewed = ranGit(home);

            // Then - nothing ran and it is said, then Homebrew's ran from the home with every word as given
            expect([none, brewed]).toStrictEqual([
                { errors: `${noGit}\n`, exit: 1, output: '' },
                { errors: '', exit: 0, output: `${home}|config|it's|` },
            ]);
        } finally {
            rmSync(home, { force: true, recursive: true });
        }
    });

    test("a setting's step runs in a real /bin/sh from the user's home wherever it starts, its words read by no shell, and ends 70 with nothing run when HOME is none, no folder or absent", () => {
        // Given - a home of the proof's own, a file where a home would be, and a path to nothing
        const made = mkdtempSync(join(tmpdir(), 'guest-bin-home-'));
        const home = realpathSync(made);
        try {
            const file = join(home, 'file');
            writeFileSync(file, '');

            // When - a step that says where it runs and words a shell would read are run from `/`, then with no home
            const at = ranAtHome(home, ['pwd']);
            const literal = ranAtHome(home, ['printf', '%s|', '$(id)', '*', "it's"]);
            const own = ranAtHome(home, ['/bin/sh', '-c', 'exit 3']);
            const homeless = [undefined, '', file, join(home, 'none')].map((one) =>
                ranAtHome(one, ['printf', 'ran']),
            );

            // Then - the home, every word as given, the step's own exit, and 70 with nothing run for each homeless one
            expect([at, literal, own, homeless]).toStrictEqual([
                { exit: 0, output: `${home}\n` },
                { exit: 0, output: "$(id)|*|it's|" },
                { exit: 3, output: '' },
                [1, 2, 3, 4].map(() => ({ exit: 70, output: '' })),
            ]);
        } finally {
            rmSync(home, { force: true, recursive: true });
        }
    });
});
