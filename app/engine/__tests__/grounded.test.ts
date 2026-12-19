import { realKernel } from '@spwn/core/engine/system';
import { background } from '@spwn/core/kernel/confirmation/context';
import { userInfo } from 'node:os';
import { join } from 'node:path';

import { grounded } from '../grounded.ts';
import { cleared, local, real, short } from './__setup__/ground.ts';

afterEach(() => {
    cleared();
});

describe('grounded', () => {
    test("the home a machine shares folders of carries the account's own home from the system's list of users, whatever home it is handed", async () => {
        // Given - the grounds of a core over the real system, handed a home of the proof's own, never the account's
        const home = short();
        const state = join(home, '.local', 'state', 'spwn-next');
        const opened = await local(home, state);
        const grounds = grounded(opened, {
            data: join(home, '.local', 'share', 'spwn-next'),
            guests: [],
            home: { files: async () => await opened.files(home), path: home },
            kernel: realKernel((code) => {
                throw new Error('the process was asked to end', { cause: code });
            }),
            mac: false,
            project: { files: await opened.files(home), path: home },
            state,
            system: real,
        });

        // When - the home is opened for a share
        const homed = await grounds.home.homed?.(background());

        // Then - it carries the account's own home as the system lists it, beside the home it was handed
        expect([homed?.account, homed?.path]).toStrictEqual([userInfo().homedir, home]);
    });

    test('the grounds hand the core the guest programs this build ships, and whether it runs on a Mac, as they were handed', async () => {
        // Given - the grounds of a core handed one guest program, on a Mac
        const home = short();
        const state = join(home, '.local', 'state', 'spwn-next');
        const opened = await local(home, state);
        const guest = {
            arch: 'arm64',
            lend: async <T>(use: (bytes: Uint8Array) => Promise<T>) =>
                await use(new Uint8Array([1])),
            os: 'linux',
            sum: '',
            version: 'dev',
        };
        const grounds = grounded(opened, {
            data: join(home, '.local', 'share', 'spwn-next'),
            guests: [guest],
            home: { files: async () => await opened.files(home), path: home },
            kernel: realKernel((code) => {
                throw new Error('the process was asked to end', { cause: code });
            }),
            mac: true,
            project: { files: await opened.files(home), path: home },
            state,
            system: real,
        });

        // Then - the core is handed that program, and no other, and This Mac
        expect([grounds.guests, grounds.mac]).toStrictEqual([[guest], true]);
    });
});
