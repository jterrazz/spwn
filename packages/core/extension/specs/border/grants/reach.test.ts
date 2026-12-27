import { example } from '@spwn/extensions/example';

import { newMachine, scoped } from '../../../../engine/specs/extensiontest/__setup__/suite.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import { writes } from '../../../index.ts';
import type { Extension } from '../../../index.ts';

async function said(promise: Promise<unknown>): Promise<string> {
    try {
        await promise;
        return 'answered';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('reach', () => {
    test('(a) a handle without each grant refuses each reach, and the owner is asked nothing', async () => {
        // Given - the specimen with no grant, one plan of admin steps and one folder, on a machine that admits root
        const e: Extension = {
            ...example(),
            admin: [{ does: [writes('warm up', ['up']).asRoot()], name: 'warm' }],
            grants: [],
            home: ['cache'],
        };
        const machine = newMachine('dev', e).admitting(0);
        const handle = scoped(e, machine);

        // When - it reaches the machine in every way a grant opens
        const reached = [
            await said(handle.run(background(), 'motd')),
            await said(handle.home(background())),
            await said(handle.read(background(), 'cache', 'a.txt')),
            await said(handle.remove(background(), 'cache', 'a.txt')),
            await said(handle.installed(background(), '/usr/bin/tool')),
            await said(handle.readEach(background(), 'cache', ['a.txt'])),
            await said(handle.installedEach(background(), ['/usr/bin/tool'])),
            await said(handle.root(background(), 'warm')),
        ];

        // Then - each reach is refused by the grant it lacks, and nothing was run or asked on the machine
        expect(reached).toStrictEqual(
            [
                'run-on-machine',
                'host-files',
                'home-files',
                'home-files',
                'home-files',
                'home-files',
                'home-files',
                'run-as-root',
            ].map((grant) => `extension.not-granted: example: ${grant}`),
        );
        expect(machine.ran).toStrictEqual([]);
    });
});
