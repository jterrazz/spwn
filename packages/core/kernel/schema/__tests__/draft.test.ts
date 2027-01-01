import { draftText, readDraft } from '../draft.ts';

describe('draft', () => {
    test('a change inside one named item only touches its scalar', () => {
        // Given - a local file whose last line is unterminated
        const original =
            '\uFEFF# Café 🌲\r\nkind: recipe\r\nitems:\r\n    - name: \'tea\'\r\n      via: "oven" # chosen here';
        // When - the owner chooses a different method
        const edited = draftText(original, {
            kind: 'recipe',
            items: [{ name: 'tea', via: 'pan' }],
        });
        // Then - every other byte is the one the person wrote
        expect(edited).toBe(original.replace('"oven"', '"pan"'));
    });

    test('a map keeps comments and the original notation of other keys', () => {
        // Given - two entries of a flow map
        const raw = "kind: recipe\nsizes: { count: 010, measure: 'ounces' } # ours\n";
        // When - the other field changes to text resembling a boolean
        const next = draftText(raw, { kind: 'recipe', sizes: { count: 8, measure: 'on' } });
        // Then - the document reader still sees a text and an octal integer
        expect(next).toBe(raw.replace("'ounces'", "'on'"));
        expect(readDraft(next)).toStrictEqual({
            kind: 'recipe',
            sizes: { count: 8, measure: 'on' },
        });
    });

    test('a removed list can be an explicit empty list or be absent', () => {
        // Given - a single named item in a shared file
        const raw = 'kind: recipe\nitems:\n  - tea\n';
        // When - a first edit empties the list and a second one omits it
        const empty = draftText(raw, { kind: 'recipe', items: [] });
        const omitted = draftText(empty, { kind: 'recipe' });
        // Then - the two choices remain different
        expect(empty).toBe('kind: recipe\nitems: []\n');
        expect(omitted).toBe('kind: recipe\n');
    });

    test.each(['k: &a 1\n', 'x: 2\nx: 3\n', 'x: !!int 3\n', 'x: 9007199254740993\n'])(
        'a draft refuses unsafe or ambiguous values (%s)',
        (raw) => {
            // Given - a document the editor cannot represent
            const text = `kind: recipe\n${raw}`;
            // When - the editor requests its plain projection
            const read = () => readDraft(text);
            // Then - it receives a refusal before any edit
            expect(read).toThrow(/anchor|twice|key|tag|integer|already|again/u);
        },
    );

    test('a list in a different order cannot be exported as unchanged', () => {
        // Given - the order of parents is significant
        const original = 'kind: recipe\nparents: [a, b]\n';
        // When - a form tries to move an item without moving its comments
        const reorder = () => draftText(original, { kind: 'recipe', parents: ['b', 'a'] });
        // Then - the document must be reordered by hand
        expect(reorder).toThrow(/YAML/u);
    });

    test('dropping a field never silently erases a standalone comment', () => {
        // Given - a note between a key and the start of its value
        const text = 'kind: recipe\nitems:\n  # ask before changing\n  - tea\n';
        // When - the parent takes over the whole list
        const changed = draftText(text, { kind: 'recipe' });
        // Then - the note on its own line stays where it stood
        expect(changed).toBe('kind: recipe\n  # ask before changing\n');
    });

    test('a named list has one place for each name', () => {
        // Given - two items named alike
        const raw = 'kind: recipe\nitems: [tea, tea]\n';
        // When - the owner asks for one of them to go
        const remove = () => draftText(raw, { kind: 'recipe', items: ['tea'] });
        // Then - the writer will not guess
        expect(remove).toThrow(/twice|unique/u);
    });
});
