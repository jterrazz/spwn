import { come, diff, drawn, gone, reversed, same, table } from '../diff.ts';
import type { Line } from '../diff.ts';

// value: every text of at most four lines, each line `a` or `b`, the empty text first.
function every(): readonly string[] {
    const texts = [''];
    let grown = [''];
    for (let size = 0; size < 4; size += 1) {
        grown = grown.flatMap((text) =>
            ['a', 'b'].map((line) => (text === '' ? line : `${text}\n${line}`)),
        );
        texts.push(...grown);
    }
    return texts;
}

// value: every pair of those texts, as a case of the proofs below.
function pairs(): readonly (readonly [string, string])[] {
    return every().flatMap((from) => every().map((to) => [from, to] as const));
}

function sides(script: readonly Line[]): readonly [string, string] {
    return [
        script
            .filter((line) => line.op !== come)
            .map((line) => line.text)
            .join('\n'),
        script
            .filter((line) => line.op !== gone)
            .map((line) => line.text)
            .join('\n'),
    ];
}

function kept(script: readonly Line[]): number {
    return script.filter((line) => line.op === same).length;
}

function split(text: string): readonly string[] {
    return text === '' ? [] : text.split('\n');
}

function goneFirst(script: readonly Line[]): boolean {
    return script.every(
        (line, at) => at === 0 || !(script[at - 1]?.op === come && line.op === gone),
    );
}

describe('diff', () => {
    test('testADiffDrawsWhatIsGoneBeforeWhatComes: a changed line is drawn gone, then come', () => {
        // Given - two texts that differ by one line changed and one added
        const from = 'a\nb\nc\n';

        // When - their diff is drawn
        const got = drawn(diff(from, 'a\nB\nc\nd\n'));

        // Then - the line gone comes before the line that replaces it
        expect(got).toBe(' a\n-b\n+B\n c\n+d\n');
    });

    test('testTheScriptIsAsShortAsTheFullTablesOnEveryInput: every pair of small texts keeps as many lines as the full table', () => {
        // Given - every pair of texts of at most four lines
        const all = pairs();

        // When - each is diffed, and diffed by the full table
        const wrong = all.filter(([from, to]) => {
            const script = diff(from, to);
            const [a, b] = sides(script);
            return kept(script) !== kept(table(split(from), split(to))) || a !== from || b !== to;
        });

        // Then - none keeps fewer lines or fails to turn one text into the other
        expect(wrong).toStrictEqual([]);
    });

    test('testAOneLineEditOfALongFileCostsNoTable: the lines both open and end with never enter the table', () => {
        // Given - a long file with one line in its middle changed
        const long = 'line\n'.repeat(50_000);

        // When - the two are diffed
        const script = diff(`${long}old\n${long}`, `${long}new\n${long}`);

        // Then - the edit is drawn alone in its place
        expect([script.length, script[50_000], script[50_001]]).toStrictEqual([
            100_002,
            { op: gone, text: 'old' },
            { op: come, text: 'new' },
        ]);
    });

    test('testAReversedDiffIsTheDiffDrawnTheOtherWay: it turns the second text into the first, its lines gone first', () => {
        // Given - every pair of texts of at most four lines
        const all = pairs();

        // When - each diff is reversed
        const wrong = all.filter(([from, to]) => {
            const turned = reversed(diff(from, to));
            const [a, b] = sides(turned);
            return a !== to || b !== from || !goneFirst(turned);
        });

        // Then - each reversed diff turns the second text into the first
        expect(wrong).toStrictEqual([]);
    });
});
