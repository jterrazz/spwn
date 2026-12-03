import { accounts } from '@spwn/extensions/accounts';
import { background, given, settled } from '@spwn/core/engine/extensiontest';

import { everything, planted } from './__setup__/planted.ts';

// value: each kind of account the store offers a sign-in to, with where its program keeps its token in the home, the
// line that keeps it there, and a recognisable secret of each shape its service has issued: its prefixed token, a
// classic one of 40 hex digits, a UUID, and a bare run of 32 hex digits. What a story plants.
const kinds = [
    {
        keeps: '.config/gh/hosts.yml',
        label: 'GitHub',
        line: (token: string): string =>
            `github.com:\n    users:\n        ada:\n            oauth_token: ${token}\n    git_protocol: https\n    oauth_token: ${token}\n    user: ada\n`,
        provider: 'gh',
        tokens: [
            'gho_PLANTED-SECRET-of-the-gh-story-7f3a9c',
            '7f3a9c0e8d7b6a4f3e2d1c0b9a8f7e6d5c7f3a9c',
            '7f3a9c00-1111-4222-8333-7f3a9c7f3a9c',
            '7f3a9cdeadbeef00112233445566778f',
        ],
    },
    {
        keeps: '.npmrc',
        label: 'npm',
        line: (token: string): string => `//registry.npmjs.org/:_authToken=${token}\n`,
        provider: 'npm',
        tokens: [
            'npm_PLANTED-SECRET-of-the-npm-story-7f3a9c',
            '7f3a9c1e8d7b6a4f3e2d1c0b9a8f7e6d5c7f3a9c',
            '7f3a9c11-2222-4333-8444-7f3a9c7f3a9c',
            '7f3a9cfeedface00112233445566778f',
        ],
    },
] as const;

type Listed = {
    readonly machine: string;
    readonly signins: readonly { readonly provider: string; readonly state: string; readonly who: string }[];
};

function first(tokens: readonly string[]): string {
    return tokens[0] ?? '';
}

describe('secrets', () => {
    afterEach(settled);

    test('testATokenOfEachKindOfAccountAppearsNowhere: a planted token reaches no answer, page, finding, plan or command line', async () => {
        // Given - for each kind of account, each shape of token, taken by its service, refused by it, or printed by it
        // in the place of an account, planted in the file its program keeps it in, on a machine of each system
        const leaks: string[] = [];
        for (const kind of kinds) {
            for (const token of kind.tokens) {
                for (const account of ['ada', '', token]) {
                    for (const dev of planted(kind.keeps, kind.line(token), token, account)) {
                        // When - everything the machine answers is gathered
                        const said = await everything(dev);
                        if (said.includes(token) || said.includes('PLANTED') || said.includes('7f3a9c')) {
                            leaks.push(`${kind.provider}, ${token} as ${JSON.stringify(account)}:\n${said}`);
                        }
                    }
                }
            }
        }

        // Then - no secret reached any of it
        expect(leaks).toStrictEqual([]);
    });

    test('testEachKindOfAccountSaysWhoIsSignedInAndWhetherItStillWorks: a token taken signs in as its account, one refused has expired, one printed withholds it', async () => {
        // Given - for each kind of account, its token taken as an address, refused, or printed as its own account
        const got: (readonly string[])[] = [];
        const want: (readonly string[])[] = [];
        for (const kind of kinds) {
            const token = first(kind.tokens);
            for (const [account, state, who] of [
                ['ada@example.com', 'signed-in', 'a…@example.com'],
                ['', 'expired', ''],
                [token, 'signed-in', ''],
            ] as const) {
                for (const dev of planted(kind.keeps, kind.line(token), token, account)) {
                    // When - the sign-ins of the machine are listed
                    const [exit, answered] = await dev.command('accounts', 'list', '--on', 'dev');
                    const listed = JSON.parse(answered) as Listed;
                    for (const one of listed.signins) {
                        got.push([String(exit), listed.machine, one.provider, one.state, one.who]);
                        want.push(
                            one.provider === kind.provider
                                ? ['0', 'dev', one.provider, state, who]
                                : ['0', 'dev', one.provider, 'signed-out', ''],
                        );
                    }
                }
            }
        }

        // Then - each says who is signed in, and whether it still works
        expect(got).toStrictEqual(want);
        expect(got.length).toBeGreaterThan(0);
    });

    test('testThePageDrawsTheMachineAsTheCoreDrawsIt: the machine of a sign-in is drawn as every machine is, never as a Mac', async () => {
        // Given - a machine of each system signed in to GitHub
        const [kind] = kinds;
        const token = first(kind.tokens);
        const drawn: string[] = [];
        for (const dev of planted(kind.keeps, kind.line(token), token, 'ada')) {
            // When - its sign-ins are listed and drawn on the page
            const [, answered] = await dev.command('accounts', 'list', '--on', 'dev');
            drawn.push(JSON.stringify(accounts().pages[0].blocks(answered)));
        }

        // Then - the machine is drawn with the core's mark, and never as a Mac
        const machine = '{"kind":"named","label":"dev","mark":"machine","nested":false}';
        expect(drawn.map((one) => [one.includes(machine), one.includes('"mark":"mac"')])).toStrictEqual(
            drawn.map(() => [true, false]),
        );
        expect(drawn).toHaveLength(2);
    });

    test('testTheCheckFindsASignInThatExpired: a sign-in that no longer works is a finding with its repair, on each system', async () => {
        // Given - for each kind of account, a token its service refuses, on a machine of each system
        const found = [];
        const want = [];
        for (const kind of kinds) {
            for (const old of planted(
                kind.keeps,
                kind.line('a-token-its-service-refuses'),
                'a-token-its-service-refuses',
                '',
            )) {
                // When - the check reads the machine
                found.push(await accounts().checks[0].read(given(background()), old));
                want.push([
                    {
                        repair: `run \`accounts sign-in dev ${kind.provider}\``,
                        says: `the sign-in to ${kind.label} has expired`,
                    },
                ]);
            }
        }

        // Then - each finds the one sign-in that expired, and the other provider signed out is none
        expect(found).toStrictEqual(want);
    });
});
