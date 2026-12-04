import { addedOf, divergences, engines, filesLeft, readsOf } from '../../__setup__/ledger.ts';

function settledRow(first: string): string {
    return `| ${first} | x | y | amendment 108 | \`core/kernel/schema/__tests__/composer.test.ts\` › z |\n`;
}

// value: a table of divergences.md of one row, whose first cell is the one handed.
function table(first: string): string {
    return `| a | b | c | d | e |\n| - | - | - | - | - |\n| ${first} | x | y | amendment 117 | \`specs/port/ledger/ledger.test.ts\` › z |\n`;
}

describe('ledger rows', () => {
    test('a row of the settled world names the reads of the hypervisor the differential compares by presence, and a row of another section none', () => {
        // Given - a row of the settled world that names three reads, and the same row under another section
        const row =
            '| a | b | c | d | e |\n| - | - | - | - | - |\n| `tart list`, `tart ip`, `tart get` | x | y | amendment 108 | `specs/port/ledger/ledger.test.ts` › z |\n';
        const settled = divergences(`## The settled world\n\n${row}`).rows;
        const other = divergences(`## The runner\n\n${row}`).rows;

        // Then - the three reads of the hypervisor, and none of another section
        expect([readsOf(settled), readsOf(other)]).toStrictEqual([
            ['tart list', 'tart ip', 'tart get'],
            [],
        ]);
    });

    test('a row of the settled world that names a program alone, a verb that acts, or no read at all is refused', () => {
        // Given - the reader's attack: rows of the settled world naming `tart`, `tart delete` beside a read, and nothing in backticks
        const head = '## The settled world\n\n| a | b | c | d | e |\n| - | - | - | - | - |\n';
        const parsed = divergences(
            `${head}${settledRow('`tart`')}${settledRow('`tart list`, `tart delete`')}${settledRow('the reads')}${settledRow('`tart ip`')}`,
        );

        // Then - the three rows are refused and name what they may name; the row of a read alone is read
        const only =
            'names in backticks only reads of the hypervisor that change nothing, `tart list`, `tart ip`, `tart get`';
        expect([parsed.refused, readsOf(parsed.rows)]).toStrictEqual([
            [
                `divergences.md:5: a row of The settled world ${only}, never \`tart\``,
                `divergences.md:6: a row of The settled world ${only}, never \`tart delete\``,
                `divergences.md:7: a row of The settled world ${only}, and names none`,
            ],
            ['tart ip'],
        ]);
    });

    test('a row of the files left pins the entry of the port that its Now cell writes after the path, and a row with no such span pins none', () => {
        // Given - a row of the files left whose Now cell writes words in backticks and the very entry of the port, and one that writes words alone
        const path = '.local/state/spwn-next/ssh/config';
        const row = (now: string): string =>
            `| \`${path}\` | x | ${now} | z | \`core/kernel/schema/__tests__/composer.test.ts\` › z |`;
        const parsed = divergences(
            [
                `## ${filesLeft}`,
                '',
                '| Path | The oracle | Now | Asked by | Red |',
                '| --- | --- | --- | --- | --- |',
                row(
                    `ends closed: \`ProxyCommand /usr/bin/false\`, left as \`${path} file 600 bbbb\``,
                ),
                row('ends closed: `ProxyCommand /usr/bin/false`'),
            ].join('\n'),
        );

        // Then - the first pins the entry, the second nothing
        expect([parsed.refused, parsed.rows.map((one) => one.now)]).toStrictEqual([
            [],
            [`${path} file 600 bbbb`, ''],
        ]);
    });

    test('an answer that holds a backtick is written between two backticks, a space on each side or none as the formatter writes it, and read whole', () => {
        // Given - a row of the two engines whose oracle told a backtick, then the same row as oxfmt writes it, its spaces stripped
        const rows = divergences(
            [
                `## ${engines}`,
                '',
                '| Line | The oracle | Now | Asked by | Red |',
                '| --- | --- | --- | --- | --- |',
                '| `{"call":"engine.status","input":{}}` | `` {"answer":"run `spwn`"} `` | `{"answer":{}}` | z | `core/kernel/schema/__tests__/composer.test.ts` › z |',
                '| `{"call":"engine.quit","input":{}}` | ``{"answer":"run `spwn`"}`` | `{"answer":{}}` | z | `core/kernel/schema/__tests__/composer.test.ts` › z |',
            ].join('\n'),
        );

        // Then - both rows are read, each answer whole with its backticks
        expect([rows.refused, rows.rows.map((row) => row.oracle)]).toStrictEqual([
            [],
            ['{"answer":"run `spwn`"}', '{"answer":"run `spwn`"}'],
        ]);
    });

    test('an answer written between two backticks that holds two backticks in a row is refused, as Markdown would end its span there', () => {
        // Given - a row of the two engines whose oracle cell holds two backticks in a row inside its span
        const rows = divergences(
            [
                `## ${engines}`,
                '',
                '| Line | The oracle | Now | Asked by | Red |',
                '| --- | --- | --- | --- | --- |',
                '| `{"call":"engine.status","input":{}}` | `` {"answer":"a``b"} `` | `{"answer":{}}` | z | `core/kernel/schema/__tests__/composer.test.ts` › z |',
            ].join('\n'),
        );

        // Then - the row is refused, never read as an answer
        expect([rows.refused, rows.rows]).toStrictEqual([
            [
                `divergences.md:5: a row of ${engines} writes the oracle's answer and the port's, each exactly as told, in backticks, alone in its cell`,
            ],
            [],
        ]);
    });

    test('a row of the calls the port adds names its call alone in backticks, and a row of another section adds none', () => {
        // Given - a row that adds `hypervisor.show`, one whose first cell is no call alone, and the first under another section
        const adds = divergences(`## The calls the port adds\n\n${table('`hypervisor.show`')}`);
        const loose = divergences(
            `## The calls the port adds\n\n${table('`hypervisor.show` and more')}`,
        );
        const other = divergences(`## The runner\n\n${table('`hypervisor.show`')}`);

        // Then - the call added, a row that names no call alone refused, and none from another section
        expect([addedOf(adds.rows), loose.refused, addedOf(other.rows)]).toStrictEqual([
            ['hypervisor.show'],
            [
                'divergences.md:5: a row of The calls the port adds writes the call it adds in backticks, alone in its cell',
            ],
            [],
        ]);
    });
});
