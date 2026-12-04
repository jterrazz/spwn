import { interrupted, noProgram } from '../../../../../engine/system/contract/errors.ts';
import type { Command } from '../../../../../engine/system/contract/local.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { FailureError } from '../../../../../kernel/failure/failure.ts';
import { ownersFolders, thisMacBeside } from '../../../composition.ts';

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
                await Promise.resolve();
            },
            run: async (_context, name, command) => {
                asked.push(`run ${name} ${command.join(' ')}`);
                return await Promise.resolve({ exit: 0, output: 'from the fleet' });
            },
        },
    );
    return { asked, ran, reached };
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
    test('on a Mac, This Mac is found whatever the fleet holds, and a command on it is its program and its words run through the door, with the fixed folders of its owner, his package managers first, as its PATH and the home as its HOME, never ssh nor a shell', async () => {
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
                    env: [`PATH=${ownersFolders}`, 'HOME=/Users/admin'],
                    program: 'df',
                },
            ],
            ['found', 'no machine ghost'],
            { exit: 0, output: 'from the fleet' },
            ['find dev', 'find ghost', 'run dev uname -s'],
        ]);
        expect(ownersFolders).toBe(
            '/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin',
        );
    });

    test("the owner's npm on This Mac runs with its update notifier off, and no other program is handed it", async () => {
        // Given - a Mac beside a fleet
        const on = laid(true);

        // When - npm and gh are asked who is signed in on This Mac
        await on.reached.run(background(), thisMac, ['npm', 'whoami']);
        await on.reached.run(background(), thisMac, ['gh', 'api', 'user']);

        // Then - npm alone is handed NPM_CONFIG_UPDATE_NOTIFIER=false beside the fixed PATH and the HOME
        expect(on.ran.map((command) => command.env)).toStrictEqual([
            [`PATH=${ownersFolders}`, 'HOME=/Users/admin', 'NPM_CONFIG_UPDATE_NOTIFIER=false'],
            [`PATH=${ownersFolders}`, 'HOME=/Users/admin'],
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
