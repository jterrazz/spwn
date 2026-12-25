import { background, newMachine } from '@spwn/core/engine/extensiontest';
import type { Lasting, Machine } from '@spwn/core/engine/extensiontest';
import { settled, ubuntu } from '@spwn/core/engine/extensiontest/systems';
import { changed, failed, Mode, refused, writesUnknown } from '@spwn/core/extension';
import { accounts } from '@spwn/extensions/accounts';

import { bounded } from '../../../contract/bounded.ts';
import { notSignedIn } from '../../../contract/signins.ts';
import { list } from '../../../internal/application/signins.ts';
import { grounded, planned } from '../__setup__/planted.ts';

const noProvider = 'accounts.no-provider: eas';
const unplugged = 'accounts.machine-failed: off: the machine does not answer';
const hosts = 'github.com:\n    oauth_token: a-token-github-takes\n    user: ada\n';

const npm = bounded(600, ['npm', 'login']);
const gh = bounded(870, ['gh', 'auth', 'login', '--web']);

type On = 'dev' | 'guest' | 'half' | 'off' | 'seen' | 'stopped' | 'strays' | 'waits';

const resting = (was: 'stopped' | 'unmade'): Mode =>
    new Mode({
        code: 'machine.resting',
        repair: 'look',
        resting: was,
        type: refused,
        when: 'it ran nothing',
    });

// value: what the engine says of a machine it asked nothing: a stopped one and one not made yet run nothing.
const unasked = new Mode({
    code: 'machine.unasked',
    repair: 'look',
    type: failed,
    when: 'it ran nothing',
});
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

// value: a program that says what it is handed, then waits a quarter of an hour, until its machine ends it.
function waiting(said: string): Lasting {
    return async (say, signal, pass) => {
        const ended = Promise.withResolvers<never>();
        signal.addEventListener('abort', () => {
            ended.reject(new Error('ended'));
        });
        say(said);
        pass(900_000);
        return await ended.promise;
    };
}

// value: `seen`, an Ubuntu of the kit signed in to one provider of two; `dev`, held in memory, since no model says yet
// what a sign-in or a sign-out prints; `guest`, a machine Spwn runs; `off`, which does not answer;
// `waits`, whose code nobody uses; `strays`, whose program sends a person elsewhere; and `stopped` and
// `half`, not made yet, which the engine refuses to ask.
function machines(): Readonly<Record<On, Machine>> {
    const e = accounts();
    const signed = { 'a-token-github-takes': 'ada@example.com' };
    const dev = newMachine('dev', e);
    return {
        dev: dev
            .answer('ada@example.com\n', 0, 'gh', 'api', 'user', '--jq', '.login')
            .answer('', 0, 'gh', 'auth', 'logout')
            .answer('npm error code ENEEDAUTH\n', 1, 'npm', 'whoami', '--logs-max=0')
            .lasts(
                async (say) => {
                    say('Login at:\nhttps://www.npmjs.com/login?next=/login/cli/7f3a9c00\n');
                    dev.answer('ada\n', 0, 'npm', 'whoami', '--logs-max=0');
                    return await Promise.resolve({ exit: 0, output: '' });
                },
                ...npm,
            ),
        guest: newMachine('guest', e).hosted(),
        half: newMachine('half', e).unplug(unasked.because('half', resting('unmade').of('half'))),
        off: newMachine('off', e).unplug(),
        seen: newMachine('seen', e).on(grounded(ubuntu, { '.config/gh/hosts.yml': hosts }, signed)),
        stopped: newMachine('stopped', e).unplug(
            unasked.because('stopped', resting('stopped').of('stopped')),
        ),
        strays: newMachine('strays', e)
            .answer('npm error code ENEEDAUTH\n', 1, 'npm', 'whoami', '--logs-max=0')
            .lasts(waiting('Login at:\nhttps://evil.example/login\n'), ...npm),
        waits: newMachine('waits', e)
            .answer('', 4, 'gh', 'api', 'user', '--jq', '.login')
            .lasts(waiting('one-time code: 1A2B-3C4D\n'), ...gh),
    };
}

// value: every success and every declared failure of every call of the extension, as `<call> <outcome>`. A command line
// gives no mark back, so the one that answers a mark is proved on the wire, in `shown`.
function declared(dev: Machine): readonly string[] {
    return (accounts().calls ?? []).flatMap((bound) => {
        const meta = bound(dev).meta();
        const errors = meta.errors.filter((mode) => mode !== changed);
        return [`${meta.name} done`, ...errors.map((mode) => `${meta.name} ${mode.code}`)];
    });
}

// invariant: a sign-in its program leaves unread says why, and one that reads says no why.
async function unreadProvider(): Promise<void> {
    const bare = newMachine('bare', accounts())
        .answer('ada\n', 0, 'gh', 'api', 'user', '--jq', '.login')
        .answer('', 127, 'npm', 'whoami', '--logs-max=0');

    const told = await bare.command('accounts', 'list', '--on', 'bare');

    expect(told).toStrictEqual([
        0,
        '{"machine":"bare","signins":[{"provider":"gh","label":"GitHub","state":"signed-in","who":"ada"},{"provider":"npm","label":"npm","state":"unread","who":"","why":"`npm` is not on this machine, so nobody can be read as signed in"}],"at":"1970-01-01T00:00:00.000Z"}\n',
        '',
    ]);
}

describe('outcomes', () => {
    afterEach(settled);

    test.each([
        ['ENEEDAUTH', 'signed-out'],
        ['E401', 'expired'],
        ['ECONNREFUSED', 'unread'],
    ])('npm reports %s on stderr', async (code, state) => {
        // Given - a local command with separate stdout and stderr
        const machine = newMachine('This Mac', accounts());
        const result = await list(
            background(),
            Object.assign(machine, {
                run: async () =>
                    await Promise.resolve({
                        exit: 1,
                        output: '',
                        errors: `npm error code ${code}\nprivate diagnostic`,
                    }),
            }),
            { service: null },
        );

        // Then - only the state is reported
        expect(result.signins.find((one) => one.provider === 'npm')?.state).toBe(state);
        expect(JSON.stringify(result)).not.toContain('private diagnostic');
    });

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
