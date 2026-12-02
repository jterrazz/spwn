import { inProcess } from '../process.ts';
import { cases } from './__setup__/gatewaytest.ts';

describe('process', () => {
    test.each(cases)('testTheShelfInMemoryKeepsTheContractOfAShelf: %s', async (_, check) => {
        // Given - a shelf in memory of its own, empty, handed the case
        const seen = await check(inProcess());

        // Then - it saw what every shelf sees
        expect(seen.got).toStrictEqual(seen.want);
    });
});
