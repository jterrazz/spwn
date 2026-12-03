import {
    defineCall,
    defineConfiguration,
    defineExtension,
    defineKey,
    defineKind,
    wire,
} from '../../../index.ts';

// value: a declaration of a call the makers are handed, which no test runs.
const said = {
    answers: wire.text(),
    errors: [],
    example: 'example say',
    inputs: {},
    mark: 'reads',
    name: 'example.say',
    summary: 'Say a word.',
} as const;

// value: a maker handed one field it does not name, as a misspelt literal reaches it through a value typed loosely.
function misspelt<T extends object>(given: T, field: string): T {
    return { ...given, [field]: true };
}

describe('makers', () => {
    test('(e) defineCall refuses a field it does not name, in a sentence that names the fields it takes', () => {
        // Given - a call defined with `commands`, where its field is `command`
        const given = misspelt(
            { declaration: said, run: async () => await Promise.resolve('word') },
            'commands',
        );

        // Then - the maker refuses it, saying the field and the ones it takes
        expect(() => defineCall(given)).toThrow(
            'defineCall: `commands` is no field of a call; it takes command, declaration, run',
        );
    });

    test('(e) defineKey refuses a field it does not name, in a sentence that names the fields it takes', () => {
        // Given - a key defined with `waits`, where its field is `after`
        const given = misspelt(
            { name: 'packages', plan: async () => await Promise.resolve([]), wanted: wire.text() },
            'waits',
        );

        // Then - the maker refuses it, saying the field and the ones it takes
        expect(() => defineKey(given)).toThrow(
            'defineKey: `waits` is no field of a key; it takes after, items, name, phase, plan, prepare, remove, wanted',
        );
    });

    test('(e) defineKind refuses a field it does not name, in a sentence that names the fields it takes', () => {
        // Given - a kind defined with `entries`, where its field is `shipped`
        const given = misspelt(
            { document: wire.text(), name: 'note', shipped: new Map<string, Uint8Array>() },
            'entries',
        );

        // Then - the maker refuses it, saying the field and the ones it takes
        expect(() => defineKind(given)).toThrow(
            'defineKind: `entries` is no field of a kind; it takes document, name, shipped',
        );
    });

    test('(e) defineConfiguration refuses a field it does not name, in a sentence that names the fields it takes', () => {
        // Given - a section defined with `keys`, where its field is `fields`
        const given = misspelt({ fields: {}, summary: 'How the example runs.' }, 'keys');

        // Then - the maker refuses it, saying the field and the ones it takes
        expect(() => defineConfiguration(given)).toThrow(
            'defineConfiguration: `keys` is no field of a configuration; it takes fields, summary',
        );
    });

    test('(e) defineExtension refuses a field it does not name, in a sentence that names the fields it takes', () => {
        // Given - an extension defined with `call`, where its field is `calls`
        const given = misspelt({ name: 'example', summary: 'An example.' }, 'call');

        // Then - the maker refuses it, saying the field and the ones it takes
        expect(() => defineExtension(given)).toThrow(
            'defineExtension: `call` is no field of an extension; it takes name, summary, space, opt, grants, admin, home, kinds, calls, commands, keys, pages, checks, jobs, histories, opens, ends, configuration, outline',
        );
    });
});
