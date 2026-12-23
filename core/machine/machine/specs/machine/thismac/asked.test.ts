import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { inGuest, login } from '../../../composition.ts';

// value: a home of the proof's own, below this computer's folder of temporary files, by its real path.
function madeHome(): string {
    const made = mkdtempSync(join(tmpdir(), 'spwn-asked-'));
    return realpathSync(made);
}

// value: a command a person answers at their terminal, run through this computer's `/bin/sh` with the system's PATH.
function seated(home: string, command: readonly string[]): { exit: number; output: string } {
    const done = Bun.spawnSync([...inGuest(command, 'seated')], {
        env: { HOME: home, PATH: '/usr/sbin:/usr/bin:/sbin:/bin' },
        stderr: 'pipe',
        stdout: 'pipe',
    });
    return { exit: done.exitCode, output: done.stdout.toString() };
}

// value: a program of a home that says its folder and the PATH it was started with.
function holding(home: string, folder: string, name: string): void {
    mkdirSync(join(home, folder), { recursive: true });
    writeFileSync(join(home, folder, name), `#!/bin/sh\necho "${folder} $PATH"\n`);
    chmodSync(join(home, folder, name), 0o755);
}

// value: what a command typed by a person answers, once the shell of the login read the `~/.zshenv` of the home, as zsh
// does before any command, on top of the PATH a login starts from.
function typed(home: string, path: string, name: string, terminal: boolean): string {
    const reached = { address: '', config: '/state/ssh/config', machine: 'build' };
    const line = login(reached, [name], terminal).at(-1) ?? '';
    const words = ['/bin/sh', '-c', `. "$HOME/.zshenv"; ${line}`];
    const done = Bun.spawnSync(words, { env: { HOME: home, PATH: path }, stderr: 'pipe' });
    return done.stdout.toString().trim().replaceAll(home, '~');
}

describe('asked', () => {
    // invariant: the PATH the person's own login gives is kept, in the place a terminal of theirs has it: after the
    // folders of the home and Homebrew's, before the system's.
    test('a command only the ~/.zshenv of a person reaches runs, with and without a terminal, and what Spwn installs still comes first', () => {
        // Given - a home whose ~/.zshenv adds ~/.cargo/bin, which holds a program of its own, one named as a program of
        // Bun and one named as the system's `ls`
        const home = madeHome();
        writeFileSync(join(home, '.zshenv'), 'export PATH="$HOME/.cargo/bin:$PATH"\n');
        for (const name of ['mine', 'both', 'ls']) {
            holding(home, '.cargo/bin', name);
        }
        holding(home, '.bun/bin', 'both');
        holding(home, '.local/bin', 'tool');

        // When - each is run without a terminal, then with one, on the PATH of a Linux login
        const [plain, seen] = [false, true].map((terminal) =>
            ['mine', 'both', 'ls', 'tool'].map(
                (name) => typed(home, '/usr/local/bin:/usr/bin:/bin', name, terminal).split(' ')[0],
            ),
        );
        rmSync(home, { force: true, recursive: true });

        // Then - the person's are found, ahead of the system's, and those of Bun and mise are where they were
        expect(plain).toStrictEqual(['.cargo/bin', '.bun/bin', '.cargo/bin', '.local/bin']);
        expect(seen).toStrictEqual(plain);
    });

    test('the login of a Mac, which names no /usr/local/bin, has it before the folders of the system', () => {
        // Given - a home whose ~/.zshenv adds one folder
        const home = madeHome();
        writeFileSync(join(home, '.zshenv'), 'export PATH="$HOME/.cargo/bin:$PATH"\n');
        holding(home, '.cargo/bin', 'mine');

        // When - a program there is run on the PATH the sshd of a Mac gives
        const said = typed(home, '/usr/bin:/bin:/usr/sbin:/sbin', 'mine', false);
        rmSync(home, { force: true, recursive: true });

        // Then - the login's PATH is whole, Spwn's folders and /usr/local/bin before it and the system's after
        expect(said).toBe(
            '.cargo/bin ~/.local/bin:~/.bun/bin:/opt/homebrew/bin:/home/linuxbrew/.linuxbrew/bin:/usr/local/bin:~/.cargo/bin:/usr/bin:/bin:/usr/sbin:/sbin:/usr/local/bin:/usr/bin:/bin:/usr/local/sbin:/usr/sbin:/sbin:/snap/bin',
        );
    });

    // invariant: a command a person runs in a machine with no terminal finds what the machine's own shell and Spwn find,
    // and one that no folder holds is said, as any shell says it.
    test('a command run by ssh is found in the fixed folders, and an absent one is said', () => {
        // Given - a home whose ~/.local/bin holds a program, and a PATH of the system alone, as ssh gives a command
        const home = madeHome();
        mkdirSync(join(home, '.local', 'bin'), { recursive: true });
        writeFileSync(join(home, '.local', 'bin', 'own'), '#!/bin/sh\necho "own $1"\n');
        chmodSync(join(home, '.local', 'bin', 'own'), 0o755);
        const reached = { address: '', config: '/state/ssh/config', machine: 'build' };
        const typed = (...words: string[]) => {
            const line = login(reached, words).at(-1) ?? '';
            const env = { HOME: home, PATH: '/usr/bin:/bin' };
            const done = Bun.spawnSync(['/bin/sh', '-c', line], { env, stderr: 'pipe' });
            return [done.exitCode, done.stdout.toString(), done.stderr.toString()];
        };

        // When - it is run, then a name nothing has
        const said = [typed('own', 'a b'), typed('nothing-has-this-name')];
        rmSync(home, { force: true, recursive: true });

        // Then - it ran with its word, and the other is said
        expect(said).toStrictEqual([
            [0, 'own a b\n', ''],
            [127, '', 'nothing-has-this-name: command not found in this machine\n'],
        ]);
    });

    test('a program a person answers never ends 255, the exit ssh keeps for itself, and every other exit is its own', () => {
        // Given - a home of the proof's own
        const home = madeHome();
        try {
            // When - programs that end 0, 7 and 255, one interrupted, and an absent one are run as a person's
            const exits = [
                ['sh', '-c', 'exit 0'],
                ['sh', '-c', 'exit 7'],
                ['sh', '-c', 'exit 255'],
                ['sh', '-c', 'kill -INT $$'],
                ['ext-g1-nothing-has-this-name'],
            ].map((command) => seated(home, command).exit);
            const literal = seated(home, ['printf', '%s|', '$(id)', '*', "it's"]);

            // Then - 255 alone is changed, and no word is read by the shell
            expect([exits, literal.output]).toStrictEqual([[0, 7, 254, 130, 127], "$(id)|*|it's|"]);
        } finally {
            rmSync(home, { force: true, recursive: true });
        }
    });
});
