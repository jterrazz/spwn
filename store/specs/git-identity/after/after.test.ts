import { reads } from '@spwn/core/plugin/effecttest';
import { settled } from '@spwn/test/double';

import { effect } from '../../../plugins/git-identity/effect.ts';
import { last } from '../../__setup__/said.ts';

describe('after', () => {
    afterEach(settled);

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
