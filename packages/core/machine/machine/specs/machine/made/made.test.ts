import { document, written } from '../../../internal/infrastructure/own/record.ts';
import type { Record } from '../../../internal/infrastructure/own/record.ts';

const lab: Record = {
    id: 'lab',
    image: 'base',
    made: '2026-12-31T00:00:00Z',
    name: 'lab',
    system: 'linux',
};

describe('made', () => {
    test('the record of a machine keeps the machine that made it each time it is written, and says none for its owner', () => {
        // Given - a machine its owner made, and one that `dev` made
        const both: readonly Record[] = [lab, { ...lab, by: 'dev@20261207T145131Z' }];

        // When - each is written, read, and written again
        const read = both.map((one) => {
            const [first] = document.parse('lab', written(one));
            const [again] = document.parse('lab', written(first ?? lab));
            return again?.by;
        });

        // Then - the one keeps none, the other `dev`
        expect(read).toStrictEqual([undefined, 'dev@20261207T145131Z']);
    });
});
