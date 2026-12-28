import { background } from '../../../../../kernel/confirmation/context.ts';
import { code } from '../../../__tests__/environment/runner.adapter.ts';
import { realKernel } from '../../../composition.ts';
import { failed } from '../../../contract/errors.ts';
import type { Kernel, Spawn } from '../../../contract/kernel.ts';
import { Runner } from '../../../internal/application/runner.ts';
import { ending } from '../../../internal/infrastructure/local/__tests__/support/ending.ts';

// value: the real kernel, whose starts are kept as they were asked and refused, so no process runs.
function keeping(): { readonly asked: Spawn[]; readonly kernel: Kernel } {
    const asked: Spawn[] = [];
    const spawn: Kernel['spawn'] = async (one) => {
        asked.push(one);
        return await Promise.resolve({ errno: 2 });
    };
    return { asked, kernel: { ...realKernel(ending), spawn } };
}

describe('onto', () => {
    test('a program is started on the file its command names to write on, and on none when it names none', async () => {
        // Given - a kernel that keeps each start it is asked
        const { asked, kernel } = keeping();
        const runner = new Runner(kernel);
        const program = '/bin/sh';

        // When - a command that names a file is run, then one that names none
        const told = [
            await code(
                async () => await runner.run(background(), { onto: '/srv/console', program }),
            ),
            await code(async () => await runner.run(background(), { program })),
        ];

        // Then - both reached the kernel, the first with its file and the second with none
        expect([told, asked.map(({ onto }) => onto)]).toStrictEqual([
            [failed.code, failed.code],
            ['/srv/console', undefined],
        ]);
    });
});
