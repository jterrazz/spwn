import { Effect } from '@spwn/core/plugin';
import { reads } from '@spwn/core/plugin/effecttest';
import { settled } from '@spwn/test/double';

import { effect } from '../../../plugins/git-identity/effect.ts';
import { last } from '../../__setup__/said.ts';

describe('after', () => {
    afterEach(settled);

    test('setting an identity again leaves one include', () => {
        // Given - the steps of two successive sets on the same machine
        const identity = effect();
        const twice = new Effect({
            name: identity.name,
            set: (value) => [
                ...(identity.set?.('First <first@example.com>') ?? []),
                ...(identity.set?.(value) ?? []),
            ],
            undo: identity.undo,
        });

        // When - both sets have run after the user's own keys
        const seen = Object.values(reads(twice, 'Second <second@example.com>', 'git/identified'));

        // Then - every machine reads the second identity through exactly one include
        expect(seen.length).toBeGreaterThan(0);
        expect(
            seen.map((programs) => {
                const git = programs.git ?? [];
                return [
                    git.filter(
                        (line) => line === 'includeif.gitdir:/.path=~/.config/git/spwn-identity',
                    ).length,
                    last(git, 'user.email'),
                ];
            }),
        ).toStrictEqual(seen.map(() => [1, 'second@example.com']));
    });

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
