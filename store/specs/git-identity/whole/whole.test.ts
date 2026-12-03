import { proves } from '@spwn/core/plugin/effecttest';
import { settled } from '@spwn/test/double';

import { effect } from '../../../plugins/git-identity/effect.ts';

describe('whole', () => {
    afterEach(settled);

    test('testTheIdentityIsSetThenTakenBackWhole', () => {
        // Given - the effect of the identity, on the fake systems that have git, from a fresh machine and from each ground a case of git lays

        // When - it is set to two identities and taken back
        const proved = proves(
            effect(),
            'Ada Lovelace <ada@example.com>',
            'Spwn <spwn@example.com>',
        );

        // Then - every system is as it was, a set stopped after any step is finished by the next, and every file changed is one the steps declare
        expect(proved).toBeUndefined();
    });
});
