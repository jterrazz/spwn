import { example } from '@spwn/extensions/example';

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
            'defineCall: `commands` is no field of a call; it takes command, declaration, joins, plan, run, sees',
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
            'defineKey: `waits` is no field of a key; it takes after, items, left, name, notices, phase, plan, prepare, remove, wanted',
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

    test('(e) defineCall refuses a field its command does not name', () => {
        // Given - a call whose command says `fars`, where its field is `far`
        const command = misspelt({ on: 'machine' as const, refuses: [] }, 'fars');

        // Then - the maker refuses the command, saying the field and the ones a command takes
        expect(() =>
            defineCall({
                command,
                declaration: said,
                run: async () => await Promise.resolve('word'),
            }),
        ).toThrow(
            'defineCall: `fars` is no field of a command; it takes on, bare, far, plans, confirms, names, fans, watches, terminal, owed, inputs, refuses, question',
        );
    });

    test('(e) defineExtension refuses a field a command, a plan of admin or a page does not name', () => {
        // Given - the specimen with a command saying `fars`, a plan saying `nmae`, and a page saying `nmae`
        const specimen = example();
        const [page] = specimen.pages ?? [];
        const owed = misspelt(
            { call: 'example.owed', on: 'machine' as const, owed: true, refuses: [] },
            'fars',
        );
        const plan = misspelt({ does: [], name: 'warm' }, 'nmae');

        // Then - each is refused in a sentence that names what it is and the fields it takes
        expect(() => defineExtension({ ...specimen, commands: [owed] })).toThrow(
            'defineExtension: `fars` is no field of a command; it takes call, on,',
        );
        expect(() => defineExtension({ ...specimen, admin: [plan] })).toThrow(
            'defineExtension: `nmae` is no field of a plan of admin; it takes name, does, undo',
        );
        expect(() =>
            defineExtension({
                ...specimen,
                pages: page === undefined ? [] : [misspelt(page, 'nmae')],
            }),
        ).toThrow('defineExtension: `nmae` is no field of a page; it takes id, title,');
    });

    test('(e) defineExtension refuses a field an input or a question of a command does not name', () => {
        // Given - the specimen with a command whose input says `nmae`, and another whose question says `titel`
        const specimen = example();
        const input = misspelt({ as: 'argument' as const, name: 'word' }, 'nmae');
        const question = misspelt(
            { detail: 'Say it.', loses: 'Nothing.', title: 'Say it?' },
            'titel',
        );
        const base = { call: 'example.owed', on: 'machine' as const, owed: true, refuses: [] };

        // Then - each is refused in a sentence that names what it is and the fields it takes
        expect(() =>
            defineExtension({ ...specimen, commands: [{ ...base, inputs: [input] }] }),
        ).toThrow('defineExtension: `nmae` is no field of an input; it takes name, as, of,');
        expect(() => defineExtension({ ...specimen, commands: [{ ...base, question }] })).toThrow(
            'defineExtension: `titel` is no field of a question; it takes title, detail, loses',
        );
        expect(() =>
            defineCall({
                command: { inputs: [input], on: 'machine' as const, refuses: [] },
                declaration: said,
                run: async () => await Promise.resolve('word'),
            }),
        ).toThrow('defineCall: `nmae` is no field of an input; it takes name, as, of,');
    });

    test('(e) defineExtension refuses a field a check, a history or an outline does not name', () => {
        // Given - the specimen with a check saying `nmae`, a history saying `keep`, and an outline saying `call`
        const specimen = example();
        const check = misspelt(
            { name: 'stale', read: async () => await Promise.resolve([]) },
            'nmae',
        );
        const history = misspelt({ description: 'Words said.', keeps: 3, name: 'said' }, 'keep');
        const outline = misspelt({ calls: ['example.say'] }, 'call');

        // Then - each is refused in a sentence that names what it is and the fields it takes
        expect(() => defineExtension({ ...specimen, checks: [check] })).toThrow(
            'defineExtension: `nmae` is no field of a check; it takes name, read',
        );
        expect(() => defineExtension({ ...specimen, histories: [history] })).toThrow(
            'defineExtension: `keep` is no field of a history; it takes name, description, keeps',
        );
        expect(() => defineExtension({ ...specimen, outline })).toThrow(
            'defineExtension: `call` is no field of an outline; it takes kinds, calls, keys, pages, checks, configuration, awaits',
        );
    });

    test('(e) defineExtension refuses a field it does not name, in a sentence that names the fields it takes', () => {
        // Given - an extension defined with `call`, where its field is `calls`
        const given = misspelt({ name: 'example', summary: 'An example.' }, 'call');

        // Then - the maker refuses it, saying the field and the ones it takes
        expect(() => defineExtension(given)).toThrow(
            'defineExtension: `call` is no field of an extension; it takes name, summary, space, opt, adapters, grants, admin, home, kinds, calls, commands, keys, pages, checks, jobs, histories, opens, ends, leaves, configuration, outline',
        );
    });
});
