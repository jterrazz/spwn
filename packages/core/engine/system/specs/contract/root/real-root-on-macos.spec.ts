import { terminatedAsUser } from '../../../__tests__/environment/root/acts.ts';
import { integration } from '../contract.specification.ts';

// value: what is left of a plan ended mid-step: what it gave, its exit, what it said, whether the step wrote, and
// whether nothing that names the step is left.
const interrupted = ['{}\n', 1, 'error: system.interrupted: terminated\n', false, true];

describe('real root on macOS', () => {
    test('a step that runs a command in the user domain by launchctl asuser is ended with its plan', async () => {
        // Given - a step that runs a long command as the plan's account in its launchd domain, terminated one second in
        const result = await integration.call(
            async ({ vm }) =>
                await terminatedAsUser(vm, 'asuser', 'sleep 62.3', ['/bin/sleep', '62.3']),
        );

        // Then - nothing that names the step is left, what launchctl started included
        expect(result.value).toStrictEqual(interrupted);
    }, 30_000);

    test('a step whose launchctl asuser starts a grandchild that ignores SIGTERM is ended with its plan, the grandchild included', async () => {
        // Given - a step that runs, in the user's launchd domain, a shell that ignores SIGTERM, terminated one second in
        const result = await integration.call(
            async ({ vm }) =>
                await terminatedAsUser(vm, 'asuser-stubborn', 'sleep 62.9', [
                    '/bin/sh',
                    '-c',
                    "trap '' TERM; /bin/sleep 62.9",
                ]),
        );

        // Then - nothing that names the step is left: launchctl's grandchild did not outlive it
        expect(result.value).toStrictEqual(interrupted);
    }, 30_000);
});
