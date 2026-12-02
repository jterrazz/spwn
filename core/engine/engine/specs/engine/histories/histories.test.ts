import { heldHistories, historiesSuite, keptRightly } from '../../../__setup__/histories.ts';

describe('histories', () => {
    test('testTheFakeKeepsHistories', async () => {
        // Given - a fake that holds histories in memory, opened anew for each case

        // When - the suite every adapter of Histories passes reads it
        const read = await historiesSuite(heldHistories);

        // Then - it holds nothing at first, each machine apart in order, and forgets the oldest past what it keeps
        expect(read).toStrictEqual(keptRightly);
    });
});
