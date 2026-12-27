import { proves } from '@spwn/core/plugin/effecttest';
import { settled } from '@spwn/test/double';

import { effect } from '../../../machines/plugins/git-signing/effect.ts';

describe('whole', () => {
    afterEach(settled);

    test('testSigningIsSetThenTakenBackWhole', () => {
        // Given - the effect of signing, on the fake systems that have git, from a fresh machine and from each ground a case of git lays

        // When - it is set on and off and taken back
        const proved = proves(effect(), 'on', 'off');

        // Then - every system is as it was, a set stopped after any step is finished by the next, and every file changed is one the steps declare
        expect(proved).toBeUndefined();
    });
});
