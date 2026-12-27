import {
    arm,
    bool,
    defaulted,
    Document,
    effect,
    enumOf,
    exactlyOne,
    label,
    list,
    nonEmpty,
    object,
    optional,
    required,
    string,
} from '../../schema/schema.ts';
import { keys, table } from '../generator.ts';

const fuel = exactlyOne('fuel', 'burns one thing, `oil` or a `wick`');
const named = string(nonEmpty());
const glass = object('a glass', 'What shades it.', {
    tint: required(enumOf({ says: 'smoked', value: 'smoke' }), 'Its tint.', label),
});
const lamp = object('a lamp', 'What lights a room.', {
    lit: defaulted(bool(), false, 'Whether it is lit.', effect),
    name: required(named, 'Its name.', label),
    oil: arm(fuel, string(), 'The oil it burns.', effect),
    wick: arm(fuel, string(), 'The wick it burns.', effect),
    glasses: optional(list(glass), 'Its glasses.', label),
});
const lamps = new Document({
    address: 'docs/lamps.md',
    kind: 'lamp',
    root: lamp,
});

describe('keys', () => {
    test('testATableIsAsWideAsItsWidestCell', () => {
        // Given - a head and one row, the second column wider in its head
        const written = table(['A', 'Holds'], [['`x`', 'text']]);

        // Then - each column is as wide as its widest cell, three at least
        expect(written).toBe('| A   | Holds |\n| --- | ----- |\n| `x` | text  |\n');
    });

    test('testTheKeysOfADocumentAreWrittenFromItsDescription', () => {
        // Given - a lamp, with a group, and a list of a nested object
        const described = lamps;

        // When - the keys of the lamp are written
        const page = keys(described);

        // Then - each object once, its group, and a nested object under its own title
        expect(page).toBe(
            [
                'A file opens with `kind: lamp`, and carries no number: one shape is read, and a file that does not fit is refused with its line, its column and what to change.',
                '',
                '### The keys of a lamp',
                '',
                'What lights a room.',
                '',
                '| Key       | Holds             | Presence                      | What it is         |',
                '| --------- | ----------------- | ----------------------------- | ------------------ |',
                '| `lit`     | `true` or `false` | optional, `false` when absent | Whether it is lit. |',
                '| `name`    | text, never empty | required                      | Its name.          |',
                '| `oil`     | text              | one of a group                | The oil it burns.  |',
                '| `wick`    | text              | one of a group                | The wick it burns. |',
                '| `glasses` | list of a glass   | optional                      | Its glasses.       |',
                '',
                'It burns one thing, `oil` or a `wick`: exactly one of `oil`, `wick`.',
                '',
                '### A glass',
                '',
                'What shades it.',
                '',
                '| Key    | Holds          | Presence | What it is |',
                '| ------ | -------------- | -------- | ---------- |',
                '| `tint` | one of `smoke` | required | Its tint.  |',
                '',
            ].join('\n'),
        );
    });
});
