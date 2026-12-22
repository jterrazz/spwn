import { newMachine } from '@spwn/core/engine/extensiontest';
import { background, recordedOutput, recording } from '@spwn/core/kernel/confirmation/context';
import { accounts } from '@spwn/extensions/accounts';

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
});
