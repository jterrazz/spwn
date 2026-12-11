import { clearedStore, unnamed } from '../../../composition.ts';

const encoder = new TextEncoder();

// value: a clear as the store keeps it, of a need read at that Mac on that machine.
function clearOf(from: string, machine: string): Uint8Array {
    return encoder.encode(
        JSON.stringify({
            kind: 'clearance',
            says: 'it is down',
            from,
            machine,
            check: 'example.check',
        }),
    );
}

describe('forgotten', () => {
    test("a machine deleted loses every clear of a need this Mac read of it, and no other: another machine's, another Mac's, one unread", () => {
        // Given - clears of needs this Mac read on dev, on lab and on dev-2, one another Mac read on its own dev, and none
        const rows = [
            clearOf('This Mac', 'dev'),
            clearOf('This Mac', 'lab'),
            clearOf('This Mac', 'dev-2'),
            clearOf('studio-mac', 'dev'),
            encoder.encode('not a document'),
        ];

        // When - dev's id is forgotten from each
        const forgotten = rows.map((document) => unnamed.row('a1b2c3d4', document, 'dev'));

        // Then - this Mac's clear of dev is deleted, every other row is left as it is
        expect([unnamed.store, forgotten]).toStrictEqual([
            clearedStore.name,
            [null, undefined, undefined, undefined, undefined],
        ]);
    });
});
