import { effect } from '../../../machines/plugins/authorized-key/effect.ts';
import { pub } from '../__setup__/keys.ts';

describe('held', () => {
    test('testTheBlockHoldsTheKeyItWasGiven', () => {
        // Given - one public key with its comment, handed with spaces around it
        const key = `${pub('ssh-ed25519')} owner@mac`;

        // When - the effect answers its blocks
        const blocks = effect().blocks?.(`  ${key} `);

        // Then - one block holds the key in the user's authorized_keys, closed to others, and it is sound
        expect(blocks).toHaveLength(1);
        expect([blocks?.[0]?.file, blocks?.[0]?.mode, blocks?.[0]?.comment]).toStrictEqual([
            '.ssh/authorized_keys',
            0o600,
            '#',
        ]);
        expect(blocks?.[0]?.lines).toStrictEqual([key]);
        expect(blocks?.[0]?.sound()).toBeUndefined();
    });
});
