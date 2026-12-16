import { Effect, writes } from '@spwn/core/plugin';
import { reads } from '@spwn/core/plugin/effecttest';
import { settled } from '@spwn/test/double';

import { effect } from '../../../plugins/git-identity/effect.ts';
import { last } from '../../__setup__/said.ts';

function resetAfterOtherPaths(): void {
    const identity = effect();
    const key = 'includeIf.gitdir:/.path';
    const twice = new Effect({
        name: identity.name,
        set: (value) => [
            ...(identity.set?.('First <first@example.com>') ?? []),
            writes(
                'write another email',
                ['git', 'config', '--file', 'other', 'user.email', 'other@example.com'],
                'other',
            ),
            writes(
                'include another identity',
                ['git', 'config', '--global', '--add', key, '~/other'],
                '.gitconfig',
            ),
            writes(
                'include a later path',
                ['git', 'config', '--global', '--add', key, '~/later'],
                '.gitconfig',
            ),
            ...(identity.set?.(value) ?? []),
        ],
        undo: identity.undo,
    });
    const seen = Object.values(reads(twice, 'Second <second@example.com>', 'git/identified'));
    const prefix = 'includeif.gitdir:/.path=';
    expect(seen.length).toBeGreaterThan(0);
    expect(
        seen.map(({ git = [] }) => [
            git.filter((line) => line.startsWith(prefix)).map((line) => line.slice(prefix.length)),
            last(git, 'user.email'),
        ]),
    ).toStrictEqual(
        seen.map(() => [
            ['~/other', '~/later', '~/.config/git/spwn-identity'],
            'second@example.com',
        ]),
    );
}

describe('after', () => {
    afterEach(settled);

    test('a reset keeps other paths in order and the Spwn email wins', resetAfterOtherPaths);

    test('testTheIdentitySpwnWritesIsReadAfterTheUsersOwnKeys', () => {
        // Given - a ground where git includes a file of the user's own and the user has an identity of his own

        // When - the identity is set on each system that has git
        const read = Object.entries(
            reads(effect(), 'Ada Lovelace <ada@example.com>', 'git/identified'),
        );

        // Then - at least one system ran it, and on each git writes commits by the identity Spwn set
        expect(read.length).toBeGreaterThan(0);
        expect(
            read.map(([, programs]) => [
                last(programs.git ?? [], 'user.name'),
                last(programs.git ?? [], 'user.email'),
            ]),
        ).toStrictEqual(read.map(() => ['Ada Lovelace', 'ada@example.com']));
    });
});
