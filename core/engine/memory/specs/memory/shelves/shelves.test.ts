import { cases } from '../../../../../kernel/record/__tests__/__setup__/gatewaytest.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { held, ours } from '../../../internal/infrastructure/sqlite/__tests__/__setup__/held.ts';
import { open } from '../../../internal/infrastructure/sqlite/sqlite.ts';

describe('shelves', () => {
    // invariant: every shelf the program can be handed passes the cases of the contract alike, so a brick proved on
    // the shelf in memory is proved on the memory: each case sees the same on both.
    test.each(cases)('testTheShelfInMemoryKeepsTheContractOfAShelf: %s', async (_, check) => {
        // Given - the shelf in memory and the memory's own, each fresh
        const shelf = await open(held().place, ours);

        // When - each is handed the case
        const seen = [await check(inProcess()), await check(shelf)];
        await shelf.close();

        // Then - both saw what every shelf sees
        expect(seen.map((one) => one.got)).toStrictEqual(seen.map((one) => one.want));
    });
});
