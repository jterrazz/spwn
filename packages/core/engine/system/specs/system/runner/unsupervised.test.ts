import { background } from '../../../../../kernel/confirmation/context.ts';
import { code } from '../../../__tests__/environment/runner.adapter.ts';
import { realKernel } from '../../../composition.ts';
import { failed, rootUnsupervised } from '../../../contract/errors.ts';
import type { Exit, Kernel } from '../../../contract/kernel.ts';
import { Runner } from '../../../internal/application/runner.ts';
import type { Sessions } from '../../../internal/application/runner.ts';
import { ending } from '../../../internal/infrastructure/local/__tests__/support/ending.ts';

const program = '/bin/sh';

async function nothing(): Promise<undefined> {
    await Promise.resolve();
    return undefined;
}

// value: a kernel whose one program is found and ends as told, with nothing said: the real kernel's own verbs, but a
// start that answers its end at once, so no process runs.
function endingAs(end: Exit): Kernel {
    const base = realKernel(ending);
    const file = {
        born: 0n,
        dev: 0n,
        ino: 0n,
        kind: 'file',
        mode: 0o755,
        mtime: 0,
        nlink: 1,
        rdev: 0n,
        size: 0,
        uid: 0,
    } as const;
    return {
        ...base,
        boot: {
            ...base.boot,
            stat: async () => {
                await Promise.resolve();
                return { value: file };
            },
        },
        spawn: async () => {
            await Promise.resolve();
            return {
                value: {
                    close: nothing,
                    end: nothing,
                    errors: nothing,
                    exited: Promise.resolve(end),
                    output: nothing,
                    pid: 4242,
                    write: async () => {
                        await Promise.resolve();
                        return { value: 0 };
                    },
                },
            };
        },
    };
}

async function endedBy(sessions: Sessions, end: Exit): Promise<string> {
    return await code(
        async () => await new Runner(endingAs(end), sessions).run(background(), { program }),
    );
}

describe('unsupervised', () => {
    test('a program ended by SIGKILL unasked, in this process session where the sudo of a plan runs, is unsupervised: its guard may not have swept', async () => {
        // Given - a program run in this process's session, which ended by SIGKILL at no one's ask
        // When - it is run
        const told = await endedBy('shared', { signal: 'SIGKILL' });

        // Then - it fails as unsupervised, never as a program that merely failed
        expect(told).toBe(rootUnsupervised.code);
    });

    test('a program ended by SIGKILL in a session of its own is a failure like any other signal', async () => {
        // Given - a program run in a session of its own, which ended by SIGKILL
        // When - it is run
        const told = await endedBy('own', { signal: 'SIGKILL' });

        // Then - it fails as the computer not answering as expected
        expect(told).toBe(failed.code);
    });

    test('a program ended by another signal in this process session is a failure, not an unsupervised step', async () => {
        // Given - a program run in this process's session, which ended by SIGTERM
        // When - it is run
        const told = await endedBy('shared', { signal: 'SIGTERM' });

        // Then - it fails as an ordinary program does
        expect(told).toBe(failed.code);
    });
});
