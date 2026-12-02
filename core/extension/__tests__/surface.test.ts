import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import * as bind from '../bind.ts';
import * as extension from '../extension.ts';
import * as page from '../page.ts';
import * as scoped from '../scoped.ts';
import { camel, declarations, imported, written } from './__setup__/surface.ts';

const zone = join(import.meta.dir, '..');
const files = ['bind.ts', 'extension.ts', 'page.ts', 'scoped.ts'];
const sources = files.map((file) => readFileSync(join(zone, file), 'utf8'));
const go = declarations(readFileSync(join(zone, 'api.txt'), 'utf8'));
const port = sources.flatMap((source) => written(source));
const values: Readonly<Record<string, unknown>> = { ...bind, ...extension, ...page, ...scoped };

// value: the bricks of the kernel the Go of the API imports (`__legacy__/go/core/extension/*.go`), and `schema`, whose
// `Wired` is the declared value a document is read by where Go reads a type parameter (PLAN-TS section 2.5).
const kernel = [
    '../kernel/call/',
    '../kernel/configuration/',
    '../kernel/confirmation/',
    '../kernel/failure/',
    '../kernel/page/',
    '../kernel/schema/',
    '../kernel/step/',
];

describe('the surface of the API of extensions', () => {
    test('the port says the number of the API its api.txt says', () => {
        // Given - the number api.txt is written with
        const number = go.find((one) => one.name === 'API');

        // Then - the port says the same, 31
        expect(number?.kind === 'value' ? number.literal : undefined).toBe(31);
        expect(extension.api).toBe(31);
    });

    test('every value of api.txt is a value of the port, by its name in camelCase, with its literal', () => {
        // Given - the constants, functions and variables api.txt lists
        const wanted = go.flatMap((one) => (one.kind === 'value' ? [one] : []));

        // Then - each is exported under its name in camelCase, holding the literal it is written with
        expect(
            wanted.map((one) => [one.name, camel(one.name) in values, values[camel(one.name)]]),
        ).toStrictEqual(
            wanted.map((one) => [
                one.name,
                true,
                one.literal ?? values[camel(one.name)],
            ]),
        );
    });

    test('the port exports no value api.txt does not list, a type it writes as a class aside', () => {
        // Given - every value the port exports at run time
        const classes = new Set(port.filter((one) => one.runs).map((one) => one.name));
        const listed = new Set(go.flatMap((one) => (one.kind === 'value' ? [camel(one.name)] : [])));

        // Then - each is a value of api.txt, or a type of it the port writes as a class
        expect(
            Object.keys(values)
                .filter((name) => !listed.has(name) && !classes.has(name))
                .toSorted(),
        ).toStrictEqual([]);
    });

    test('every type of api.txt is a type of the port by its own name, and only those', () => {
        // Given - the types api.txt lists, and the ones the port exports
        const wanted = go.flatMap((one) => (one.kind === 'type' ? [one.name] : [])).toSorted();

        // Then - the two lists are one
        expect(port.map((one) => one.name).toSorted()).toStrictEqual(wanted);
    });

    test('every struct and interface of api.txt has its fields and methods in the port, by their names in camelCase', () => {
        // Given - the members of each type api.txt opens
        const opened = go.flatMap((one) =>
            one.kind === 'type' && one.members.length > 0 ? [one] : [],
        );

        // Then - the port's type of that name declares exactly those, in camelCase
        expect(
            opened.map((one) => [
                one.name,
                [...(port.find((ported) => ported.name === one.name)?.members ?? [])].toSorted(),
            ]),
        ).toStrictEqual(opened.map((one) => [one.name, one.members.map(camel).toSorted()]));
    });

    test('the API imports only the bricks of the kernel the Go imports, and itself', () => {
        // Given - every module the files of the API import
        const reached = sources.flatMap((source) => imported(source));

        // Then - each is a file of the API, or of a brick of the kernel the Go imports
        expect(
            reached.filter(
                (path) =>
                    !/^\.\/\w+\.ts$/u.test(path) && !kernel.some((one) => path.startsWith(one)),
            ),
        ).toStrictEqual([]);
    });
});
