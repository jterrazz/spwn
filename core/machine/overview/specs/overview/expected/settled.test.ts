import { settled } from '@spwn/test/double';

import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { compose } from '../../../composition.ts';
import { expecting, library } from '../__setup__/library.ts';

const context = background();

describe('settled', () => {
    afterEach(settled);

    // invariant: a sign-in has the checks that say who is signed in read again, and never the whole round.
    test('an act has only the checks it settles read again, and the need of each other stays', async () => {
        // Given - a file that expects a sign-in and a firewall, both read otherwise
        const recorded: unknown[] = [];
        const part = compose(undefined, [], undefined, {
            checked: {
                declared: expecting({
                    'disk-used': 'under-80',
                    firewall: 'on',
                    'github-auth': 'signed-in',
                }),
                ...library(),
            },
            record: async (_context, _machine, rows) => {
                await Promise.resolve(recorded.push(rows.map(({ item }) => item)));
            },
        });
        const dev = newMachine('dev', part);
        const out = 'You are not logged into any GitHub hosts. To log in, run: gh auth login\n';
        dev.answer({ errors: out, output: '' }, 1, 'gh', 'auth', 'status');
        const [check] = part.checks ?? [];
        const whole = (await check?.read(context, dev)) ?? [];
        dev.answer('✓ Logged in to github.com account ada', 0, 'gh', 'auth', 'status');
        const ran = dev.ran.length;

        // When - it is read after a sign-in
        const after = (await check?.read(context, dev, ['accounts.sign-in'])) ?? [];

        // Then - its need alone is gone, by its program alone
        const names = (found: typeof after): readonly string[] =>
            found.map(({ says }) => says.split(' ')[0] ?? '');
        expect([names(whole).includes('github-auth'), names(after)]).toStrictEqual([
            true,
            names(whole).filter((one) => one !== 'github-auth'),
        ]);
        expect(dev.ran.slice(ran)).toStrictEqual(['gh auth status']);
        expect(recorded.at(-1)).toStrictEqual(['github-auth']);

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
