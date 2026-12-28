import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { code, keep, owned } from '../../../__tests__/machine/owned.ts';
import { over } from '../../../composition.ts';
import { noMachine, notRunning } from '../../../contract/modes.ts';

const context = background();

describe('acted', () => {
    test('a build guest is no machine to an act by name: stop, delete, edit, start, exec, restart and cleanup are refused, the engine still reaches it', async () => {
        // Given - the build guest of ubuntu-24.04, marked and made, stopped, beside a machine dev
        const shelf = inProcess();
        keep(shelf, 'dev', 'linux', 'dev');
        await owned(new Technology({ name: 'dev' }), shelf).mark(
            context,
            'build-ubuntu-24-04',
            'ghcr.io/cirruslabs/ubuntu@sha256:2222',
        );
        const technology = new Technology({ name: 'dev' }, { name: 'build-ubuntu-24-04' });
        const fleet = over(owned(technology, shelf), []);
        const program = new Program({ calls: fleet.calls, name: 'spwn' });
        const asked = async (...words: readonly string[]): Promise<string> => {
            const answer = await program.told(context, ['machines', ...words]);
            return answer[2].slice(0, answer[2].indexOf(':'));
        };

        // When - each act names the build guest, then the engine looks it up as its build's steps do
        const refused = [
            await code(fleet.resolve(context, 'build-ubuntu-24-04')),
            await asked('stop', 'build-ubuntu-24-04', '--yes'),
            await asked('delete', 'build-ubuntu-24-04', '--confirm', 'build-ubuntu-24-04'),
            await asked('edit', 'build-ubuntu-24-04', '--name', 'mine'),
            await asked('start', 'build-ubuntu-24-04'),
            await asked('exec', 'build-ubuntu-24-04', '--', 'uname'),
            await asked('restart', 'build-ubuntu-24-04', '--yes'),
            await asked('cleanup', 'build-ubuntu-24-04', '--yes'),
        ];
        const reached = [
            await fleet.find?.(context, 'build-ubuntu-24-04'),
            await code(fleet.system?.(context, 'build-ubuntu-24-04') ?? Promise.resolve()),
            await code(fleet.run?.(context, 'build-ubuntu-24-04', ['uname']) ?? Promise.resolve()),
        ];

        // Then - every act is refused as no machine, nothing asked of the hypervisor; the engine finds, reads and runs it
        expect([refused, technology.asked(), reached]).toStrictEqual([
            Array.from({ length: 8 }, () => noMachine.code),
            [],
            ['build-ubuntu-24-04', '', notRunning.code],
        ]);
    });
});
