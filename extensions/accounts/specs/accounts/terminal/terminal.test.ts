import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { accounts } from '@spwn/extensions/accounts';

import { findings, planned } from '../__setup__/planted.ts';

const status = ['claude', 'auth', 'status'] as const;
const signedOut = '{"loggedIn": false, "authMethod": "none"}\n';
const signedIn = '{"loggedIn": true, "email": "ada@example.com"}\n';
const asked = ['accounts', 'sign-in', 'claude', '--on', 'dev'] as const;

// value: a machine Spwn runs, whose Claude answers its status so.
function guest(output: string, exit: number): Machine {
    return newMachine('dev', accounts())
        .hosted()
        .answer(output, exit, ...status);
}

describe('terminal', () => {
    test('with a person there, it answers the words of its entry and starts nothing but the status', async () => {
        // Given - a machine Spwn runs, signed out of Claude
        const dev = guest(signedOut, 1);

        // When - the command line says a person is at its terminal
        const answered = await dev.command(...asked, '--attended');

        // Then - the words to open are the entry's, no code is given, and the sign-in itself was never run
        expect(answered).toStrictEqual([
            0,
            '{"machine":"dev","provider":"claude","code":"","label":"Claude","session":["claude","auth","login"]}\n',
            '',
        ]);
        expect(dev.ran).toStrictEqual([status.join(' ')]);
    });

    test('with nobody there, it is refused before the machine is asked anything', async () => {
        // Given - a machine Spwn runs, signed out of Claude
        const dev = guest(signedOut, 1);

        // When - a script, a link or a night asks it
        const answered = await dev.command(...asked);

        // Then - it needs a terminal, and nothing ran
        expect(answered).toStrictEqual([2, '', 'accounts.needs-terminal: claude']);
        expect(dev.ran).toStrictEqual([]);
    });

    test('a machine already signed in, without the tool or unreadable opens nothing', async () => {
        // Given - a machine that needs no sign-in, one that cannot hold one, and two whose Claude does not say who is signed in
        const signed = guest(signedIn, 0);
        const bare = guest('', 127);
        const broken = guest('cannot start', 1);
        const mute = guest('', 0);

        // When - a person asks each
        const answers: unknown[] = [];
        for (const dev of [signed, bare, broken, mute]) {
            answers.push(await dev.command(...asked, '--attended'));
        }

        // Then - each is refused by its own reason
        expect(answers).toStrictEqual([
            [2, '', 'accounts.already-signed-in: claude'],
            [
                1,
                '',
                'accounts.machine-failed: dev: `claude` is not on this machine, so nobody can be read as signed in',
            ],
            [
                1,
                '',
                'accounts.machine-failed: dev: `claude auth status` answered exit 1, which its entry reads as neither signed in nor out',
            ],
            [
                1,
                '',
                'accounts.machine-failed: dev: `claude auth status` answered exit 0, which its entry reads as neither signed in nor out',
            ],
        ]);
    });

    test('a machine that does not answer opens nothing', async () => {
        // Given - a machine that is off
        const dev = newMachine('dev', accounts()).hosted().unplug();

        // Then - the machine is what is refused
        const answered = await dev.command(...asked, '--attended');
        expect(answered).toStrictEqual([
            1,
            '',
            'accounts.machine-failed: dev: the machine does not answer',
        ]);
    });

    test('a computer Spwn does not run is never offered it, and its program is never started there', async () => {
        // Given - a computer that is no guest, which holds Claude
        const mac = newMachine('This Mac', accounts()).answer(signedOut, 1, ...status);

        // When - its sign-ins are listed, checked, and Claude's is asked by name
        const [, listed] = await mac.command('accounts', 'list', '--on', 'This Mac');
        await findings(mac);
        const answered = await mac.command(
            'accounts',
            'sign-in',
            'claude',
            '--on',
            'This Mac',
            '--attended',
        );

        // Then - Claude is in none of them and was never run
        expect(listed).not.toContain('claude');
        expect(answered).toStrictEqual([
            2,
            '',
            'accounts.no-provider: claude, which is offered on a machine Spwn runs alone',
        ]);
        expect(mac.ran.filter((one) => one.startsWith('claude'))).toStrictEqual([]);
    });

    test('one service is listed by its name, and no other is asked', async () => {
        // Given - a machine Spwn runs, signed out of Claude
        const dev = guest(signedOut, 1);

        // When - its sign-ins are listed by one name, then by a name nothing declares
        const listed = await dev.command('accounts', 'list', '--on', 'dev', '--service', 'claude');
        const none = await dev.command('accounts', 'list', '--on', 'dev', '--service', 'eas');

        // Then - Claude alone is read, and the other name is refused
        expect(listed).toStrictEqual([
            0,
            '{"machine":"dev","signins":[{"provider":"claude","label":"Claude","state":"signed-out","who":"","terminal":true}],"at":"1970-01-01T00:00:00.000Z"}\n',
            '',
        ]);
        expect(none).toStrictEqual([2, '', 'accounts.no-provider: eas']);
        expect(dev.ran).toStrictEqual([status.join(' ')]);
    });

    test('a row says a terminal can serve it only when it is signed out or expired', async () => {
        // Given - Claude signed out, signed in, and unread
        const machines = [guest(signedOut, 1), guest(signedIn, 0), guest('cannot start', 1)];

        // When - each is listed
        const said: boolean[] = [];
        for (const dev of machines) {
            const [, out] = await dev.command('accounts', 'list', '--on', 'dev');
            said.push(out.includes('"terminal":true'));
        }

        // Then - the one a sign-in would open alone says so
        expect(said).toStrictEqual([true, false, false]);
    });

    test('an apply never signs in for a person, and the look for expired sign-ins never starts it', async () => {
        // Given - a machine Spwn runs, signed out of Claude
        const dev = guest(signedOut, 1);

        // When - a Machinefile asks it among its sign-ins, then the check looks for what expired
        const refused = await planned(dev, '["claude"]').then(
            () => '',
            (error: unknown) => (error instanceof Error ? error.message : String(error)),
        );
        await findings(dev);

        // Then - the plan says who signs in and how, and Claude never ran
        expect(refused).toBe(
            'a person signs in to Claude at a terminal, never an apply: take claude out of signins, then run `spwn-next accounts sign-in claude --on dev`',
        );
        expect(dev.ran.filter((one) => one.startsWith('claude'))).toStrictEqual([]);
    });
});
