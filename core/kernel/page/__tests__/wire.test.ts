import { describe as described } from '../../schema/schema.ts';
import type { Shape } from '../../schema/schema.ts';
import { kinds } from '../block.ts';
import { documentWire } from '../page.ts';

function fieldOf(shape: Shape, key: string): Shape {
    const found = shape.fields.find((one) => one.key === key);
    if (found === undefined) {
        throw new Error(`no field ${key}`);
    }
    return found.shape;
}

function keysOf(shape: Shape): readonly string[] {
    return shape.fields.map((one) => one.key);
}

describe('wire', () => {
    test('testTheWireOfADocumentNamesEveryKindOfItsClosedLists', () => {
        // Given - the description of the document of a page, as two builds compare it
        const shape = described(documentWire);

        // When - the blocks, the actions and what a card holds are read from it
        const blocks = fieldOf(shape, 'blocks').of;
        const actions = fieldOf(shape, 'actions').of;
        const cards = blocks === null ? undefined : fieldOf(fieldOf(blocks, 'cards'), 'cards').of;
        const preview =
            cards === null || cards === undefined ? undefined : fieldOf(cards, 'preview');

        // Then - every kind is a variant of its list, each written with its kind, and a document keeps its keys
        expect(keysOf(shape)).toStrictEqual([
            'actions',
            'blocks',
            'none',
            'says',
            'scope',
            'span',
            'tabs',
        ]);
        expect(blocks === null ? [] : keysOf(blocks)).toStrictEqual([...kinds].toSorted());
        expect(actions === null ? [] : keysOf(actions)).toStrictEqual(['call', 'open']);
        expect(preview === undefined ? [] : keysOf(preview)).toStrictEqual([
            'colours',
            'marks',
            'rest',
            'screen',
            'series',
            'sketch',
        ]);
    });

    test('testABlockHeldInsideItselfIsDescribedOnceThenAgain', () => {
        // Given - the description of a split, whose blocks are blocks
        const shape = described(documentWire);
        const blocks = fieldOf(shape, 'blocks').of;
        const split = blocks === null ? undefined : fieldOf(blocks, 'split');

        // When - what its main holds is read
        const inner = split === undefined ? undefined : fieldOf(split, 'main').of;
        const again = inner === null || inner === undefined ? undefined : fieldOf(inner, 'split');

        // Then - the second split is no description but a mark that says it is the first again
        expect(again?.fields).toStrictEqual([]);
        expect(again?.limits.map((one) => [one.rule, one.pattern])).toStrictEqual([
            ['again', 'Split'],
        ]);
    });
});
