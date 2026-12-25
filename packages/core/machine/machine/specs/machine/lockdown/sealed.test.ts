import { notMade } from '../../../../../engine/system/contract/errors.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { code, keep, owned } from '../../../__tests__/machine/owned.ts';

const context = background();

describe('sealed', () => {
    test('testTheOwnLoginOfAGuestAnImageIsMadeFromIsLocked', async () => {
        // Given - two build guests Spwn made, Linux and macOS, and one made by hand, all running
        let exit = 0;
        const ran: string[] = [];
        const technology = new Technology(
            { name: 'build-dev', running: true },
            { name: 'byhand', running: true },
            { name: 'build-mac', running: true },
        );
        technology.inside = async (_name, command) => {
            ran.push(command.join(' '));
            return await Promise.resolve({ exit, output: '' });
        };
        const shelf = inProcess();
        keep(shelf, 'build-dev', 'linux');
        keep(shelf, 'build-mac', 'macos');
        const host = owned(technology, shelf);

        // When - each is sealed, then the Linux one again with a lock that answers exit 1
        const sealed = [
            await code(host.seal(context, 'build-dev', 'linux')),
            [...ran],
            await code(host.seal(context, 'byhand', 'linux')),
            await code(host.seal(context, 'build-mac', 'macos')),
            ran.length,
        ];
        exit = 1;
        const failing = await code(host.seal(context, 'build-dev', 'linux'));

        // Then - Linux's password locked as root, nothing in a guest made by hand nor a macOS one, a failing lock refused
        expect([sealed, failing === '']).toStrictEqual([
            ['', ['as-root /usr/bin/passwd -l admin'], notMade.code, '', 1],
            false,
        ]);
    });
});
