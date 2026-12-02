import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { divergences, held, lots, owed, untranslated } from '../__setup__/ledger.ts';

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
            'specs/port/divergences.md holds no test named `a test written nowhere`',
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

    test('the lines of the wire name the line asked, which the differential reads', () => {
        // Given - the divergences of the section "The wire"
        const wire = divergences(read('divergences.md')).rows.filter(
            (row) => row.section === 'The wire',
        );

        // Then - four write a line asked, each whole, the call first
        const asked = wire.flatMap((row) => (row.asked === '' ? [] : [row.asked]));
        expect([asked.length, asked.every((line) => line.startsWith('{"call":'))]).toStrictEqual([
            4,
            true,
        ]);
    });
});
