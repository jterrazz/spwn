import { accounts } from '@spwn/extensions/accounts';
import {
    background,
    conformances,
    given,
    newMachine,
    settled,
    ubuntu,
} from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { writesUnknown } from '@spwn/core/extension';

import { grounded } from './__setup__/planted.ts';

const noProvider = 'accounts.no-provider: eas';
const unplugged = 'accounts.machine-failed: off: the machine does not answer';

type Outcome = {
    readonly call: string;
    readonly outcome: string;
    readonly on: Machine;
    readonly args: readonly string[];
    readonly exit: number;
    readonly answered: string;
    readonly refused: string;
};

describe('accounts', () => {
    afterEach(settled);

    test('testTheExtensionConformsToTheAPI: accounts conforms to every concept of the API', async () => {
        // Given - the extension, and each concept of the API
        const concepts = conformances(accounts());

        // When - each concept is run on it
        const refused: Record<string, readonly string[]> = {};
        for (const [name, refusals] of concepts) {
            const said = await refusals();
            if (said.length > 0) {
                refused[name] = said;
            }
        }

        // Then - none says anything against it
        expect(refused).toStrictEqual({});
    });

    test('testEveryDeclaredOutcomeOfAccounts: every declared outcome of every call, once, through the command the core derives', async () => {
        // Given - `seen`, an Ubuntu of the kit signed in to one provider of two; `dev`, held in memory, since no model
        // says yet what a sign-in or a sign-out prints; and `off`, which does not answer
        const e = accounts();
        const seen = newMachine('seen', e).on(
            grounded(
                ubuntu,
                { '.config/gh/hosts.yml': 'github.com:\n    oauth_token: a-token-github-takes\n    user: ada\n' },
                { 'a-token-github-takes': 'ada@example.com' },
            ),
        );
        const dev = newMachine('dev', e)
            .answer('ada@example.com\n', 0, 'gh', 'api', 'user', '--jq', '.login')
            .answer('', 0, 'gh', 'auth', 'logout')
            .answer('npm error code ENEEDAUTH\n', 1, 'npm', 'whoami', '--logs-max=0')
            .answer('1A2B-3C4D\n', 0, 'npm', 'login');
        const off = newMachine('off', e).unplug();
        const outcomes: readonly Outcome[] = [
            {
                answered:
                    '{"machine":"seen","signins":[{"provider":"gh","label":"GitHub","state":"signed-in","who":"a…@example.com"},{"provider":"npm","label":"npm","state":"signed-out","who":""}]}\n',
                args: ['accounts', 'list', '--on', 'seen'],
                call: 'accounts.list',
                exit: 0,
                on: seen,
                outcome: 'done',
                refused: '',
            },
            {
                answered: '',
                args: ['accounts', 'list', '--on', 'off'],
                call: 'accounts.list',
                exit: 1,
                on: off,
                outcome: 'accounts.machine-failed',
                refused: unplugged,
            },
            {
                answered: '{"machine":"dev","provider":"npm","code":"1A2B-3C4D"}\n',
                args: ['accounts', 'sign-in', '--on', 'dev', 'npm'],
                call: 'accounts.sign-in',
                exit: 0,
                on: dev,
                outcome: 'done',
                refused: '',
            },
            {
                answered: '',
                args: ['accounts', 'sign-in', '--on', 'dev', 'gh'],
                call: 'accounts.sign-in',
                exit: 2,
                on: dev,
                outcome: 'accounts.already-signed-in',
                refused: 'accounts.already-signed-in: gh as a…@example.com',
            },
            {
                answered: '',
                args: ['accounts', 'sign-in', '--on', 'dev', 'eas'],
                call: 'accounts.sign-in',
                exit: 2,
                on: dev,
                outcome: 'accounts.no-provider',
                refused: noProvider,
            },
            {
                answered: '',
                args: ['accounts', 'sign-in', '--on', 'off', 'gh'],
                call: 'accounts.sign-in',
                exit: 1,
                on: off,
                outcome: 'accounts.machine-failed',
                refused: unplugged,
            },
            {
                answered: '',
                args: ['accounts', 'sign-out', '--on', 'dev', 'gh'],
                call: 'accounts.sign-out',
                exit: 2,
                on: dev,
                outcome: 'no word, nobody signed out',
                refused:
                    'confirmation.needed: the sign-in to gh on the machine, until it is signed in again',
            },
            {
                answered: '{"machine":"dev","provider":"gh"}\n',
                args: ['accounts', 'sign-out', '--on', 'dev', 'gh', '--yes'],
                call: 'accounts.sign-out',
                exit: 0,
                on: dev,
                outcome: 'done',
                refused: '',
            },
            {
                answered: '',
                args: ['accounts', 'sign-out', '--on', 'dev', 'npm', '--yes'],
                call: 'accounts.sign-out',
                exit: 2,
                on: dev,
                outcome: 'accounts.not-signed-in',
                refused: 'accounts.not-signed-in: npm',
            },
            {
                answered: '',
                args: ['accounts', 'sign-out', '--on', 'dev', 'eas', '--yes'],
                call: 'accounts.sign-out',
                exit: 2,
                on: dev,
                outcome: 'accounts.no-provider',
                refused: noProvider,
            },
            {
                answered: '',
                args: ['accounts', 'sign-out', '--on', 'off', 'gh', '--yes'],
                call: 'accounts.sign-out',
                exit: 1,
                on: off,
                outcome: 'accounts.machine-failed',
                refused: unplugged,
            },
        ];

        // When - each outcome is asked through its command
        const got = [];
        for (const one of outcomes) {
            got.push([one.call, one.outcome, ...(await one.on.command(...one.args))]);
        }

        // Then - each answers exactly, and every call's success and declared failure is proved once
        expect(got).toStrictEqual(
            outcomes.map((one) => [one.call, one.outcome, one.exit, one.answered, one.refused]),
        );
        const proven = new Set(outcomes.map((one) => `${one.call} ${one.outcome}`));
        const unproven = (e.calls ?? []).flatMap((bound) => {
            const meta = bound(dev).meta();
            return [`${meta.name} done`, ...meta.errors.map((mode) => `${meta.name} ${mode.code}`)];
        });
        expect(unproven.filter((one) => !proven.has(one))).toStrictEqual([]);
    });

    test('testTheKeyPlansTheSignInsThatAreMissing: the key plans one step per provider not signed in, runs none, and refuses one nothing offers', async () => {
        // Given - a machine signed in to GitHub alone
        const e = accounts();
        const dev = newMachine('dev', e).answer('ada\n', 0, 'gh', 'api', 'user', '--jq', '.login');
        const context = given(background());

        // When - the key is planned for both providers, then for one nothing offers
        const steps = await e.keys[0].plan?.(context, dev, '["gh","npm"]');
        let refused = '';
        try {
            await e.keys[0].plan?.(context, dev, '["eas"]');
        } catch (error) {
            refused = error instanceof Error ? error.message : String(error);
        }

        // Then - one step signs it in to npm, none ran, and the provider nothing offers is refused
        expect(steps).toStrictEqual([
            writesUnknown(
                'sign dev in to npm',
                ['npm', 'login'],
                'the tool signed in to keeps its credentials where it chooses',
            ),
        ]);
        expect(dev.ran).not.toContain('npm login');
        expect(refused).toBe('no sign-in is offered under the name "eas"');
    });
});
