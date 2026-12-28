import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { Technology } from '../../../__tests__/environment/technology.adapter.ts';
import { over as fake } from '../../../composition.ts';
import type { Ran } from '../../../contract/hypervisor.ts';

// value: a run that never ends until its signal ends it, then answers as a command killed; `ended` counts those ends.
async function holding(signal: AbortSignal, ended: { count: number }): Promise<Ran> {
    return await new Promise((resolve) => {
        signal.addEventListener(
            'abort',
            () => {
                ended.count += 1;
                resolve({ exit: 137, output: '' });
            },
            { once: true },
        );
    });
}

// value: what an exec says: its answer, or the code and words of its failure, and how long it took in milliseconds.
async function timed(
    run: () => Promise<Ran>,
): Promise<{ readonly said: string; readonly took: number }> {
    const began = performance.now();
    const said = await run()
        .then((ran) => `exit ${String(ran.exit)} ${ran.output}`)
        .catch((error: unknown) => `${held(error)?.mode.code ?? ''} ${held(error)?.subject ?? ''}`);
    return { said, took: performance.now() - began };
}

describe('bounded', () => {
    test("a command given a time in a guest whose agent answers nothing is stopped then and killed, and is hypervisor.silent, never the command's own failure", async () => {
        // Given - dev running, whose agent answers no command until it is stopped
        const technology = new Technology({ name: 'dev', running: true });
        const ended = { count: 0 };
        technology.inside = async (_name, _command, signal) => await holding(signal, ended);

        // When - a command is run in it, given 50 ms
        const { said, took } = await timed(
            async () =>
                await fake(technology).exec(background(), 'dev', ['df', '-k', '/'], { within: 50 }),
        );

        // Then - it is silent, its run and the one `true` asked after it were both killed, within twice its time
        expect([said, ended.count, took < 1000]).toStrictEqual([
            'hypervisor.silent dev: its agent answered no command in 0.05 s',
            2,
            true,
        ]);
    });

    test('a command that runs past its time while the agent still answers is hypervisor.cut, and its run killed', async () => {
        // Given - dev running, whose agent answers `true` at once and never ends `du`
        const technology = new Technology({ name: 'dev', running: true });
        const ended = { count: 0 };
        technology.inside = async (_name, command, signal) =>
            command[0] === 'true'
                ? await Promise.resolve({ exit: 0, output: '' })
                : await holding(signal, ended);

        // When - `du` is run in it, given 50 ms
        const { said } = await timed(
            async () =>
                await fake(technology).exec(background(), 'dev', ['du', '-sk', '/'], {
                    within: 50,
                }),
        );

        // Then - it is cut, and its run killed
        expect([said, ended.count]).toStrictEqual([
            'hypervisor.cut dev: du ran past its 0.05 s',
            1,
        ]);
    });

    test('a command that answers in its time, or one given no time, answers as its run said', async () => {
        // Given - dev running, whose agent answers each command at once
        const technology = new Technology({ name: 'dev', running: true });
        technology.inside = async () => await Promise.resolve({ exit: 3, output: 'said\n' });

        // When - a command is run given a time, then one given none
        const hypervisor = fake(technology);
        const given = await timed(
            async () => await hypervisor.exec(background(), 'dev', ['df'], { within: 1000 }),
        );
        const none = await timed(async () => await hypervisor.exec(background(), 'dev', ['df']));

        // Then - both answer as the run said
        expect([given.said, none.said]).toStrictEqual(['exit 3 said\n', 'exit 3 said\n']);
    });
});
