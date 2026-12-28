import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import { code, context } from '../../../__tests__/environment/installed.ts';
import { computers, onTheRealKernel, suiteRun } from '../../../__tests__/environment/system.ts';
import { interrupted, noProgram, tooLoud } from '../../../contract/errors.ts';
import type { Command } from '../../../contract/local.ts';
import { integration } from '../cell.specification.ts';

describe('runner', () => {
    test.each(computers)(
        '%s: a program that ran and failed is an answer, with its exit status and both its streams',
        async () => {
            // Given - a program that says a line on each stream and exits 3, run in a cell
            const result = await integration.call(
                async ({ cell }) => await suiteRun(cell, { program: 'fails' }),
            );

            // Then - its answer is both its streams and its status
            expect(result.value).toStrictEqual({ errors: 'no\n', exit: 3, output: 'up\n' });
        },
    );

    test.each(computers)(
        '%s: a bare name is found on the path the command is given, in its order',
        async () => {
            // Given - one name in two folders of the path, run by its bare name
            const result = await integration.call(
                async ({ cell }) => await suiteRun(cell, { program: 'greets' }),
            );

            // Then - the first folder's program ran
            expect(result.value.output).toBe('hello\n');
        },
    );

    test.each(computers)(
        '%s: a program is found by its absolute path whatever the path says',
        async () => {
            // Given - a program of the second folder, run by its absolute path on a path that leads nowhere
            const result = await integration.call(
                async ({ cell }) =>
                    await onTheRealKernel(
                        cell,
                        async (place, runner) =>
                            await runner.run(context, {
                                env: ['PATH=/nowhere'],
                                program: `${place}/second/greets`,
                            }),
                    ),
            );

            // Then - that program ran
            expect(result.value.output).toBe('the second\n');
        },
    );

    test.each(computers)('%s: a program on no path it is given is not run', async () => {
        // Given - the suite's programs, and commands whose path does not reach them
        const commands: readonly Command[] = [
            { program: 'greets' },
            { env: ['PATH=first'], program: 'greets' },
            { env: ['PATH=/'], program: 'first/greets' },
            { env: ['PATH=/nowhere'], program: 'missing' },
        ];

        // When - each is run
        const result = await integration.call(
            async ({ cell }) =>
                await onTheRealKernel(
                    cell,
                    async (_place, runner) =>
                        await Promise.all(
                            commands.map(
                                async (command) =>
                                    await code(async () => await runner.run(context, command)),
                            ),
                        ),
                ),
        );

        // Then - none is a program
        expect(result.value).toStrictEqual(commands.map(() => noProgram.code));
    });

    test.each(computers)('%s: a child is given its environment alone', async () => {
        // Given - a variable the engine has, and one the command is given, each said by a program
        const result = await integration.call(async ({ cell }) => [
            await suiteRun(cell, { program: 'echoes' }),
            await suiteRun(cell, { env: ['GIVEN=it'], program: 'given' }),
        ]);

        // Then - the engine's is unset in the child, the given one is there
        expect(result.value.map((ran) => ran.output)).toStrictEqual(['unset', 'it']);
    });

    test.each(computers)(
        '%s: a program reads its input alone, and nothing when it is given none',
        async () => {
            // Given - a value told as a secret, read by a program with the value and with none
            const told = hold('told', new TextEncoder().encode('a value told'));
            const result = await integration.call(async ({ cell }) => [
                await suiteRun(cell, { input: told, program: 'reads' }),
                await suiteRun(cell, { program: 'reads' }),
            ]);

            // Then - it read the value, then nothing
            expect(result.value.map((ran) => ran.output)).toStrictEqual(['a value told', '']);
        },
    );

    test.each(computers)(
        '%s: a program that says more than its bound is ended, and says why in its code',
        async () => {
            // Given - a program that floods, and one that says 64 bytes, each run under a bound
            const result = await integration.call(
                async ({ cell }) =>
                    [
                        await code(
                            async () => await suiteRun(cell, { most: 4096, program: 'floods' }),
                        ),
                        await code(
                            async () => await suiteRun(cell, { most: 63, program: 'talks' }),
                        ),
                        await suiteRun(cell, { most: 64, program: 'talks' }),
                    ] as const,
            );
            const [floods, over, at] = result.value;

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
        async () => {
            // Given - a program that sends itself SIGINT, run
            const result = await integration.call(
                async ({ cell }) =>
                    await code(async () => await suiteRun(cell, { program: 'interrupted' })),
            );

            // Then - it was interrupted
            expect(result.value).toBe(interrupted.code);
        },
    );

    test.each(computers)(
        '%s: a command whose context is already done is an interruption',
        async () => {
            // Given - a context cancelled, and a program on the path run in it
            const [done, cancel] = withCancel(background());
            cancel();
            const result = await integration.call(
                async ({ cell }) =>
                    await onTheRealKernel(
                        cell,
                        async (place, runner) =>
                            await code(
                                async () =>
                                    await runner.run(done, {
                                        env: [`PATH=${place}/first`],
                                        program: 'greets',
                                    }),
                            ),
                    ),
            );

            // Then - it is an interruption
            expect(result.value).toBe(interrupted.code);
        },
    );
});
