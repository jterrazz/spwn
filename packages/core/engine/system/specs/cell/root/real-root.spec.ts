import {
    guardKilled,
    hungUp,
    leftAtItsEnd,
    orphanDescendant,
    pipeClosed,
    setsidDescendant,
    sudoSignalled,
    terminatedAs,
    terminatedForked,
    terminatedLate,
    terminatedStubborn,
} from '../../../__tests__/environment/root/acts.ts';
import { integration } from '../root.specification.ts';

// value: what is left of a plan ended mid-step: what it gave, its exit, what it said, whether the step wrote, and
// whether nothing that names the step is left.
const interrupted = ['{}\n', 1, 'error: system.interrupted: terminated\n', false, true];

describe('real root', () => {
    test('a hang-up ends the child of a plan its own way: it gives the rights back and says it was ended', async () => {
        // Given - the child of a plan that holds the rights, and the terminal it was started from hung up
        const result = await integration.call(async ({ cell }) => await hungUp(cell));

        // Then - it ended by its own way, saying why, and not by the signal
        expect(result.value).toStrictEqual([
            '{}\n',
            1,
            null,
            'error: system.interrupted: hangup\n',
        ]);
    }, 30_000);

    test('a plan ended by a signal while a step runs as root ends that step: it never does what it would have done later', async () => {
        // Given - a step that writes a file five seconds in, its plan terminated one second into it
        const result = await integration.call(async ({ cell }) => await terminatedLate(cell));

        // Then - the child ended its own way, the step wrote nothing, and nothing of it is left
        expect(result.value).toStrictEqual(interrupted);
    }, 30_000);

    test('a confirmed step that ignores SIGTERM is ended within its grace once its plan is interrupted: it writes nothing, pgrep -U 0 finds none of it, and the engine is told system.interrupted: terminated', async () => {
        // Given - a step that ignores SIGTERM and writes late, its plan terminated one second into it
        const result = await integration.call(async ({ cell }) => await terminatedStubborn(cell));

        // Then - the engine was told the plan was interrupted, and the guard ended the step: it wrote and left nothing
        expect(result.value).toStrictEqual(interrupted);
    }, 30_000);

    test('a step that leaves a process at its normal end answers with none of it left, and says how many it ended', async () => {
        // Given - a step that starts a stubborn process and ends at once, run to its end
        const result = await integration.call(async ({ cell }) => await leftAtItsEnd(cell));

        // Then - the step answered with the count of what its guard ended, and nothing of it is left or wrote
        expect(result.value).toStrictEqual([
            '{}\n',
            '{"errors":"spwn-supervise: ended 1 processes the step left\\n"}\n',
            false,
            true,
        ]);
    }, 30_000);

    test("a step's grandchild that called setsid and ignores SIGTERM is ended with its plan", async () => {
        // Given - a step whose child leaves its session and ignores SIGTERM, its plan terminated one second in
        const result = await integration.call(
            async ({ cell }) => await terminatedForked(cell, 'setsid', setsidDescendant),
        );

        // Then - nothing of the step is left, the descendant that left the session included
        expect(result.value).toStrictEqual(interrupted);
    }, 30_000);

    test('a double-forked descendant whose parent exited is ended with its plan', async () => {
        // Given - a step whose grandchild ignores SIGTERM and whose child exited at once, its plan terminated one second in
        const result = await integration.call(
            async ({ cell }) => await terminatedForked(cell, 'orphan', orphanDescendant),
        );

        // Then - nothing of the step is left, the orphan included
        expect(result.value).toStrictEqual(interrupted);
    }, 30_000);

    test('the engine closing the pipe mid-step interrupts the plan with hangup, and ends the step', async () => {
        // Given - a step that ignores SIGTERM, the engine's end of the input closed one second into it
        const result = await integration.call(async ({ cell }) => await pipeClosed(cell));

        // Then - the plan was interrupted as a hang-up, and the step wrote and left nothing
        expect(result.value).toStrictEqual([1, 'error: system.interrupted: hangup\n', false, true]);
    }, 30_000);

    test('sudo killed under the guard: the guard still ends the step, and the step is answered unsupervised', async () => {
        // Given - a step that ignores SIGTERM, the sudo that runs its guard killed one second into it
        const result = await integration.call(
            async ({ cell }) => await sudoSignalled(cell, 'KILL'),
        );

        // Then - the step is answered as one whose guard may not have swept, and still nothing of it is left
        expect(result.value).toStrictEqual(['{"exit":137,"unsupervised":true}\n', false, true]);
    }, 30_000);

    test('a step that kills its guard is answered unsupervised', async () => {
        // Given - a step that kills the guard it runs under, run
        const result = await integration.call(async ({ cell }) => await guardKilled(cell));

        // Then - its answer says its processes may remain
        expect(result.value).toBe('{"exit":137,"unsupervised":true}\n');
    }, 30_000);

    test('a SIGUSR1 to the sudo of a step is an interrupt: the guard ends the step and exits 128 plus the signal', async () => {
        // Given - a step that ignores SIGTERM, its sudo told SIGUSR1 one second into it, which it hands its command
        const result = await integration.call(
            async ({ cell }) => await sudoSignalled(cell, 'USR1'),
        );

        // Then - the step ended as the guard was told, SIGUSR1 being 10 on Linux, and nothing of it wrote or is left
        expect(result.value).toStrictEqual(['{"exit":138}\n', false, true]);
    }, 30_000);

    test('a step that runs a command as another account by su -l is ended with its plan', async () => {
        // Given - a step that runs a long command as the plan's account through a login shell, terminated one second in
        const result = await integration.call(
            async ({ cell }) =>
                await terminatedAs(cell, 'su', 'sleep 61.7', (word) => `/bin/${word}`),
        );

        // Then - nothing that names the step is left, what su started included
        expect(result.value).toStrictEqual(interrupted);
    }, 30_000);

    test('a step whose su -l starts a grandchild that ignores SIGTERM is ended with its plan, the grandchild included', async () => {
        // Given - a step that runs, as the plan's account through a login shell, a shell that ignores SIGTERM
        const result = await integration.call(
            async ({ cell }) =>
                await terminatedAs(
                    cell,
                    'su-stubborn',
                    'sleep 61.9',
                    (word) => `/bin/sh -c "trap '' TERM; /bin/${word}"`,
                ),
        );

        // Then - nothing that names the step is left: su's grandchild did not outlive su
        expect(result.value).toStrictEqual(interrupted);
    }, 30_000);
});
