import type { Machine } from '@spwn/core/engine/extensiontest';
import { settled } from '@spwn/core/engine/extensiontest/systems';
import { strict } from '@spwn/core/extension';
import { accounts } from '@spwn/extensions/accounts';

import { drawn, everything, findings, planted } from '../../../__tests__/accounts/planted.ts';
import { signIns } from '../../../contract/signins.ts';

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

type Kind = (typeof kinds)[number];

// value: one planting: the kind, the token, the account its service takes it as (none: refused), and the machines of
// each system that hold it.
type Planting = {
    readonly kind: Kind;
    readonly token: string;
    readonly account: string;
    readonly machines: readonly Machine[];
};

function plant(kind: Kind, token: string, account: string): Planting {
    return {
        account,
        kind,
        machines: planted(kind.keeps, kind.line(token), token, account),
        token,
    };
}

// value: for each kind, each shape of token, taken by its service, refused by it, or printed in the place of an
// account.
function everyPlanting(): readonly Planting[] {
    return kinds.flatMap((kind) =>
        kind.tokens.flatMap((token) =>
            ['ada', '', token].map((account) => plant(kind, token, account)),
        ),
    );
}

function leaked(said: string, token: string): boolean {
    return said.includes(token) || said.includes('PLANTED') || said.includes('7f3a9c');
}

// value: the state and the account each kind's first token is listed with, taken as an address, refused, or printed
// as its own account.
function signings(kind: Kind): readonly (readonly [Planting, string, string])[] {
    const token = kind.tokens[0];
    return [
        [plant(kind, token, 'ada@example.com'), 'signed-in', 'a…@example.com'],
        [plant(kind, token, ''), 'expired', ''],
        [plant(kind, token, token), 'signed-in', ''],
    ];
}

async function listedOn(
    dev: Machine,
): Promise<readonly (readonly [string, string, string, string])[]> {
    const [exit, answered] = await dev.command('accounts', 'list', '--on', 'dev');
    const listed = strict(answered, signIns);
    return listed.signins.map((one) => [
        `${String(exit)} ${listed.machine}`,
        one.provider,
        one.state,
        one.who,
    ]);
}

describe('secrets', () => {
    afterEach(settled);

    test('testATokenOfEachKindOfAccountAppearsNowhere: a planted token reaches no answer, page, finding, plan or command line', async () => {
        // Given - each shape of token of each kind, taken, refused or printed, on a machine of each system
        const plantings = everyPlanting();

        // When - everything each machine answers is gathered
        const leaks: string[] = [];
        for (const { account, kind, machines, token } of plantings) {
            for (const dev of machines) {
                const said = await everything(dev);
                if (leaked(said, token)) {
                    leaks.push(
                        `${kind.provider}, ${token} as ${JSON.stringify(account)}:\n${said}`,
                    );
                }
            }
        }

        // Then - no secret reached any of it
        expect(leaks).toStrictEqual([]);
    });

    test('testEachKindOfAccountSaysWhoIsSignedInAndWhetherItStillWorks: a token taken signs in as its account, one refused has expired, one printed withholds it', async () => {
        // Given - for each kind, its token taken as an address, refused, or printed as its own account
        const cases = kinds.flatMap((kind) => signings(kind));

        // When - the sign-ins of each machine are listed
        const got: (readonly string[])[] = [];
        const want: (readonly string[])[] = [];
        for (const [planting, state, who] of cases) {
            for (const dev of planting.machines) {
                for (const row of await listedOn(dev)) {
                    const own = row[1] === planting.kind.provider;
                    got.push(row);
                    want.push(['0 dev', row[1], own ? state : 'signed-out', own ? who : '']);
                }
            }
        }

        // Then - each says who is signed in, and whether it still works
        expect([got, got.length > 0]).toStrictEqual([want, true]);
    });

    test('the page is called Accounts in the tree, and its table keeps the name Sign-ins', async () => {
        // Given - the extension of the accounts, and a machine signed in to GitHub
        const [kind] = kinds;
        const { machines } = plant(kind, kind.tokens[0], 'ada');
        const [dev] = machines;
        const [, answered] = (await dev?.command('accounts', 'list', '--on', 'dev')) ?? [0, '[]'];

        // When - its page is read
        const [page] = accounts().pages ?? [];
        const says = '"says":"Who is signed in on each machine, and what the vault granted"';

        // Then - the tree names it Accounts, its head says who is signed in and what the vault granted, its table is Sign-ins
        expect([
            page?.title,
            drawn(answered).includes(says),
            drawn(answered).includes('"title":"Sign-ins"'),
        ]).toStrictEqual(['Accounts', true, true]);
    });

    test('testThePageDrawsTheMachineAsTheCoreDrawsIt: the machine of a sign-in is drawn as every machine is, never as a Mac', async () => {
        // Given - a machine of each system signed in to GitHub
        const [kind] = kinds;
        const { machines } = plant(kind, kind.tokens[0], 'ada');

        // When - its sign-ins are listed and drawn on the page
        const pages: string[] = [];
        for (const dev of machines) {
            const [, answered] = await dev.command('accounts', 'list', '--on', 'dev');
            pages.push(drawn(answered));
        }

        // Then - the machine is drawn with the core's mark, and never as a Mac
        const machine = '{"kind":"named","label":"dev","mark":"machine","nested":false}';
        expect(
            pages.map((one) => [one.includes(machine), one.includes('"mark":"mac"')]),
        ).toStrictEqual([
            [true, false],
            [true, false],
        ]);
    });

    test('testTheCheckFindsASignInThatExpired: a sign-in that no longer works is a finding with its repair, on each system', async () => {
        // Given - for each kind of account, a token its service refuses, on a machine of each system
        const refusedToken = 'a-token-its-service-refuses';
        const plantings = kinds.map((kind) => plant(kind, refusedToken, ''));

        // When - the check reads each machine
        const found = [];
        const want = [];
        for (const { kind, machines } of plantings) {
            for (const old of machines) {
                found.push(await findings(old));
                const repair = `run \`spwn-next accounts sign-in ${kind.provider} --on dev\``;
                want.push([{ repair, says: `the sign-in to ${kind.label} has expired` }]);
            }
        }

        // Then - each finds the one sign-in that expired, and the other provider signed out is none
        expect(found).toStrictEqual(want);
    });
});
