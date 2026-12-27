import { watchingTheHome } from '../__setup__/rules/proofs.ts';

describe('watching', () => {
    test('names the two proofs T-01 lets read the real home, and the list never grows', () => {
        // Given - the proofs T-01 leaves to read the real home, because the real home is what they prove
        const listed = Object.keys(watchingTheHome);

        // Then - they are the two it holds today: a line only leaves the list
        expect(listed).toStrictEqual([
            'apps/engine/__tests__/grounded.test.ts',
            'apps/engine/specs/whole/__setup__/apart.ts',
        ]);
    });
});
