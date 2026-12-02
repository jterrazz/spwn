import { createMachine, defineSeed, macos, settled, ubuntu } from '@spwn/emulate';
import { packageData } from '@spwn/emulate/data';

import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import { createSystem } from '../../../composition.ts';
import { interrupted, noProgram, tooLoud } from '../../../contract/errors.ts';
import type { Command, Ran } from '../../../contract/local.ts';
import {
    code,
    context,
    installed,
    Places,
    realSystem,
    script,
    suite,
} from '../__setup__/installed.ts';
import type { Computer, Installs, Program } from '../__setup__/installed.ts';

// value: the systems the fake stands for, each an emulated kernel of its own.
const fakeSystems = ['linux', 'darwin'] as const;

const account = { gid: 20, name: 'neo', uid: 501 };
const owner = { gid: account.gid, uid: account.uid, umask: 0o022 };

type Laid =
    | { readonly file: string; readonly mode: number }
    | { readonly folder: Record<string, Laid> };

// value: the programs installed as a tree of folders, each program a script at mode 0755, by the folder and the name
// it is found at.
function treeOf(programs: Readonly<Record<string, Program>>): Record<string, Laid> {
    const tree: Record<string, { folder: Record<string, Laid> }> = {};
    for (const [at, program] of Object.entries(programs)) {
        const [folder = '', name = ''] = at.split('/');
        tree[folder] ??= { folder: {} };
        tree[folder].folder[name] = { file: script(program), mode: 0o755 };
    }
    return tree;
}

// value: a computer of the system named, emulated: one user's machine, the programs laid under `/fake` as the Go's
// fake held them, and the system brick's runner over a process of that user.
function fake(
    system: (typeof fakeSystems)[number],
    programs: Readonly<Record<string, Program>>,
): Computer {
    const home = system === 'darwin' ? '/Users/neo' : '/home/neo';
    const seed = defineSeed({
        slices: {
            accounts: {
                home,
                uid: account.uid,
                users: [{ home, name: account.name, shell: '/bin/sh', uid: account.uid }],
            },
        },
    });
    const machine = createMachine(system === 'darwin' ? macos : ubuntu, {
        data: packageData(),
        seeds: [seed],
    });
    machine.lay('/fake', treeOf(programs), owner);
    return { place: '/fake', runner: createSystem(machine.process(owner)).programs };
}

const places = new Places();

afterEach(() => {
    places.end();
});

afterEach(settled);

// invariant: every runner that stands for a computer passes this one suite, under the title it is held to: the door
// over the real kernel, and the fake over the emulated kernel of each system, as the Go's `contracttest.Runner` holds
// both, so the fake may stand for the computer in every proof.
const computers: readonly (readonly [string, Installs])[] = [
    [
        'testTheDoorRunsAProgramAsTheContractSays',
        (programs) => ({ place: installed(places, programs), runner: realSystem().programs }),
    ],
    ...fakeSystems.map(
        (system) =>
            [
                `testTheFakeRunsAsTheComputerDoes: ${system}`,
                (programs) => fake(system, programs),
            ] as const satisfies readonly [string, Installs],
    ),
];

// value: a command run on the path of the suite's two folders, added to the environment it is given.
async function run(installs: Installs, command: Command): Promise<Ran> {
    const { place, runner } = installs(suite);
    return await runner.run(context, {
        ...command,
        env: [...(command.env ?? []), `PATH=${place}/first:${place}/second`],
    });
}

describe('runner', () => {
    test.each(computers)(
        '%s: a program that ran and failed is an answer, with its exit status and both its streams',
        async (_title, installs) => {
            // Given - a program that says a line on each stream and exits 3
            // When - it is run
            const ran = await run(installs, { program: 'fails' });

            // Then - its answer is both its streams and its status
            expect(ran).toStrictEqual({ errors: 'no\n', exit: 3, output: 'up\n' });
        },
    );

    test.each(computers)(
        '%s: a bare name is found on the path the command is given, in its order',
        async (_title, installs) => {
            // Given - one name in two folders of the path
            // When - the bare name is run
            const ran = await run(installs, { program: 'greets' });

            // Then - the first folder's program ran
            expect(ran.output).toBe('hello\n');
        },
    );

    test.each(computers)(
        '%s: a program is found by its absolute path whatever the path says',
        async (_title, installs) => {
            // Given - a program of the second folder, and a path that leads nowhere
            const { place, runner } = installs(suite);

            // When - it is run by its absolute path
            const ran = await runner.run(context, {
                env: ['PATH=/nowhere'],
                program: `${place}/second/greets`,
            });

            // Then - that program ran
            expect(ran.output).toBe('the second\n');
        },
    );

    test.each(computers)(
        '%s: a program on no path it is given is not run',
        async (_title, installs) => {
            // Given - the suite's programs, and commands whose path does not reach them
            const { runner } = installs(suite);
            const commands: readonly Command[] = [
                { program: 'greets' },
                { env: ['PATH=first'], program: 'greets' },
                { env: ['PATH=/'], program: 'first/greets' },
                { env: ['PATH=/nowhere'], program: 'missing' },
            ];

            // When - each is run
            const codes = await Promise.all(
                commands.map(
                    async (command) => await code(async () => await runner.run(context, command)),
                ),
            );

            // Then - none is a program
            expect(codes).toStrictEqual(commands.map(() => noProgram.code));
        },
    );

    test.each(computers)('%s: a child is given its environment alone', async (_title, installs) => {
        // Given - a variable the engine has, and one the command is given
        // When - a program says each
        const home = await run(installs, { program: 'echoes' });
        const given = await run(installs, { env: ['GIVEN=it'], program: 'given' });

        // Then - the engine's is unset in the child, the given one is there
        expect([home.output, given.output]).toStrictEqual(['unset', 'it']);
    });

    test.each(computers)(
        '%s: a program reads its input alone, and nothing when it is given none',
        async (_title, installs) => {
            // Given - a value told as a secret
            const told = hold('told', new TextEncoder().encode('a value told'));

            // When - a program reads its input, with the value and with none
            const read = await run(installs, { input: told, program: 'reads' });
            const none = await run(installs, { program: 'reads' });

            // Then - it read the value, then nothing
            expect([read.output, none.output]).toStrictEqual(['a value told', '']);
        },
    );

    test.each(computers)(
        '%s: a program that says more than its bound is ended, and says why in its code',
        async (_title, installs) => {
            // Given - a program that floods, and one that says 64 bytes
            // When - each is run under a bound
            const floods = await code(
                async () => await run(installs, { most: 4096, program: 'floods' }),
            );
            const over = await code(
                async () => await run(installs, { most: 63, program: 'talks' }),
            );
            const at = await run(installs, { most: 64, program: 'talks' });

            // Then - past its bound it is too loud, at its bound it is whole
            expect([floods, over, at.output.length]).toStrictEqual([
                tooLoud.code,
                tooLoud.code,
                64,
            ]);
        },
    );

    test.each(computers)(
        '%s: a program a Ctrl-C ended is an interruption, before any context is cancelled',
        async (_title, installs) => {
            // Given - a program that sends itself SIGINT
            // When - it is run
            const told = await code(async () => await run(installs, { program: 'interrupted' }));

            // Then - it was interrupted
            expect(told).toBe(interrupted.code);
        },
    );

    test.each(computers)(
        '%s: a command whose context is already done is an interruption',
        async (_title, installs) => {
            // Given - a context cancelled, and a program on the path
            const { place, runner } = installs(suite);
            const [done, cancel] = withCancel(background());
            cancel();

            // When - the program is run in it
            const told = await code(
                async () =>
                    await runner.run(done, {
                        env: [`PATH=${place}/first`],
                        program: 'greets',
                    }),
            );

            // Then - it is an interruption
            expect(told).toBe(interrupted.code);
        },
    );
});
