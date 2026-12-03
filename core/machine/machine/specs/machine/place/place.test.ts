import { place } from '../../../composition.ts';

const deleting =
    '{"kind":"call","asks":{"kind":"name","input":"name"},"call":"machines.delete","label":"Delete","target":"lab","weight":"danger"}';

describe('place', () => {
    test.each([
        [
            'stopped',
            `[{"kind":"call","asks":{"kind":"none"},"call":"machines.start","label":"Start","target":"lab","weight":"primary"},${deleting}]`,
        ],
        [
            'running',
            `[{"kind":"call","asks":{"kind":"yes"},"call":"machines.stop","label":"Stop","target":"lab","weight":"plain"},${deleting}]`,
        ],
        ['starting', `[${deleting}]`],
    ])('testThePlaceOfAMachineOffersTheGesturesOfItsState: %s', (state, want) => {
        // Given - a machine read in that state
        const detail = { name: 'lab', pages: [], state };

        // When - its place is folded from what was read
        const document = place(detail);

        // Then - the gestures of its state, each asking what its declaration asks, and it says its name and state
        expect([JSON.stringify(document.actions), document.says]).toStrictEqual([
            want,
            `lab · ${state}`,
        ]);
    });
});
