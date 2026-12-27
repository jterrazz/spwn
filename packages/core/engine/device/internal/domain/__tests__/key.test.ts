import { same } from '../key.ts';
import { Counting } from './__setup__/counting.ts';

describe('key', () => {
    test('two fingerprints are compared by the cipher, whatever they hold', () => {
        // Given - a cipher that counts
        const counting = new Counting();

        // When - two equal fingerprints, then two that differ at their first byte, are compared
        const equal = same(counting.cipher, 'SHA256:abc', 'SHA256:abc');
        const differ = same(counting.cipher, 'SHA256:abc', 'TSHA256:abc');

        // Then - each went through the cipher's one comparison
        expect([equal, differ, counting.compared]).toStrictEqual([true, false, 2]);
    });
});
