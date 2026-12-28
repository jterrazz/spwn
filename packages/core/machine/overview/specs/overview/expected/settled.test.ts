import { settled } from '@spwn/test/double';

import { newMachine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { expecting, library } from '../../../__tests__/overview/library.ts';
import { compose } from '../../../composition.ts';

const context = background();

describe('settled', () => {
    afterEach(settled);

    // invariant: a sign-in has the checks that say who is signed in read again, and never the whole round.
    test('an act has only the checks it settles read again, and the need of each other stays', async () => {
        // Given - a file that expects a sign-in and room on the disk, both read otherwise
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
        const whole = (await check?.read(context, dev)) ?? [];
        dev.answer('✓ Logged in to github.com account ada', 0, 'gh', 'auth', 'status');
        const ran = dev.ran.length;

        // When - it is read after a sign-in
        const after = (await check?.read(context, dev, ['accounts.sign-in'])) ?? [];

        // Then - its need alone is gone, by its program alone
        const names = (found: typeof after): readonly string[] =>
            found.map(({ says }) => says.split(' ')[0] ?? '');
        expect([names(whole), names(after), dev.ran.slice(ran)]).toStrictEqual([
            ['disk-used', 'github-auth'],
            ['disk-used'],
            ['gh auth status'],
        ]);
        expect(recorded.at(-1)).toStrictEqual(['github-auth']);

        // When - its file is edited to take less room, then it is read after a sign-in
        file['disk-used'] = 'under-95';
        const edited = (await check?.read(context, dev, ['accounts.sign-in'])) ?? [];

        // Then - what the file no longer asks is no need
        expect(names(edited)).toStrictEqual([]);

        // When - it is read after a look at its file that found it otherwise
        await check?.read(context, dev, ['machinefile.list']);

        // Then - every check is read again, as the look read each of its keys
        expect(recorded.at(-1)).toStrictEqual(recorded[0]);
        const by = check?.settledBy ?? [];
        expect([by.includes('accounts.sign-out'), by.includes('machinefile.list')]).toStrictEqual([
            true,
            true,
        ]);
    });
});
