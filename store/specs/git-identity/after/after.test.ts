import { writes } from '@spwn/core/plugin';

import { effect } from '../../../machines/plugins/git-identity/effect.ts';
import { forgetHomes, homeOf } from '../__setup__/real.ts';

const key = 'includeIf.gitdir:/.path';

function including(path: string) {
    return writes(
        `include ${path}`,
        ['git', 'config', '--global', '--add', key, path],
        '.gitconfig',
    );
}

describe('after', () => {
    afterEach(forgetHomes);

    test('a reset keeps other paths in order and the Spwn email wins', () => {
        // Given - an identity set, then two includes of the owner's after it
        const home = homeOf({ other: '[user]\n\temail = other@example.com\n' });
        home.run(effect().set?.('First <first@example.com>') ?? []);
        home.run([including('~/other'), including('~/later')]);

        // When - another identity is set
        home.run(effect().set?.('Second <second@example.com>') ?? []);

        // Then - his includes stay in order, and git reads the identity last
        const paths = (home.files()['.gitconfig'] ?? '').match(/path = .*/gu);
        expect([paths, home.git('user.email')]).toStrictEqual([
            ['path = ~/other', 'path = ~/later', 'path = ~/.config/git/spwn-identity'],
            'second@example.com',
        ]);
    });

    test('testTheIdentitySpwnWritesIsReadAfterTheUsersOwnKeys', () => {
        // Given - a home whose git has an identity of the user's own, and an include of his
        const home = homeOf({
            '.gitconfig': '[user]\n\tname = His\n[include]\n\tpath = ~/work\n',
            work: '[user]\n\temail = work@example.com\n',
        });

        // When - the identity is set
        home.run(effect().set?.('Ada Lovelace <ada@example.com>') ?? []);

        // Then - git writes commits by it
        expect([home.git('user.name'), home.git('user.email')]).toStrictEqual([
            'Ada Lovelace',
            'ada@example.com',
        ]);
    });

    test('a name and an address are read back whole, are in no word, and one cut on its way writes nothing', () => {
        // Given - a name that holds what a configuration of git reads otherwise
        const name = String.raw`A"da \ #; O'Neil $HOME`;
        const home = homeOf();
        const steps =
            effect().set?.(String.raw`"A\"da \\ #; O'Neil $HOME" <ada@example.com>`) ?? [];
        const cut = steps.map((step) => step.handed('[user]\n'));

        // When - its text is cut, then handed whole
        const short = home.run(cut);
        const nothing = home.files()['.config/git/spwn-identity'];
        home.run(steps);

        // Then - the cut one failed and wrote nothing, the whole one is read as it was given
        const words = steps.flatMap((step) => step.run()).join(' ');
        expect([short[1] !== 0, nothing]).toStrictEqual([true, undefined]);
        expect([home.git('user.name'), home.git('user.email')]).toStrictEqual([
            name,
            'ada@example.com',
        ]);
        expect([words.includes('Neil'), words.includes('ada@')]).toStrictEqual([false, false]);
    });
});
