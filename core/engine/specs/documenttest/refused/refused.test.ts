import { document } from '../__setup__/decode.ts';

function refusal(raw: string): string {
    try {
        document(raw);
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

const cases: readonly (readonly [raw: string, want: string])[] = [
    [
        '{"says":"It.","blocks":[{"kind":"table","titel":"Jobs"}]}',
        'document.blocks[0].table: the kernel has no place for [titel]',
    ],
    [
        '{"says":"It.","blocks":[{"kind":"chart"}]}',
        'document.blocks[0]: the kind "chart" is none of page.Block',
    ],
    ['{"says":"It.","actions":[{"label":"Go"}]}', 'document.actions[0]: says no kind'],
];

describe('refused', () => {
    test('testWhatTheKernelHasNoPlaceForIsRefused', () => {
        // Given - a key of no field, a kind of no list, and a value of no kind

        // When - each is read
        const got = cases.map((one) => refusal(one[0]));

        // Then - each is refused, saying where and why
        expect(got).toStrictEqual(cases.map((one) => one[1]));
    });
});
