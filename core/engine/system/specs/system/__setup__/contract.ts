import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import { interrupted, noProgram, tooLoud } from '../../../contract/errors.ts';
import type { Command, Ran, Runner } from '../../../contract/local.ts';
import { code, context, suite } from './installed.ts';
import type { Program } from './installed.ts';

// value: a computer a runner stands for, given the suite's programs: the runner, and the folder from the root the
// programs were installed under, each at its folder and name below it.
export interface Computer {
    readonly place: string;
    readonly runner: Runner;
}

export type Installs = (installed: Readonly<Record<string, Program>>) => Computer;

type Run = (command: Command) => Promise<Ran>;

// value: a command run on the path of the suite's two folders, added to the environment it is given.
function runOf(installs: Installs): Run {
    return async (command) => {
        const { place, runner } = installs(suite);
        return await runner.run(context, {
            ...command,
            env: [...(command.env ?? []), `PATH=${place}/first:${place}/second`],
        });
    };
}

// invariant: every runner that stands for a computer passes this one suite, under the title it is held to: the door
// over the real kernel, and the fake over the emulated one, so the fake may stand for the computer in every proof.
export function runnerContract(title: string, installs: Installs): void {
    const run = runOf(installs);
    found(title, installs, run);
    given(title, run);
    ended(title, installs, run);
}

function found(title: string, installs: Installs, run: Run): void {
    test(`${title}: a program that ran and failed is an answer, with its exit status and both its streams`, async () => {
        // Given - a program that says a line on each stream and exits 3
        // When - it is run
        const ran = await run({ program: 'fails' });

        // Then - its answer is both its streams and its status
        expect(ran).toStrictEqual({ errors: 'no\n', exit: 3, output: 'up\n' });
    });

    test(`${title}: a bare name is found on the path the command is given, in its order`, async () => {
        // Given - one name in two folders of the path
        // When - the bare name is run
        const ran = await run({ program: 'greets' });

        // Then - the first folder's program ran
        expect(ran.output).toBe('hello\n');
    });

    test(`${title}: a program is found by its absolute path whatever the path says`, async () => {
        // Given - a program of the second folder, and a path that leads nowhere
        const { place, runner } = installs(suite);

        // When - it is run by its absolute path
        const ran = await runner.run(context, {
            env: ['PATH=/nowhere'],
            program: `${place}/second/greets`,
        });

        // Then - that program ran
        expect(ran.output).toBe('the second\n');
    });

    test(`${title}: a program on no path it is given is not run`, async () => {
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
    });
}

function given(title: string, run: Run): void {
    test(`${title}: a child is given its environment alone`, async () => {
        // Given - a variable the engine has, and one the command is given
        // When - a program says each
        const home = await run({ program: 'echoes' });
        const given = await run({ env: ['GIVEN=it'], program: 'given' });

        // Then - the engine's is unset in the child, the given one is there
        expect([home.output, given.output]).toStrictEqual(['unset', 'it']);
    });

    test(`${title}: a program reads its input alone, and nothing when it is given none`, async () => {
        // Given - a value told as a secret
        const told = hold('told', new TextEncoder().encode('a value told'));

        // When - a program reads its input, with the value and with none
        const read = await run({ input: told, program: 'reads' });
        const none = await run({ program: 'reads' });

        // Then - it read the value, then nothing
        expect([read.output, none.output]).toStrictEqual(['a value told', '']);
    });
}

function ended(title: string, installs: Installs, run: Run): void {
    test(`${title}: a program that says more than its bound is ended, and says why in its code`, async () => {
        // Given - a program that floods, and one that says 64 bytes
        // When - each is run under a bound
        const floods = await code(async () => await run({ most: 4096, program: 'floods' }));
        const over = await code(async () => await run({ most: 63, program: 'talks' }));
        const at = await run({ most: 64, program: 'talks' });

        // Then - past its bound it is too loud, at its bound it is whole
        expect([floods, over, at.output.length]).toStrictEqual([tooLoud.code, tooLoud.code, 64]);
    });

    test(`${title}: a program a Ctrl-C ended is an interruption, before any context is cancelled`, async () => {
        // Given - a program that sends itself SIGINT
        // When - it is run
        const told = await code(async () => await run({ program: 'interrupted' }));

        // Then - it was interrupted
        expect(told).toBe(interrupted.code);
    });

    test(`${title}: a command whose context is already done is an interruption`, async () => {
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
    });
}
