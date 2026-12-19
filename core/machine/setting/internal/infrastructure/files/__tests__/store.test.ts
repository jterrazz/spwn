import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { filesAt } from '../../../../../../engine/specs/extensiontest/__setup__/home.ts';
import type { Declared } from '../../../domain/setting.ts';
import { Store } from '../store.ts';

const zone: Declared = { name: 'timezone', values: ['utc', 'europe/paris'] };

// value: the files of a fresh project whose store declares each setting in the file of a plugin of its name.
async function project(...declared: readonly Declared[]): Promise<Store> {
    const root = mkdtempSync(join(tmpdir(), 'setting-files-'));
    process.once('exit', () => {
        rmSync(root, { force: true, recursive: true });
    });
    mkdirSync(join(root, 'store/plugins'), { recursive: true });
    for (const setting of declared) {
        writeFileSync(
            join(root, `store/plugins/${setting.name}.yaml`),
            `kind: plugin\nsettings:\n    - name: ${setting.name}\n      values: [${setting.values.join(', ')}]\n`,
            { mode: 0o644 },
        );
    }
    return new Store(await filesAt(root));
}

// value: the files of a fresh project whose store holds one declaration, written as given, and its folder of values.
async function written(
    declaration: string,
): Promise<{ readonly at: string; readonly shelf: Store }> {
    const root = mkdtempSync(join(tmpdir(), 'setting-files-'));
    process.once('exit', () => {
        rmSync(root, { force: true, recursive: true });
    });
    mkdirSync(join(root, 'store/plugins'), { recursive: true });
    mkdirSync(join(root, '.spwn/settings'), { recursive: true });
    writeFileSync(join(root, 'store/plugins/p.yaml'), declaration, { mode: 0o644 });
    return { at: root, shelf: new Store(await filesAt(root)) };
}

// value: what a reading answers, or the error it is refused with, as a text.
async function said(reading: Promise<unknown>): Promise<string> {
    return await reading.then((read) => JSON.stringify(read), String);
}

describe('store', () => {
    test('testTheFilesAreAShelfAndItsValues: the files of a project pass the suite every adapter of the gateways passes', async () => {
        // Given - a project whose store declares one setting, and two that declare none
        const shelf = await project(zone);
        const values = await project();
        const emptied = await project();

        // When - a declared setting and one nothing declares are read, a value set twice, and one set then taken back
        const found = await shelf.setting('timezone');
        const { 1: unfound } = await shelf.setting('hostname');
        await values.set('dev', 'timezone', 'utc');
        await values.set('dev', 'timezone', 'europe/paris');
        const own = await values.get('dev', 'timezone');
        const { 1: other } = await values.get('lab', 'timezone');
        await emptied.set('dev', 'timezone', 'utc');
        await emptied.unset('dev', 'timezone');
        const { 1: gone } = await emptied.get('dev', 'timezone');
        const received: unknown[] = [found, unfound, own, other, gone];

        // Then - the setting is found with its values, a value is read back for its machine alone, and one taken back is gone
        expect(received).toStrictEqual([[zone, true], false, ['europe/paris', true], false, false]);
    });

    test.each([
        [
            '1.0',
            '    - name: s\n      values: [1.0]',
            '`settings[0].values[0]` is written `1.0`, which is not a text: quote it',
        ],
        [
            '0x1F',
            '    - name: s\n      values: [0x1F]',
            '`settings[0].values[0]` is written `0x1F`, which is not a text: quote it',
        ],
        [
            '1e3',
            '    - name: s\n      values: [1e3]',
            '`settings[0].values[0]` is written `1e3`, which is not a text: quote it',
        ],
        [
            '017',
            '    - name: s\n      values: [017]',
            '`settings[0].values[0]` is written `017`, which is not a text: quote it',
        ],
        [
            'True',
            '    - name: s\n      values: [True]',
            '`settings[0].values[0]` is written `True`, which is not a text: quote it',
        ],
        [
            'a date',
            '    - name: s\n      values: [2026-12-03]',
            '`settings[0].values[0]` is written `2026-12-03`, which is not a text: quote it',
        ],
        [
            '.inf',
            '    - name: s\n      values: [.inf]',
            '`settings[0].values[0]` is written `.inf`, which is not a text: quote it',
        ],
        [
            '~',
            '    - name: s\n      values: [~]',
            '`settings[0].values[0]` is written `~`, which is not a text: quote it',
        ],
        [
            'null',
            '    - name: s\n      values: [null]',
            '`settings[0].values[0]` is written `null`, which is not a text: quote it',
        ],
        [
            'a map value',
            '    - name: s\n      values: [{a: b}]',
            '`settings[0].values[0]` is a map, not a text: quote it',
        ],
        ['a scalar entry', '    - s', '`settings[0]` is not a map'],
        [
            'a numeric name',
            '    - name: 1\n      values: [utc]',
            '`settings[0].name` is written `1`, which is not a text: quote it',
        ],
        [
            'no name',
            '    - values: [utc]',
            '`settings[0].name` is not written: a setting is named by a text',
        ],
        ['values: utc', '    - name: s\n      values: utc', '`settings[0].values` is not a list'],
        [
            'values: {a: b}',
            '    - name: s\n      values: {a: b}',
            '`settings[0].values` is not a list',
        ],
        [
            'a tagged list',
            '    - name: s\n      values: !!seq [utc]',
            '`settings[0].values` is tagged `!!seq`: a declaration is read as it is written, with no tag',
        ],
    ])('testADeclarationIsReadStrictly: %s is refused', async (_case, entries, says) => {
        // Given - a project whose store declares a setting written so
        const { shelf } = await written(`kind: plugin\nsettings:\n${entries}\n`);

        // When - a setting is sought
        const answered = await said(shelf.setting('s'));

        // Then - the declaration is refused, naming the place to quote or mend
        expect(answered).toBe(`TypeError: ${says}`);
    });

    test.each([
        ['settings: utc', 'kind: plugin\nsettings: utc\n', '`settings` is not a list'],
        [
            'a second document',
            'kind: plugin\nsettings: []\n---\nkind: plugin\n',
            'it holds a second document: a file is one document',
        ],
        [
            'a merge key',
            'kind: plugin\nbase: {values: [utc]}\nsettings:\n    - name: s\n      <<: {values: [utc]}\n',
            'a merge key (`<<`) is not read: write the keys where they are used',
        ],
        [
            'a tag',
            'kind: plugin\nsettings:\n    - name: !!str s\n',
            'is tagged `!!str`: a scalar is read as it is written, with no tag',
        ],
        [
            'an anchor',
            'kind: plugin\nsettings:\n    - name: &n s\n',
            'an anchor (`&n`) is not read: write the value where it is used',
        ],
        ['that is ~', '~\n', 'TypeError: `the declaration` is not a map'],
        [
            'whose values are ~',
            'kind: plugin\nsettings:\n    - name: s\n      values: ~\n',
            'TypeError: `settings[0].values` is not a list',
        ],
    ])(
        'testADeclarationIsReadStrictly: a document %s is refused',
        async (_case, document, says) => {
            // Given - a project whose store holds a declaration written so
            const { shelf } = await written(document);

            // When - a setting is sought
            const answered = await said(shelf.setting('s'));

            // Then - the declaration is refused, saying why
            expect(answered).toContain(says);
        },
    );

    test('testADeclarationIsReadStrictly: every value quoted is read as written', async () => {
        // Given - a project whose store declares values quoted where they would read as no text
        const { shelf } = await written(
            "kind: plugin\nsettings:\n    - name: s\n      values: ['1.0', '0x1F', 'True', '2026-12-03', '~', utc]\n    - name: free\n",
        );

        // When - both settings are sought
        const received: unknown[] = [await shelf.setting('s'), await shelf.setting('free')];

        // Then - each value is the text written, and a setting with no values takes none
        expect(received).toStrictEqual([
            [{ name: 's', values: ['1.0', '0x1F', 'True', '2026-12-03', '~', 'utc'] }, true],
            [{ name: 'free', values: [] }, true],
        ]);
    });

    test.each([
        ['null', 'null\n', 'TypeError: the values of a machine are no object of texts'],
        ['a null value', '{"timezone": null}\n', 'TypeError: the value of timezone is no text'],
        ['a byte order mark', '﻿{"timezone": "utc"}\n', 'SyntaxError'],
    ])('testTheValuesOfAMachineAreAnObjectOfTexts: %s is refused', async (_case, kept, says) => {
        // Given - a project whose values of a machine are written so
        const { at, shelf } = await written('kind: plugin\n');
        writeFileSync(join(at, '.spwn/settings/dev.json'), kept, { mode: 0o644 });

        // When - a value of the machine is read
        const answered = await said(shelf.get('dev', 'timezone'));

        // Then - it is refused as no object of texts
        expect(answered.startsWith(says)).toBe(true);
    });

    test('testTheValuesOfAMachineAreNeverWrittenPastWhatIsRead: a value past the bytes read is refused and the file kept', async () => {
        // Given - a project with a value kept for a machine
        const values = await project();
        await values.set('dev', 'timezone', 'utc');

        // When - a value past the bytes a file of values is read at is set
        const answered = await said(values.set('dev', 'big', 'x'.repeat(1_048_576)));
        const received: unknown[] = [
            answered,
            await values.get('dev', 'timezone'),
            await values.get('dev', 'big'),
        ];

        // Then - it is refused, and the file still holds what it held
        expect(received).toStrictEqual([
            'RangeError: the values of dev would hold 1048613 bytes, more than the 1048576 they are read at',
            ['utc', true],
            ['', false],
        ]);
    });
});
