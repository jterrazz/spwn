import { document } from '../../../__tests__/documenttest/decode.ts';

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

// value: a leaf of each kind written as another: a text as a number, a word of a list as a yes or no, a number as a
// text, a yes or no as a text.
const leaves: readonly (readonly [raw: string, want: string])[] = [
    ['{"says":1}', 'document.says: json: a number is written where string is held'],
    [
        '{"says":"It.","blocks":[{"kind":"table","rows":[[{"kind":"badge","text":"up","tone":true}]]}]}',
        'document.blocks[0].table.rows[0][0].badge.tone: json: a yes or no is written where Tone is held',
    ],
    [
        '{"says":"It.","blocks":[{"kind":"table","rows":[[{"kind":"duration","seconds":"1"}]]}]}',
        'document.blocks[0].table.rows[0][0].duration.seconds: json: a text is written where number is held',
    ],
    [
        '{"says":"It.","blocks":[{"kind":"table","rows":[[{"kind":"text","quiet":"yes","text":"a"}]]}]}',
        'document.blocks[0].table.rows[0][0].text.quiet: json: a text is written where boolean is held',
    ],
];

describe('refused', () => {
    test('testWhatTheKernelHasNoPlaceForIsRefused', () => {
        // Given - a key of no field, a kind of no list, and a value of no kind

        // When - each is read
        const got = cases.map((one) => refusal(one[0]));

        // Then - each is refused, saying where and why
        expect(got).toStrictEqual(cases.map((one) => one[1]));
    });

    test('a text, a word of a list, a number or a yes or no written as another kind is refused', () => {
        // Given - a leaf of each kind written as another

        // When - each is read
        const got = leaves.map((one) => refusal(one[0]));

        // Then - each is refused, saying where, what is written and what its place holds
        expect(got).toStrictEqual(leaves.map((one) => one[1]));
    });
});
