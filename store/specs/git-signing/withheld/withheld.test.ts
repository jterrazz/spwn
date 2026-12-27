import { withholds } from '@spwn/core/plugin/effecttest';

import { effect } from '../../../machines/plugins/git-signing/effect.ts';

describe('withheld', () => {
    test('testNoSecretCrossesTheOutputsOfSigning', () => {
        // Given - the effect of signing and the two values it takes

        // When - the promise of the screen is held at its outputs
        const held = withholds(effect(), 'on', 'off');

        // Then - no secret it is handed crosses its refusal, and no step of a value nor of its undo names, reads or copies a private key
        expect(held).toBeUndefined();
    });
});
