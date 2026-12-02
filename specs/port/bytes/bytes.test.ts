import { differingBytes, differingOf } from '../__setup__/bytes.ts';

const memory = '.local/state/spwn-next/memory.db';

const listed = differingOf(`${memory} file 600 amendment 71 (a): one shape with a stamp\n`).listed;

describe('bytes', () => {
    test('a file both engines leave of the kind and mode listed is let through whatever its bytes, and no other difference', () => {
        // Given - the memory left by both with other bytes, beside another file the port alone left
        const found = [
            `the oracle left ${memory} file 600 07f5`,
            `the port left ${memory} file 600 ba5d`,
            'the port left .local/state/spwn-next/other file 600 aaaa',
        ];

        // Then - the memory is let through, the other file stays a difference
        expect(differingBytes(found, listed)).toStrictEqual([
            'the port left .local/state/spwn-next/other file 600 aaaa',
        ]);
    });

    test('a file listed that one engine leaves at another mode stays a difference, and its listing is stale', () => {
        // Given - the port's memory left at 0644
        const found = [
            `the oracle left ${memory} file 600 07f5`,
            `the port left ${memory} file 644 ba5d`,
        ];

        // Then - both lines stay, and the listing no longer holds
        expect(differingBytes(found, listed)).toStrictEqual([
            ...found,
            `bytes.txt lets ${memory} differ in its bytes, file 600, and the two engines no longer leave it so`,
        ]);
    });

    test('a file listed that both engines leave alike is stale', () => {
        // Given - no difference found
        const found: readonly string[] = [];

        // Then - the listing is named stale
        expect(differingBytes(found, listed)).toStrictEqual([
            `bytes.txt lets ${memory} differ in its bytes, file 600, and the two engines no longer leave it so`,
        ]);
    });

    test('bytes.txt is read whole: a path, a kind, a mode and the decision, or the line is refused', () => {
        // Given - a line with no decision named, and one whose mode is no octal
        const read = differingOf(`${memory} file 600 because\n${memory} file rw amendment 71\n`);

        // Then - both refused by their line, nothing listed
        expect([read.listed, read.refused]).toStrictEqual([
            [],
            [
                `bytes.txt:1: \`${memory} file 600 because\` is no \`<path> <kind> <mode> <amendment or DECISIONS ...>\``,
                `bytes.txt:2: \`${memory} file rw amendment 71\` is no \`<path> <kind> <mode> <amendment or DECISIONS ...>\``,
            ],
        ]);
    });
});
