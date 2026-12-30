import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { settled } from '@spwn/core/engine/extensiontest/systems';
import { changed, writesUnknown } from '@spwn/core/extension';
import { accounts } from '@spwn/extensions/accounts';

import { machines } from '../../../__tests__/accounts/calls/machines.ts';
import type { On } from '../../../__tests__/accounts/calls/machines.ts';
import { planned } from '../../../__tests__/accounts/planted.ts';
import { notSignedIn, signInCancelled } from '../../../contract/signins.ts';

const noProvider = 'accounts.no-provider: eas';
const unplugged = 'accounts.machine-failed: off: the machine does not answer';
const off = 'accounts.machine-off: stopped';
const half = 'accounts.machine-unmade: half';

// value: every declared outcome of every call, once: the call, the outcome, the machine asked, the words typed, and
// the exit, the document and the refusal it answers exactly.
const outcomes: readonly (readonly [
    string,
    string,
    On,
    readonly string[],
    number,
    string,
    string,
])[] = [
    [
        'accounts.list',
        'done',
        'seen',
        ['accounts', 'list', '--on', 'seen'],
        0,
        '{"machine":"seen","signins":[{"provider":"gh","label":"GitHub","state":"signed-in","who":"a…@example.com"},{"provider":"npm","label":"npm","state":"signed-out","who":""}],"at":"1970-01-01T00:00:00.000Z"}\n',
        '',
    ],
    [
        'accounts.list',
        'accounts.machine-off',
        'stopped',
        ['accounts', 'list', '--on', 'stopped'],
        2,
        '',
        off,
    ],
    [
        'accounts.list',
        'accounts.machine-unmade',
        'half',
        ['accounts', 'list', '--on', 'half'],
        2,
        '',
        half,
    ],
    [
        'accounts.list',
        'accounts.machine-failed',
        'off',
        ['accounts', 'list', '--on', 'off'],
        1,
        '',
        unplugged,
    ],
    [
        'accounts.list',
        'accounts.no-provider',
        'dev',
        ['accounts', 'list', '--on', 'dev', '--service', 'eas'],
        2,
        '',
        noProvider,
    ],
    [
        'accounts.sign-in',
        'accounts.needs-terminal',
        'guest',
        ['accounts', 'sign-in', '--on', 'guest', 'claude'],
        2,
        '',
        'accounts.needs-terminal: claude',
    ],
    [
        'accounts.sign-in',
        'done',
        'dev',
        ['accounts', 'sign-in', '--on', 'dev', 'npm'],
        0,
        '{"machine":"dev","provider":"npm","label":"npm","who":"ada"}\n',
        '',
    ],
    [
        'accounts.sign-in',
        'accounts.code-expired',
        'waits',
        ['accounts', 'sign-in', '--on', 'waits', 'gh'],
        1,
        '',
        'accounts.code-expired: gh',
    ],
    [
        'accounts.sign-in',
        'accounts.page-refused',
        'strays',
        ['accounts', 'sign-in', '--on', 'strays', 'npm'],
        1,
        '',
        'accounts.page-refused: npm',
    ],
    [
        'accounts.sign-in',
        'accounts.not-ended',
        'deaf',
        ['accounts', 'sign-in', '--on', 'deaf', 'npm'],
        1,
        '',
        'accounts.not-ended: npm on deaf: accounts.page-refused: npm',
    ],
    [
        'accounts.sign-in',
        'accounts.words-unknown',
        'newer',
        ['accounts', 'sign-in', '--on', 'newer', 'gh'],
        1,
        '',
        'accounts.words-unknown: newer: `gh auth login --web`',
    ],
    [
        'accounts.sign-in',
        'accounts.sign-in-failed',
        'quits',
        ['accounts', 'sign-in', '--on', 'quits', 'gh'],
        1,
        '',
        'accounts.sign-in-failed: quits: `gh auth login --web` answered exit 1',
    ],
    [
        'accounts.sign-in',
        'accounts.machine-ended',
        'cut',
        ['accounts', 'sign-in', '--on', 'cut', 'gh'],
        1,
        '',
        'accounts.machine-ended: cut',
    ],
    [
        'accounts.sign-in',
        'accounts.already-signed-in',
        'dev',
        ['accounts', 'sign-in', '--on', 'dev', 'gh'],
        2,
        '',
        'accounts.already-signed-in: gh as a…@example.com',
    ],
    [
        'accounts.sign-in',
        'accounts.no-provider',
        'dev',
        ['accounts', 'sign-in', '--on', 'dev', 'eas'],
        2,
        '',
        noProvider,
    ],
    [
        'accounts.sign-in',
        'accounts.machine-off',
        'stopped',
        ['accounts', 'sign-in', '--on', 'stopped', 'gh'],
        2,
        '',
        off,
    ],
    [
        'accounts.sign-in',
        'accounts.machine-unmade',
        'half',
        ['accounts', 'sign-in', '--on', 'half', 'gh'],
        2,
        '',
        half,
    ],
    [
        'accounts.sign-in',
        'accounts.machine-failed',
        'off',
        ['accounts', 'sign-in', '--on', 'off', 'gh'],
        1,
        '',
        unplugged,
    ],
    [
        'accounts.sign-out',
        'no word, nobody signed out',
        'dev',
        ['accounts', 'sign-out', '--on', 'dev', 'gh'],
        2,
        '',
        'confirmation.needed: the sign-in to gh on the machine, until it is signed in again',
    ],
    [
        'accounts.sign-out',
        'done',
        'dev',
        ['accounts', 'sign-out', '--on', 'dev', 'gh', '--yes'],
        0,
        '{"machine":"dev","provider":"gh"}\n',
        '',
    ],
    [
        'accounts.sign-out',
        'accounts.not-signed-in',
        'waits',
        ['accounts', 'sign-out', '--on', 'waits', 'gh', '--yes'],
        2,
        '',
        'accounts.not-signed-in: gh',
    ],
    [
        'accounts.sign-out',
        'accounts.no-provider',
        'dev',
        ['accounts', 'sign-out', '--on', 'dev', 'eas', '--yes'],
        2,
        '',
        noProvider,
    ],
    [
        'accounts.sign-out',
        'accounts.machine-off',
        'stopped',
        ['accounts', 'sign-out', '--on', 'stopped', 'gh', '--yes'],
        2,
        '',
        off,
    ],
    [
        'accounts.sign-out',
        'accounts.machine-unmade',
        'half',
        ['accounts', 'sign-out', '--on', 'half', 'gh', '--yes'],
        2,
        '',
        half,
    ],
    [
        'accounts.sign-out',
        'accounts.machine-failed',
        'off',
        ['accounts', 'sign-out', '--on', 'off', 'gh', '--yes'],
        1,
        '',
        unplugged,
    ],
];

// value: every success and every declared failure of every call of the extension, as `<call> <outcome>`. A command line
// gives no mark back, so the one that answers a mark is proved on the wire, in `shown`, and nobody cancels one from elsewhere, which `live` does.
function declared(dev: Machine): readonly string[] {
    return (accounts().calls ?? []).flatMap((bound) => {
        const meta = bound(dev).meta();
        const errors = meta.errors.filter((mode) => mode !== changed && mode !== signInCancelled);
        return [`${meta.name} done`, ...errors.map((mode) => `${meta.name} ${mode.code}`)];
    });
}

// invariant: a sign-in its program leaves unread says why, and one that reads says no why.
async function unreadProvider(): Promise<void> {
    // Given - a provider is configured but its program is unavailable
    const bare = newMachine('bare', accounts())
        .answer('ada\n', 0, 'gh', 'api', 'user', '--jq', '.login')
        .answer('', 127, 'npm', 'whoami', '--logs-max=0');

    const told = await bare.command('accounts', 'list', '--on', 'bare');

    // Then - the account listing explains why the sign-in state cannot be read
    expect(told).toStrictEqual([
        0,
        '{"machine":"bare","signins":[{"provider":"gh","label":"GitHub","state":"signed-in","who":"ada"},{"provider":"npm","label":"npm","state":"unread","who":"","why":"`npm` is not on this machine, so nobody can be read as signed in","absent":true}],"at":"1970-01-01T00:00:00.000Z"}\n',
        '',
    ]);
}

describe('outcomes', () => {
    afterEach(settled);

    test('testEveryDeclaredOutcomeOfAccounts: every declared outcome of every call, once, through the command the core derives', async () => {
        // Given - a machine signed in to one provider of two, one held in memory, and one that does not answer
        const on = machines();

        // When - each outcome is asked through its command
        const got: unknown[][] = [];
        for (const [call, outcome, machine, args] of outcomes) {
            got.push([call, outcome, ...(await on[machine].command(...args))]);
        }

        // Then - each answers exactly, and every call's success and declared failure is proved once
        expect(got).toStrictEqual(outcomes.map((one) => [one[0], one[1], one[4], one[5], one[6]]));
        expect(notSignedIn.repair).toBe(
            'nothing to do: `spwn-next accounts list --on <machine>` shows it signed out',
        );
        const proven = new Set(outcomes.map(([call, outcome]) => `${call} ${outcome}`));
        expect(declared(on.dev).filter((one) => !proven.has(one))).toStrictEqual([]);
    });

    test(
        'testAnUnreadSignInSaysWhy: a provider whose program is missing is unread, and the list says why',
        unreadProvider,
    );

    test('testTheKeyPlansTheSignInsThatAreMissing: the key plans one step per provider not signed in, runs none, and refuses one nothing offers', async () => {
        // Given - a machine signed in to GitHub alone
        const dev = newMachine('dev', accounts()).answer(
            'ada\n',
            0,
            'gh',
            'api',
            'user',
            '--jq',
            '.login',
        );

        // When - the key is planned for both providers, then for one nothing offers
        const steps = await planned(dev, '["gh","npm"]');
        let ended = '';
        try {
            await planned(dev, '["eas"]');
        } catch (error) {
            ended = error instanceof Error ? error.message : String(error);
        }

        // Then - one step signs it in to npm, none ran, and the provider nothing offers is refused
        const step = writesUnknown(
            'sign dev in to npm',
            ['npm', 'login'],
            'the tool signed in to keeps its credentials where it chooses',
        );
        expect([steps, dev.ran.some((one) => one.includes('npm login')), ended]).toStrictEqual([
            [step],
            false,
            'no sign-in is offered under the name "eas"',
        ]);
    });
});
