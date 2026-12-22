import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { interrupted, noProgram } from '../../../../../engine/system/contract/errors.ts';
import type { Command } from '../../../../../engine/system/contract/local.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { FailureError } from '../../../../../kernel/failure/failure.ts';
import { askedInGuest, foldersOf, inGuest, login, ownersFolders, thisMacBeside } from '../../../composition.ts';

// value: the folders a guest's programs are found in: the user's own and Bun's first, the package managers, the system.
const guestFolders =
    '$HOME/.local/bin:$HOME/.bun/bin:/opt/homebrew/bin:/home/linuxbrew/.linuxbrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/local/sbin:/usr/sbin:/sbin:/snap/bin';

// value: the words a guest's shell is handed before the command, as a reader checks them by eye.
const guestShell = `PATH="${guestFolders}"; export PATH; command -v "$0" >/dev/null 2>&1 || exit 127; exec "$0" "$@"`;

// value: a home of the proof's own, below this computer's folder of temporary files, by its real path.
function madeHome(): string {
    const made = mkdtempSync(join(tmpdir(), 'ext-g1-guest-'));
    return realpathSync(made);
}

// value: a command run as a guest's agent runs it: through this computer's `/bin/sh`, with the agent's PATH, which holds
// none of the user's folders, and a home of the proof's own.
function asTheAgent(
    home: string,
    command: readonly string[],
    seated = false,
): { exit: number; output: string } {
    const done = Bun.spawnSync([...(seated ? askedInGuest(command, true) : inGuest(command))], {
        env: { HOME: home, PATH: '/usr/sbin:/usr/bin:/sbin:/bin' },
        stderr: 'pipe',
        stdout: 'pipe',
    });
    return { exit: done.exitCode, output: done.stdout.toString() };
}

// value: a fleet that knows `dev` alone and writes down what it was asked, and a door that writes down every command
// it runs and answers each with its words.
function laid(mac: boolean | undefined): {
    readonly asked: string[];
    readonly reached: ReturnType<typeof thisMacBeside>;
    readonly ran: Command[];
} {
    const asked: string[] = [];
    const ran: Command[] = [];
    const reached = thisMacBeside(
        {
            home: { path: '/Users/admin' },
            ...(mac === undefined ? {} : { mac }),
            system: {
                programs: {
                    run: async (_context, command) => {
                        ran.push(command);
                        return await Promise.resolve({
                            errors: '',
                            exit: 0,
                            output: [command.program, ...(command.args ?? [])].join(' '),
                        });
                    },
                },
            },
        },
        {
            find: async (_context, name) => {
                asked.push(`find ${name}`);
                if (name !== 'dev') {
                    throw new Error(`no machine ${name}`);
                }
                return await Promise.resolve(name);
            },
            run: async (_context, name, command) => {
                asked.push(`run ${name} ${command.join(' ')}`);
                return await Promise.resolve({ exit: 0, output: 'from the fleet' });
            },
        },
    );
    return { asked, ran, reached };
}

// value: the PATH This Mac's commands are handed in the proofs' home: the home's two folders, then the owner's fixed ones.
const handedPath = `PATH=/Users/admin/.local/bin:/Users/admin/.bun/bin:${ownersFolders}`;

// value: This Mac of a home of the proof's own, whose door runs each command for real with the environment it is
// handed and nothing else, its program found by this computer's shell on the PATH handed, or ended 127.
function realMac(home: string): ReturnType<typeof thisMacBeside> {
    return thisMacBeside(
        {
            home: { path: home },
            mac: true,
            system: {
                programs: {
                    run: async (_context, command) => {
                        const done = Bun.spawnSync(
                            [
                                '/bin/sh',
                                '-c',
                                'command -v "$0" >/dev/null 2>&1 || exit 127; exec "$0" "$@"',
                                command.program,
                                ...(command.args ?? []),
                            ],
                            {
                                env: Object.fromEntries(
                                    (command.env ?? []).map((line) => {
                                        const at = line.indexOf('=');
                                        return [line.slice(0, at), line.slice(at + 1)];
                                    }),
                                ),
                                stderr: 'pipe',
                                stdout: 'pipe',
                            },
                        );
                        return await Promise.resolve({
                            errors: '',
                            exit: done.exitCode,
                            output: done.stdout.toString(),
                        });
                    },
                },
            },
        },
        {
            find: async (_context, name) => await Promise.resolve(name),
            run: async () => await Promise.resolve({ exit: 0, output: '' }),
        },
    );
}

// value: what a promise ended with: `found` when it kept its word, else the code or the message it was refused with.
async function ended(asked: Promise<unknown>): Promise<string> {
    try {
        await asked;
        return 'found';
    } catch (error) {
        if (error instanceof FailureError) {
            return error.mode.code;
        }
        return error instanceof Error ? error.message : String(error);
    }
}

describe('this Mac', () => {
    test('on a Mac, This Mac is found whatever the fleet holds, and a command on it is its program and its words run through the door, with the two folders of the home the official scripts install into, then the fixed folders of its owner, his package managers first, as its PATH and the home as its HOME, never ssh nor a shell', async () => {
        // Given - a Mac beside a fleet that knows dev alone
        const on = laid(true);

        // When - This Mac is found and asked one read, then dev and ghost are found and dev asked one read
        const { find: located } = on.reached;
        const found = await ended(located(background(), thisMac));
        const read = await on.reached.run(background(), thisMac, ['df', '-Pk', '/']);
        const others = [
            await ended(located(background(), 'dev')),
            await ended(located(background(), 'ghost')),
        ];
        const there = await on.reached.run(background(), 'dev', ['uname', '-s']);

        // Then - This Mac reached through the door alone, by argv; every other name the fleet's
        expect([found, read, on.ran, others, there, on.asked]).toStrictEqual([
            'found',
            { exit: 0, output: 'df -Pk /' },
            [
                {
                    args: ['-Pk', '/'],
                    env: [handedPath, 'HOME=/Users/admin'],
                    program: 'df',
                },
            ],
            ['found', 'no machine ghost'],
            { exit: 0, output: 'from the fleet' },
            ['find dev', 'find ghost', `run dev /bin/sh -c ${guestShell} uname -s`],
        ]);
        expect(ownersFolders).toBe(
            '/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin',
        );
    });

    test("a program an official script just installed in the home's .local/bin or .bun/bin is on This Mac for the next command, before any of the fixed folders", async () => {
        // Given - a home where mise's script put mise in .local/bin and Bun's put bun in .bun/bin, and nothing else is
        const home = madeHome();
        for (const [folder, name] of [
            ['.local/bin', 'mise'],
            ['.bun/bin', 'bun'],
        ] as const) {
            mkdirSync(join(home, folder), { recursive: true });
            writeFileSync(join(home, folder, name), `#!/bin/sh\necho "${name} of the home"\n`);
            chmodSync(join(home, folder, name), 0o755);
        }
        const mac = realMac(home);

        // When - This Mac is asked each, then a program no folder holds
        const ran = [
            await mac.run(background(), thisMac, ['mise', '--version']),
            await mac.run(background(), thisMac, ['bun', '--version']),
            await mac.run(background(), thisMac, ['spwn-no-such-program']),
        ];
        rmSync(home, { force: true, recursive: true });

        // Then - each is found in the home and ran; the absent one ends 127
        expect(ran).toStrictEqual([
            { exit: 0, output: 'mise of the home\n' },
            { exit: 0, output: 'bun of the home\n' },
            { exit: 127, output: '' },
        ]);
    });

    test('the folders of This Mac are the two of the home, then the fixed ones; a home that is no absolute path, or that holds the colon a PATH is cut at, adds none', () => {
        // Given - homes as a composition root may hand them

        // Then - the two folders first, a trailing slash dropped; no folder for a home that cannot name one
        expect(
            ['/Users/admin', '/Users/admin/', '', 'Users/admin', '/Users/a:b'].map((home) =>
                foldersOf(home),
            ),
        ).toStrictEqual([
            `/Users/admin/.local/bin:/Users/admin/.bun/bin:${ownersFolders}`,
            `/Users/admin/.local/bin:/Users/admin/.bun/bin:${ownersFolders}`,
            ownersFolders,
            ownersFolders,
            ownersFolders,
        ]);
    });

    test("the owner's npm on This Mac runs with its update notifier off, and no other program is handed it", async () => {
        // Given - a Mac beside a fleet
        const on = laid(true);

        // When - npm and gh are asked who is signed in on This Mac
        await on.reached.run(background(), thisMac, ['npm', 'whoami']);
        await on.reached.run(background(), thisMac, ['gh', 'api', 'user']);

        // Then - npm alone is handed NPM_CONFIG_UPDATE_NOTIFIER=false beside the fixed PATH and the HOME
        expect(on.ran.map((command) => command.env)).toStrictEqual([
            [handedPath, 'HOME=/Users/admin', 'NPM_CONFIG_UPDATE_NOTIFIER=false'],
            [handedPath, 'HOME=/Users/admin'],
        ]);
    });

    test('a command of no words on This Mac is refused before anything runs, as machine.bad-command', async () => {
        // Given - a Mac beside a fleet
        const on = laid(true);

        // When - This Mac is asked to run nothing, then a command whose program is empty
        const none = await ended(on.reached.run(background(), thisMac, []));
        const empty = await ended(on.reached.run(background(), thisMac, ['', 'x']));

        // Then - both refused, nothing run, the fleet never asked
        expect([none, empty, on.ran, on.asked]).toStrictEqual([
            'machine.bad-command',
            'machine.bad-command',
            [],
            [],
        ]);
    });

    test("a command of no words on a guest is refused before anything runs, as machine.bad-command, and never starts the guest's bare shell", async () => {
        // Given - a Mac beside a fleet that knows dev
        const on = laid(true);

        // When - dev is asked to run nothing, then a command whose program is empty
        const none = await ended(on.reached.run(background(), 'dev', []));
        const empty = await ended(on.reached.run(background(), 'dev', ['', 'x']));

        // Then - both refused, the fleet never asked
        expect([none, empty, on.asked]).toStrictEqual([
            'machine.bad-command',
            'machine.bad-command',
            [],
        ]);
    });

    test('a program the fixed folders do not hold ends 127 with nothing said, as a shell says it on a machine; any other refusal of the door is carried as it is', async () => {
        // Given - a Mac whose door finds no gh, and refuses a run of df as interrupted
        const kept = laid(true).reached;
        const refusing = thisMacBeside(
            {
                home: { path: '/Users/admin' },
                mac: true,
                system: {
                    programs: {
                        run: async (_context, command) => {
                            await Promise.resolve();
                            throw command.program === 'gh'
                                ? noProgram.of('gh')
                                : interrupted.of(command.program);
                        },
                    },
                },
            },
            { find: kept.find, run: kept.run },
        );

        // When - This Mac is asked a read of gh, then of df
        const absent = await refusing.run(background(), thisMac, ['gh', 'api', 'user']);
        const refused = await ended(refusing.run(background(), thisMac, ['df', '-Pk', '/']));

        // Then - gh ends 127, df's refusal is the door's
        expect([absent, refused]).toStrictEqual([{ exit: 127, output: '' }, interrupted.code]);
    });

    test("a command on a guest is handed whole, as the words of the guest's own /bin/sh, after the words that set the guest's fixed folders", () => {
        // Given - a command whose words a shell would read
        const command = ['printf', '%s|', '$(id)', '*', "it's"];

        // When - it is made a command of a guest
        const made = inGuest(command);

        // Then - the shell's words first, the fixed folders among them, the command's after them, untouched
        expect(made).toStrictEqual(['/bin/sh', '-c', guestShell, ...command]);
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
        const ended = [typed('own', 'a b'), typed('nothing-has-this-name')];
        rmSync(home, { force: true, recursive: true });

        // Then - it ran with its word, and the other is said
        expect(ended).toStrictEqual([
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
            ].map((command) => asTheAgent(home, command, true).exit);
            const literal = asTheAgent(home, ['printf', '%s|', '$(id)', '*', "it's"], true);

            // Then - 255 alone is changed, and no word is read by the shell
            expect([exits, literal.output]).toStrictEqual([[0, 7, 254, 130, 127], "$(id)|*|it's|"]);
        } finally {
            rmSync(home, { force: true, recursive: true });
        }
    });

    test("a guest's shell finds a program of the user's own folders the agent's PATH lacks, ends an absent one 127 with nothing said, keeps every exit, and reads no word of the command", () => {
        // Given - a home whose ~/.local/bin holds a gh of the proof's own
        const home = madeHome();
        try {
            mkdirSync(join(home, '.local', 'bin'), { recursive: true });
            writeFileSync(join(home, '.local', 'bin', 'gh'), '#!/bin/sh\necho "own gh $1"\n');
            chmodSync(join(home, '.local', 'bin', 'gh'), 0o755);

            // When - gh, an absent program, a program that ends 125, and words a shell would read are run
            const found = asTheAgent(home, ['gh', 'api']);
            const absent = asTheAgent(home, ['ext-g1-nothing-has-this-name', 'x']);
            const kept = asTheAgent(home, ['sh', '-c', 'exit 125']);
            const literal = asTheAgent(home, ['printf', '%s|', '$(id)', '*', "it's"]);

            // Then - the user's gh, 127 and silence, 125 as the program said, every word as it was given
            expect([found, absent, kept, literal]).toStrictEqual([
                { exit: 0, output: 'own gh api\n' },
                { exit: 127, output: '' },
                { exit: 125, output: '' },
                { exit: 0, output: "$(id)|*|it's|" },
            ]);
        } finally {
            rmSync(home, { force: true, recursive: true });
        }
    });

    test.each([
        ['a computer that is no Mac', false],
        ['grounds that say nothing of a Mac', undefined],
    ])(
        'on %s, This Mac is the fleet’s to find, as any name, and nothing runs through the door',
        async (_case, mac) => {
            // Given - no Mac beside a fleet that knows dev alone
            const on = laid(mac);

            // When - This Mac is found
            const { find: located } = on.reached;
            const found = await ended(located(background(), thisMac));

            // Then - the fleet answered it, the door never ran
            expect([found, on.asked, on.ran]).toStrictEqual([
                `no machine ${thisMac}`,
                [`find ${thisMac}`],
                [],
            ]);
        },
    );
});
