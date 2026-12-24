import { treeAsWritten } from '../kept.ts';
import type { Node } from '../node.ts';
import { Reading } from '../reading.ts';
import { Document, label, list, object, required, string } from '../schema.ts';
import { tree } from '../tree.ts';

const encoder = new TextEncoder();

function wholeOf(raw: Uint8Array): Node | null {
    return tree(raw, new Reading({ file: 'row', head: 'kind', see: '' }));
}

// value: what a tree holds, its places left out.
function heldBy(node: Node | null | undefined): unknown {
    return node === null || node === undefined
        ? undefined
        : [node.form, node.text, node.keys.map(heldBy), node.items.map(heldBy)];
}

describe('kept', () => {
    test('a row a program wrote as JSON is the tree the reader of YAML makes of it', () => {
        // Given - every form a document holds, and texts YAML would read as something else outside quotes
        const values = [
            { kind: 'a', list: [], map: {}, nested: [{ deep: [[1], { x: null }] }] },
            { kind: 'numbers', of: [0, -1, 1.5, 1e21, 1e-7, 2 ** 53, 123_456_789_012] },
            {
                kind: 'words',
                of: [true, false, null, 'true', 'null', '~', '1', '<<', '', ' ', '0x1'],
            },
            { '<<': 'a key', '': 'none', 'a b: c': '- x', kind: '# no', yes: 'é 漢 😀 \u00A0' },
            {
                kind: 'escaped',
                of: [String.raw`"\/`, '\n\r\t\b\f\0\u001B', 'a\n  b', String.raw`C:\dir`, "it's"],
            },
        ];
        const rows = values.map((value) => encoder.encode(JSON.stringify(value)));

        // When - each is read both ways
        const kept = rows.map((raw) => heldBy(treeAsWritten(raw)));
        const whole = rows.map((raw) => heldBy(wholeOf(raw)));

        // Then - one tree is held, and none is missing
        expect(whole).not.toContain(undefined);
        expect(kept).toStrictEqual(whole);
    });

    test('a row that is not the JSON a program writes is left to the reader of YAML', () => {
        // Given - rows YAML reads by rules of its own, or refuses
        const rows = [
            'kind: a',
            '{"kind": "a"}',
            '{"kind":"a"}\n',
            '{"kind":"a","kind":"b"}',
            '{"kind":"a\u2028b"}',
            '{"kind":"a\u0085b"}',
            '{"kind":"a\u007Fb"}',
            String.raw`{"kind":"\ud800"}`,
            `{"${'k'.repeat(2000)}":1}`,
            `${'['.repeat(300)}${']'.repeat(300)}`,
            '',
        ].map((row) => encoder.encode(row));

        // When - each is offered to the short way, with one that is not UTF-8
        const kept = [...rows, new Uint8Array([0x22, 0xff, 0x22])].map(treeAsWritten);

        // Then - it answers none
        expect(kept.filter((one) => one !== undefined)).toStrictEqual([]);
    });

    test('a kept row that is refused is refused in the words and at the places of the whole reading', () => {
        // Given - a document, and rows it refuses, each written as JSON
        const words = required(list(string()), 'its words', label);
        const document = new Document({
            kind: 'note',
            root: object('a note', 'One note.', { words }),
        });
        const rows = [
            { kind: 'note' },
            { kind: 'other', words: [] },
            { kind: 'note', word: [], words: ['a', 1] },
        ].map((row) => encoder.encode(JSON.stringify(row)));

        // When - each is read as a kept row, and whole
        const kept = rows.map((raw) => {
            const [read, refusals] = document.kept('row', raw);
            return [read, refusals.sentences()];
        });
        const whole = rows.map((raw) => [undefined, document.parse('row', raw)[2].sentences()]);

        // Then - nothing is read, and the refusals are the ones of the whole reading
        expect(whole.map(([, said]) => said?.length ?? 0)).not.toContain(0);
        expect(kept).toStrictEqual(whole);
    });
});
