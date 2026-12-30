import { settled } from '@spwn/test/double';

import { newMachine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { expecting, library } from '../../../__tests__/overview/library.ts';
import { compose } from '../../../composition.ts';

const context = background();

describe('settled', () => {
    afterEach(settled);

    test.each([
        {
            reason: 'a sign-in only clears the account warning',
            action: 'accounts.sign-in',
            limit: 'under-80',
            read: ['github-auth'],
            runs: ['gh auth status'],
        },
        {
            reason: 'a changed limit also clears the disk warning',
            action: 'accounts.sign-in',
            limit: 'under-95',
            read: ['disk-used', 'github-auth'],
            runs: ['/bin/sh -c df -P "$HOME"', 'gh auth status'],
        },
        {
            reason: 'opening the Machinefile reads every key again',
            action: 'machinefile.list',
            limit: 'under-80',
            read: ['disk-used', 'github-auth'],
            runs: ['/bin/sh -c df -P "$HOME"', 'gh auth status'],
        },
    ])('$reason', async ({ action, limit, read, runs }) => {
        // Given - the disk is 91% full and the account is signed out at the first read
        const recorded: unknown[] = [];
        const file = { 'disk-used': 'under-80', firewall: 'on', 'github-auth': 'signed-in' };
        const part = compose(undefined, [], undefined, {
            checked: { declared: expecting(file), ...library() },
            record: async (_context, _machine, rows) => {
                await Promise.resolve(recorded.push(rows.map(({ item }) => item)));
            },
        });
        const dev = newMachine('dev', part);
        const out = 'You are not logged into any GitHub hosts. To log in, run: gh auth login\n';
        dev.answer({ errors: out, output: '' }, 1, 'gh', 'auth', 'status');
        const disk =
            'Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/a 9 8 1 91% /\n';
        dev.answer(disk, 0, '/bin/sh', '-c', 'df -P "$HOME"');
        const [check] = part.checks ?? [];
        const whole = await check?.read(context, dev);
        const ran = dev.ran.length;
        dev.answer('✓ Logged in to github.com account ada', 0, 'gh', 'auth', 'status');
        file['disk-used'] = limit;

        // When - a second read follows the action with the updated machine state
        const after = await check?.read(context, dev, [action]);

        // Then - affected checks alone run again and the remaining warning gives the actual limit and repair
        const diskWarning = {
            repair: 'Free space in the folders the work writes to, or give the machine a larger disk.',
            says: 'disk-used is 91%, and its Machinefile expects under-80',
        };
        expect(whole).toStrictEqual([
            diskWarning,
            {
                repair: 'Sign in on the machine with `gh auth login`.',
                says: 'github-auth is signed-out, and its Machinefile expects signed-in',
            },
        ]);
        expect(after).toStrictEqual(limit === 'under-95' ? [] : [diskWarning]);
        expect(dev.ran.slice(ran)).toStrictEqual([...runs]);
        expect(recorded).toStrictEqual([['disk-used', 'github-auth'], read]);
    });

    test('the overview listens to account, disk and Machinefile changes', () => {
        // Given - a composed overview that exposes a check to the engine
        const part = compose(undefined, [], undefined, {
            checked: { declared: expecting({}), ...library() },
        });

        // When - the engine reads the actions that invalidate the check
        const [check] = part.checks ?? [];

        // Then - signing out and opening the file both refresh the overview
        expect(check?.settledBy).toStrictEqual([
            'accounts.list',
            'accounts.sign-in',
            'accounts.sign-out',
            'storage.erase',
            'storage.free',
            'storage.move',
            'machinefile.list',
        ]);
    });
});
