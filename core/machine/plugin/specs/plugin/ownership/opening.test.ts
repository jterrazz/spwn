import {
    chmodSync,
    existsSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { opening } from '../../../internal/application/terminal.ts';

const homes: string[] = [];

// value: a shell that first does what a person's own zsh file does, then the words Spwn hands it, run as Spwn opens it
// with one second to answer.
function opened(file: string) {
    const made = mkdtempSync(join(tmpdir(), 'spwn-opening-'));
    const home = realpathSync(made);
    homes.push(home);
    const shell = join(home, 'zsh');
    writeFileSync(shell, `#!/bin/sh\n${file}\neval "$2"\n`);
    chmodSync(shell, 0o755);
    const done = Bun.spawnSync(['/bin/sh', '-c', `u=person; s="${shell}"; ${opening(1)}`], {
        env: { HOME: home, PATH: '/usr/bin:/bin' },
        timeout: 20_000,
    });
    const pid = existsSync(join(home, 'pid')) ? readFileSync(join(home, 'pid'), 'utf8').trim() : '';
    return { exit: done.exitCode, output: done.stdout.toString(), pid: Number(pid) };
}

// value: whether a program still runs two seconds after it was ended, the time a system may take to clear it.
function runs(pid: number): boolean {
    for (let tries = 0; tries < 40; tries += 1) {
        try {
            process.kill(pid, 0);
        } catch {
            return false;
        }
        Bun.sleepSync(50);
    }
    return true;
}

const both = '\n%% not looked in .local/bin\n\n%% not looked in .bun/bin\n';

describe('opening', () => {
    afterEach(() => {
        for (const home of homes.splice(0)) {
            rmSync(home, { force: true, recursive: true });
        }
    });

    test('each folder the files of the shell do not add is named, whatever the files print', () => {
        // Given - files that say something and add neither folder, one, or both
        const files = [
            'echo welcome',
            'PATH="$HOME/.local/bin:$PATH"',
            'PATH="$HOME/.bun/bin/:$HOME/.local/bin:$PATH"',
        ];

        // When - the shell is opened with each
        const said = files.map((file) => opened(file).output);

        // Then - what is missing is named, and nothing once both are there
        expect(said).toStrictEqual([`welcome\n${both}`, '\n%% not looked in .bun/bin\n', '']);
    });

    // invariant: a question of the person's own file never waits for an answer: there is no input and no terminal.
    test('a file that asks something reads nothing, from its input or from a terminal', () => {
        // Given - a file that asks on both
        const file = String.raw`read a || echo "no input"; (: </dev/tty) 2>/dev/null || echo "no terminal"`;

        // When - the shell is opened
        const { exit, output } = opened(file);

        // Then - neither is there, and the shell went on to answer
        expect([exit, output]).toStrictEqual([0, `no input\nno terminal\n${both}`]);
    });

    test('a shell that never ends is stopped at the limit with the program it started', () => {
        // Given - a file that starts a program, then waits for it for ever
        const file = 'sleep 300 & echo $! >"$HOME/pid"; wait';

        // When - the shell is opened
        const { exit, output, pid } = opened(file);

        // Then - it answered nothing, and neither is left
        expect([exit, output, pid > 1, runs(pid)]).toStrictEqual([1, '', true, false]);
    });

    test('a program left behind by a shell that answered is ended too', () => {
        // Given - a file that starts a program and goes on
        const file = 'sleep 300 & echo $! >"$HOME/pid"';

        // When - the shell is opened
        const { exit, output, pid } = opened(file);

        // Then - the answer is whole, and the program is gone
        expect([exit, output, pid > 1, runs(pid)]).toStrictEqual([0, both, true, false]);
    });
});
