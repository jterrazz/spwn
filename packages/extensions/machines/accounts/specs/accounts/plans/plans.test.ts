import { newMachine } from '@spwn/core/engine/extensiontest';
import { settled, ubuntu } from '@spwn/core/engine/extensiontest/systems';
import { accounts } from '@spwn/extensions/accounts';

import { grounded } from '../../../__tests__/accounts/planted.ts';

const hosts = 'github.com:\n    oauth_token: a-token-github-takes\n    user: ada\n';

// value: a machine signed in to GitHub as ada, and to nothing else.
function dev() {
    const files = { '.config/gh/hosts.yml': hosts };
    return newMachine('dev', accounts()).on(
        grounded(ubuntu, files, { 'a-token-github-takes': 'ada' }),
    );
}

// value: the mark of what a plan was read from.
const seen: unknown = expect.stringMatching(/^[0-9a-f]{16}$/u);

function words(name: string): readonly string[] {
    return ['accounts', 'sign-out', '--on', 'dev', name];
}

describe('plans', () => {
    afterEach(settled);

    test('a sign-out foretold says whose sign-in goes and what is not known, and signs nobody out', async () => {
        // Given - a machine signed in as ada
        const machine = dev();

        // When - its sign-out is foretold with no word, then the sign-ins are listed
        const [exit, plan] = await machine.command(
            'accounts',
            'sign-out',
            '--on',
            'dev',
            'gh',
            '--plan',
        );
        const ran = [...machine.ran];
        const [, listed] = await machine.command('accounts', 'list', '--on', 'dev');

        // Then - the account and the tool's own command are said, only reads ran, and ada is still signed in
        expect(exit).toBe(0);
        expect(JSON.parse(plan)).toStrictEqual({
            seen,
            steps: [
                'Sign dev out of GitHub as ada, by `gh auth logout`',
                'Which files or keychain items go is not known: gh keeps its credentials where it chooses',
            ],
            writes: [],
        });
        expect(ran.some((one) => one.includes('logout'))).toBe(false);
        expect(listed).toContain('"provider":"gh","label":"GitHub","state":"signed-in"');
    });

    test('a sign-out is refused by its plan as by itself', async () => {
        // Given - a machine signed in to GitHub alone
        const machine = dev();

        // When - the sign-out of npm, and of a provider nobody offers, are foretold, then asked
        const npm = await machine.command(...words('npm'), '--plan');
        const eas = await machine.command(...words('eas'), '--plan');
        const asked = [
            await machine.command(...words('npm'), '--yes'),
            await machine.command(...words('eas'), '--yes'),
        ];

        // Then - each is refused in the same words
        expect([npm, eas]).toStrictEqual(asked);
        expect(npm[2]).toBe('accounts.not-signed-in: npm');
    });
});
