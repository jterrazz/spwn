import type { Local } from '@spwn/core/engine/system/contract';
import { background } from '@spwn/core/kernel/confirmation/context';

import { grounded } from '../grounded.ts';
import { real } from './__setup__/ground.ts';

// value: files of the proof that no read reaches.
const unread = {} as Awaited<ReturnType<Local['files']>>;

describe('grounded', () => {
    test('the home a machine shares folders of carries the account the system says the engine runs as, so a folder of another account is told apart', async () => {
        // Given - the grounds of a core over a system that says the account's home is /home/neo
        const grounds = grounded(
            {
                account: async () => await Promise.resolve('/home/neo'),
                files: async () => await Promise.resolve(unread),
                wait: async () => {
                    await Promise.resolve();
                },
            },
            {
                data: '/home/neo/.local/share/spwn-next',
                home: { files: async () => await Promise.resolve(unread), path: '/home' },
                kernel: { self: { executable: '/opt/spwn/engine' } } as Parameters<
                    typeof grounded
                >[1]['kernel'],
                project: { files: unread, path: '/home/neo' },
                state: '/home/neo/.local/state/spwn-next',
                system: real,
            },
        );

        // When - the home is opened for a share
        const home = await grounds.home.homed?.(background());

        // Then - it carries the account's own home, beside the home it is handed
        expect([home?.account, home?.path]).toStrictEqual(['/home/neo', '/home']);
    });
});
