import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { closed, kinds } from '../page.ts';

type Declared = { readonly body: string; readonly name: string };

const folder = fileURLToPath(new URL('..', import.meta.url));
const files = readdirSync(folder).filter((name) => name.endsWith('.ts'));
const sources = files.map((name) => readFileSync(join(folder, name), 'utf8')).join('\n');

function declarations(pattern: RegExp): readonly Declared[] {
    return Array.from(sources.matchAll(pattern), (one) => ({
        body: one.groups?.body ?? '',
        name: one.groups?.name ?? '',
    }));
}

function wordsIn(body: string): readonly string[] {
    return Array.from(body.matchAll(/'(?<word>[^']+)'/gu), (one) => one.groups?.word ?? '');
}

function wordWritten(body: string): string {
    return /readonly (?:kind|state): '(?<word>[^']+)'/u.exec(body)?.groups?.word ?? '';
}

function memberWords(body: string): readonly string[] {
    const members = body.split('|').map((member) => member.trim());
    return members.filter((member) => member !== '').map((member) => wordOf.get(member) ?? '');
}

const wordOf = new Map(
    declarations(/export type (?<name>\w+) = \{(?<body>[^}]*)\}/gu).map(({ body, name }) => [
        name,
        wordWritten(body),
    ]),
);

const named = declarations(/export type (?<name>\w+) =(?<body>[^;]+);/gu);
const textsOf = named.filter(({ body }) => /^[\s'|]*(?:'[^']+'[\s|]*)+$/u.test(body));
const unionsOf = named.filter(({ body }) => /^[\s|]*(?:[A-Z]\w+[\s|]*)+$/u.test(body));

const textsDeclared = Object.fromEntries(
    textsOf.map(({ body, name }) => [name, wordsIn(body).toSorted()]),
);

const unionsDeclared = Object.fromEntries(
    unionsOf.map(({ body, name }) => [name, memberWords(body).toSorted()]),
);

const textsListed = Object.fromEntries(
    closed.filter((list) => list.key === '').map((list) => [list.type, list.words.toSorted()]),
);

const unionsListed = Object.fromEntries(
    closed
        .filter((list) => list.key !== '')
        .map((list) => [list.type, list.variants.map((one) => one.word).toSorted()]),
);

describe('closed', () => {
    test('testEveryClosedListIsDeclaredWhole: the words of each named text', () => {
        // Given - the named texts the source declares, and the lists the brick gives

        // Then - each list says the words its text declares, and no text goes without its list
        expect(textsListed).toStrictEqual(textsDeclared);
    });

    test('testEveryClosedListIsDeclaredWhole: the variants of each union', () => {
        // Given - the unions of variants the source declares, each variant by the word it writes

        // Then - each list holds the words its variants write, and no union goes without its list
        expect(unionsListed).toStrictEqual(unionsDeclared);
    });

    test('testEveryClosedListIsDeclaredWhole: the scan finds the thirteen lists', () => {
        // Given - every text and union the scan found in the source

        // Then - they are the thirteen lists the brick declares, so a form the scan misses is red
        const found = [...Object.keys(textsDeclared), ...Object.keys(unionsDeclared)].toSorted();
        expect(found).toHaveLength(13);
        expect(found).toStrictEqual(closed.map((list) => list.type).toSorted());
    });

    test('testEveryClosedListIsDeclaredWhole: the blocks write the kinds the brick says', () => {
        // Given - the blocks the closed lists hold

        // Then - their words are the kinds the brick lists
        expect(unionsListed.Block).toStrictEqual(kinds.toSorted());
    });
});
