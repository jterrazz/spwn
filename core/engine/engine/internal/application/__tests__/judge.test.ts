import { api } from '../../../../../extension/display.ts';
import { judge } from '../judge.ts';

// value: what the judge answers a face that says it speaks `speaks`, or the words it refuses it with.
function judged(speaks: string): string {
    try {
        return JSON.stringify(judge({ api: speaks }));
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

// value: the verdict told a face newer than the engine, which speaks `speaks`.
function newer(speaks: string): string {
    return JSON.stringify({
        compatible: false,
        says: `The engine speaks extension API ${String(api)}, older than the ${speaks} this app speaks. Nothing is read until they match: update Spwn.`,
    });
}

describe('judge', () => {
    test('a face past 2^53 is told the engine is older, exactly, and one below zero or past 64 bits is refused', () => {
        // Given - numbers the oracle reads as whole numbers of 64 bits, and two it refuses

        // When - a face speaks 2^53 + 1, 2^63 - 1, -1 and 2^63
        const told = ['9007199254740993', '9223372036854775807', '-1', '9223372036854775808'].map(
            (speaks) => judged(speaks),
        );

        // Then - the first two are newer than the engine, each named as said; the last two are no API
        expect([
            told[0],
            told[1],
            told[2]?.startsWith('engine.bad-api: -1'),
            told[3]?.startsWith('engine.bad-api: 9223372036854775808'),
        ]).toStrictEqual([newer('9007199254740993'), newer('9223372036854775807'), true, true]);
    });
});
