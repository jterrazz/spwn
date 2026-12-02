import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import {
    divergences,
    engines,
    floors,
    held,
    lots,
    owed,
    ratcheted,
    untranslated,
} from '../__setup__/ledger.ts';

const root = resolve(import.meta.dir, '../../..');
const port = join(root, 'specs/port');

function read(name: string): string {
    return readFileSync(join(port, name), 'utf8');
}

describe('ledger', () => {
    test('every divergence row is five cells, says what asked for it, and names tests their files still hold', () => {
        // Given - the divergences of the port, read as the machine reads them
        const ledger = divergences(read('divergences.md'));

        // Then - nothing in the file is refused, and every test it names is written in its file
        expect(ledger.refused).toStrictEqual([]);
        expect(ledger.rows.flatMap((row) => held(root, row.tests))).toStrictEqual([]);
        expect(ledger.rows.length).toBeGreaterThan(0);
    });

    test('every untranslated line names a Go test its file still holds and a lot of the plan that owes it', () => {
        // Given - the tests of the oracle with no twin yet, and the lots of the plan
        const ledger = untranslated(read('untranslated.txt'));
        const plan = lots(read('lots.txt'));

        // Then - each line is read, its test is in its file, and the lot that owes it is a row of the plan
        expect(ledger.refused).toStrictEqual([]);
        expect(owed(root, ledger.lines, plan)).toStrictEqual([]);
        expect(ledger.lines.length).toBeGreaterThan(0);
    });

    test('a row of four cells, a row with no test, a test no file holds and a line no lot owes are each refused', () => {
        // Given - a ledger of each kind with one defect a row
        const rows = divergences(
            [
                '## The wire',
                '',
                '| Call | The oracle | Now | Asked by | Red |',
                '| --- | --- | --- | --- | --- |',
                '| `{"call":"a.b"}` | x | y | z |',
                '| `{"call":"a.c"}` | x | y | z | no test named here |',
                '| `{"call":"a.d"}` | x | y | | `specs/port/divergences.md` › the oracle |',
                '| `{"call":"a.e"}` | x | y | z | `specs/port/divergences.md` › a test written nowhere |',
            ].join('\n'),
        );
        const lines = untranslated(
            [
                'specs/port/calls/driver/main.go::TestNothing owed by T9-NONE: a lot no plan holds',
                'no path and no owner',
            ].join('\n'),
        );

        // Then - each is named with its line, and nothing else
        expect(rows.refused).toStrictEqual([
            'divergences.md:5: a row of 4 cells, where a section holds 5',
            'divergences.md:6: `no test named here` names no test as `<path>` › <name>',
            'divergences.md:7: the row says nothing of what asked for it',
        ]);
        expect(rows.rows.flatMap((row) => held(root, row.tests))).toStrictEqual([
            'specs/port/divergences.md is no test file a ledger may name',
        ]);
        expect(lines.refused).toStrictEqual([
            'untranslated.txt:2: `no path and no owner` is no `<path>::<name> owed by <lot>: <reason>`',
        ]);
        const plan = lots(read('lots.txt'));
        expect(owed(root, lines.lines, plan)).toStrictEqual([
            'specs/port/calls/driver/main.go holds no Go test TestNothing',
            'untranslated.txt:1: TestNothing is owed by T9-NONE, which is no lot of the plan',
        ]);
    });

    test('the calls compared and the lines untranslated stand at their floors', () => {
        // Given - the floors kept, and the counts of the two lists
        const kept = floors(read('floors.txt'));
        const compared = read('compared.txt')
            .split('\n')
            .filter((line) => line.endsWith(' compared')).length;
        const lines = untranslated(read('untranslated.txt')).lines.length;

        // Then - neither has moved past its floor, nor away from it
        expect(typeof kept === 'string' ? [kept] : ratcheted(kept, { compared, untranslated: lines })).toStrictEqual(
            [],
        );
    });

    test('a call dropped from the comparison, or a line added untranslated, is past its floor', () => {
        // Given - the reader's attack: the port answering a call it compared `call.unknown`, then a new debt
        const kept = { compared: 2, untranslated: 10 };

        // Then - each is named, and so is a gain left unwritten
        expect([
            ratcheted(kept, { compared: 1, untranslated: 10 }),
            ratcheted(kept, { compared: 2, untranslated: 11 }),
            ratcheted(kept, { compared: 3, untranslated: 9 }),
            floors('compared 1\n'),
        ]).toStrictEqual([
            ['1 calls are compared, below the floor of 2'],
            ['11 lines are untranslated, above the floor of 10'],
            [
                '3 calls are compared: raise the floor of 2 to them',
                '9 lines are untranslated: lower the floor of 10 to them',
            ],
            'floors.txt is two lines, `compared <count>` and `untranslated <count>`',
        ]);
    });

    test('a row of the two engines writes its line and both answers exactly, and names a test no ledger stands for', () => {
        // Given - the reader's attack: the status let through by cells that are no answer and a test that is the
        // ledger itself; then a test named by its words alone, in a file that declares no test of that name
        const rows = divergences(
            [
                `## ${engines}`,
                '',
                '| Line | The oracle | Now | Asked by | Red |',
                '| --- | --- | --- | --- | --- |',
                '| `{"call":"engine.status","input":{}}` | x | y | z | `specs/port/divergences.md` › the oracle |',
                '| `{"call":"engine.status","input":{}}` | `{"answer":{}}` | `{"answer":{"a":"b\\|c"}}` | z | `specs/port/divergences.md` › the oracle |',
                '| `{"call":"engine.status","input":{}}` | `{"answer":{}}` | `{"answer":{}}` | z | `specs/port/ledger/ledger.test.ts` › every divergence row is five cells |',
                '| `{"call":"engine.status","input":{}}` | `{"answer":{}}` | `{"answer":{}}` | z | `core/kernel/schema/types.ts` › is a yes or no written |',
                '| `{"call":"engine.status","input":{}}` | `{"answer":{}}` | `{"answer":{}}` | z | `core/kernel/schema/__tests__/composer.test.ts` › a yes or no the port refuses |',
            ].join('\n'),
        );

        // Then - the first row is refused, the second reads its bar, and none of the four tests is held
        expect(rows.refused).toStrictEqual([
            `divergences.md:5: a row of ${engines} writes the oracle's answer and the port's, each exactly as told, in backticks, alone in its cell`,
        ]);
        expect(rows.rows[0]?.now).toBe('{"answer":{"a":"b|c"}}');
        expect(rows.rows.flatMap((row) => held(root, row.tests))).toStrictEqual([
            'specs/port/divergences.md is no test file a ledger may name',
            'specs/port/ledger/ledger.test.ts is no test file a ledger may name',
            'core/kernel/schema/types.ts is no test file a ledger may name',
            'core/kernel/schema/__tests__/composer.test.ts declares no test named `a yes or no the port refuses`',
        ]);
    });
});
