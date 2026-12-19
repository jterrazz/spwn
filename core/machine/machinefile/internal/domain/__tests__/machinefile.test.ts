import { ordered } from '../machinefile.ts';

function refusal(read: () => unknown): string {
    try {
        read();
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('machinefile', () => {
    test('testAFileIsPlannedWholeOrNotAtAll: the keys it declares in the order of their names, or the key nothing owns', () => {
        // Given - a file of two owned keys, and a file with a key nothing owns
        // When - each is ordered against what the program owns
        const keys = ordered(['wall', 'door'], ['door', 'wall', 'roof']);
        const refused = refusal(() => ordered(['wall', 'moat'], ['wall']));

        // Then - the first is planned in the order of the names, the second refused by that key
        expect([keys, refused]).toStrictEqual([['door', 'wall'], 'machinefile.unknown-key: moat']);
    });
});
