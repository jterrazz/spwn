import { newMachine } from '@spwn/core/engine/extensiontest';
import { background, recordedOutput, recording } from '@spwn/core/kernel/confirmation/context';
import { accounts } from '@spwn/extensions/accounts';
import { bounded } from '@spwn/extensions/accounts/contract/bounded';

describe('signed', () => {
    // invariant: a sign-in held at a terminal leaves one sentence in the journal: that it was opened, for which service
    // and on which machine, never that it succeeded, and nothing of what the service printed.
    test('the journal says a sign-in was asked for, and nothing the service said', async () => {
        // Given - an act the journal records, on a machine whose Claude names an account of the past
        const dev = newMachine('dev', accounts())
            .hosted()
            .answer(
                '{"loggedIn": false, "lastEmail": "ada@example.com"}\n',
                1,
                'claude',
                'auth',
                'status',
            );
        const act = recording(background(), 'accounts.sign-in');
        dev.commandContext = act;

        // When - a person opens the sign-in
        const [exit] = await dev.command(
            'accounts',
            'sign-in',
            'claude',
            '--on',
            'dev',
            '--attended',
        );

        // Then - one sentence is kept
        expect([exit, recordedOutput(act)]).toStrictEqual([
            0,
            'sign-in to claude asked for on dev',
        ]);
    });

    // invariant: what a sign-in shows a person while it waits is theirs alone: neither the code nor another word of the
    // provider's program is kept beside the act.
    test('the journal keeps nothing of a code shown, nor of what its program printed', async () => {
        // Given - an act the journal records, on a machine whose gh shows a code beside a secret, then ends badly
        const said = '! First copy your one-time code: 1A2B-3C4D\ngho_PLANTEDSECRET\n';
        const dev = newMachine('dev', accounts())
            .hosted()
            .answer('', 4, 'gh', 'api', 'user', '--jq', '.login')
            .lasts(
                async (say) => {
                    say(said);
                    return await Promise.resolve({ errors: said, exit: 1, output: '' });
                },
                ...bounded(870, ['gh', 'auth', 'login', '--web']),
            );
        const act = recording(background(), 'accounts.sign-in');
        dev.commandContext = act;

        // When - a person signs in
        const [exit, answered, refused] = await dev.command(
            'accounts',
            'sign-in',
            'gh',
            '--on',
            'dev',
        );

        // Then - the act failed, and no word of the program is in what is kept or told of its end
        expect(exit).toBe(1);
        expect(refused).toContain('accounts.');
        expect(recordedOutput(act)).toBe('sign-in to GitHub');
        expect([recordedOutput(act), answered, refused].join('\n')).not.toMatch(
            /1A2B|PLANTEDSECRET|one-time/u,
        );
    });

    // invariant: the journal names the service of a sign-out, never the account that was signed in.
    test('the journal names the service signed out of, and not its account', async () => {
        // Given - an act the journal records, on a machine signed in to GitHub as ada
        const dev = newMachine('dev', accounts())
            .hosted()
            .answer('ada\n', 0, 'gh', 'api', 'user', '--jq', '.login')
            .answer('', 0, 'gh', 'auth', 'logout');
        const act = recording(background(), 'accounts.sign-out');
        dev.commandContext = act;

        // When - a person signs it out
        const [exit] = await dev.command('accounts', 'sign-out', 'gh', '--on', 'dev', '--yes');

        // Then - its one sentence is the service
        expect([exit, recordedOutput(act)]).toStrictEqual([0, 'sign-out of GitHub']);
    });
});
