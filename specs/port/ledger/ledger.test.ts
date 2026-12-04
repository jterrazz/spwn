import { realKernel } from '@spwn/core/engine/system';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { declared as declaredBy } from '../../../app/engine/declared.ts';
import {
    addedOf,
    divergences,
    engines,
    filesLeft,
    lots,
    readsOf,
    untranslated,
} from '../../__setup__/ledger.ts';
import { lotsFile, mergedBy, planned } from '../../__setup__/lots.ts';
import { commandBy, held, owed } from '../__setup__/owing.ts';
import { sumsOf, unmoved } from '../__setup__/sum.ts';

const root = resolve(import.meta.dir, '../../..');
const port = join(root, 'specs/port');

// value: the names of the calls the program declares, its composition read as the shipped engine serves it in a project.
function programCalls(): readonly string[] {
    return declaredBy(
        realKernel((code) => {
            throw new Error('the process was asked to end', { cause: code });
        }),
    ).map((handler) => handler.meta().name);
}

// value: a file as the base branch of the port keeps it, or nothing while the base does not have that file yet; a
// base branch the clone lacks is a failure of the proof, never a skip.
function onBase(path: string): string | undefined {
    const base = Bun.spawnSync(
        ['git', 'rev-parse', '--verify', '--quiet', 'origin/rework/skeleton^{commit}'],
        {
            cwd: root,
        },
    );
    if (base.exitCode !== 0) {
        throw new Error(
            'origin/rework/skeleton is not in this clone: fetch it before the proof runs',
        );
    }
    const shown = Bun.spawnSync(['git', 'show', `origin/rework/skeleton:${path}`], { cwd: root });
    return shown.exitCode === 0 ? shown.stdout.toString() : undefined;
}

// value: the dropped calls the engine declares, so a dropped family cannot come back half-ported.
function droppedAndDeclared(
    dropped: readonly string[],
    declared: readonly string[],
): readonly string[] {
    return dropped.filter((name) => declared.includes(name));
}

function read(name: string): string {
    return readFileSync(join(port, name), 'utf8');
}

function settledRow(first: string): string {
    return `| ${first} | x | y | amendment 108 | \`core/kernel/schema/__tests__/composer.test.ts\` › z |\n`;
}

// value: a table of divergences.md of one row, whose first cell is the one handed.
function table(first: string): string {
    return `| a | b | c | d | e |\n| - | - | - | - | - |\n| ${first} | x | y | amendment 117 | \`specs/port/ledger/ledger.test.ts\` › z |\n`;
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
        const merged = mergedBy(
            Bun.spawnSync(['git', 'log', '--merges', '--format=%s', 'HEAD'], {
                cwd: root,
            }).stdout.toString(),
        );

        // Then - each line is read, its test is in its file, and the lot that owes it is a lot of the plan not merged
        expect(ledger.refused).toStrictEqual([]);
        expect(owed(root, ledger.lines, plan, merged)).toStrictEqual([]);
        expect([plan.size > 0, merged.has('T0-WIRE')]).toStrictEqual([true, true]);
    });

    test('a lot the plan never wrote, a lot merged, and a function that is no Go test owe nothing', () => {
        // Given - the reader's attack: lots.txt written by hand with a made-up lot, a line owed by a lot already merged, and `func main(` standing for a Go test; then the lots the plan writes
        const plan = [
            '## 5. The lots',
            '| Id | Sentence |',
            '| --- | --- |',
            '| T0-WIRE | the socket |',
            '| T5-PARITY (H) | the cold gate |',
            '| T0-GEN | the generators |',
            '## 6. The rules',
            '## 10. Amendments during the run',
            '1. **DOOR-LOAD**: a lot; V-01 and ADR-027 are no lot; T0-GEN is split into T0-GEN-1 and T5-GEN; ML-KEM.',
        ].join('\n');
        const merges = '# merges\n- t0-wire (32c206005) -> cd4f92bbf\n';
        const written = lotsFile(
            { name: 'PLAN.md', text: plan },
            { name: 'MERGED.md', text: merges },
        );
        const { lines } = untranslated(
            [
                '__legacy__/go/specs/port/calls/driver/main.go::main owed by DOOR-LOAD: no test',
                '__legacy__/go/app/engine/engine_test.go::TestARefusedBindLeavesNoPidInTheLock owed by T0-WIRE: merged',
                '__legacy__/go/app/engine/engine_test.go::TestARefusedBindLeavesNoPidInTheLock owed by T9-MADE-UP: no lot',
            ].join('\n'),
        );

        // Then - the plan's lots alone, the merged one out, and each line named with why
        expect(planned(plan, merges).map((one) => one.id)).toStrictEqual([
            'T5-PARITY',
            'DOOR-LOAD',
            'T0-GEN-1',
            'T5-GEN',
        ]);
        expect([
            lots('T9-MADE-UP: by hand\nT0-WIRE: section 5\n').size,
            lots(written).has('T5-GEN'),
            lots(`${written}T9-MADE-UP: by hand\n`).size,
            lots(written.replace('T5-GEN: amendment 1', 'T9-MADE-UP: amendment 1')).has(
                'T9-MADE-UP',
            ),
        ]).toStrictEqual([0, true, 0, false]);
        expect(
            owed(root, lines, lots(written), mergedBy('merge(lot/t0-wire): the socket\n')),
        ).toStrictEqual([
            '__legacy__/go/specs/port/calls/driver/main.go holds no Go test main',
            'untranslated.txt:2: TestARefusedBindLeavesNoPidInTheLock is owed by T0-WIRE, a lot already merged',
            'untranslated.txt:3: TestARefusedBindLeavesNoPidInTheLock is owed by T9-MADE-UP, which is no lot of the plan',
        ]);
    });

    test('a line dropped by a decision is read with its citation and owes no lot, and one dropped by no citation is refused', () => {
        // Given - a Go test dropped by a section of DECISIONS, one by a section of STATE.md, and one dropped with no section named
        const { lines, refused } = untranslated(
            [
                '__legacy__/go/app/engine/engine_test.go::TestARefusedBindLeavesNoPidInTheLock dropped by DECISIONS "the vision wins over the Go": no place in the vision',
                '__legacy__/go/app/engine/engine_test.go::TestARefusedBindLeavesNoPidInTheLock dropped by STATE.md "The engine": the lock holds no pid',
                '__legacy__/go/app/engine/engine_test.go::TestARefusedBindLeavesNoPidInTheLock dropped by the vision: no section named',
            ].join('\n'),
        );

        // Then - the first two are read with what they cite, owe no lot of the plan, and the third is refused
        expect(lines.map((one) => [one.dropped, one.owner])).toStrictEqual([
            ['DECISIONS "the vision wins over the Go"', ''],
            ['STATE.md "The engine"', ''],
        ]);
        expect(owed(root, lines, new Set())).toStrictEqual([]);
        expect(refused).toStrictEqual([
            'untranslated.txt:3: `__legacy__/go/app/engine/engine_test.go::TestARefusedBindLeavesNoPidInTheLock dropped by the vision: no section named` is no `<path>::<name> owed by <lot>: <reason>`, nor `<path>::<name> dropped by DECISIONS "<title>": <reason>` (or `STATE.md "<title>"`)',
        ]);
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
            'untranslated.txt:2: `no path and no owner` is no `<path>::<name> owed by <lot>: <reason>`, nor `<path>::<name> dropped by DECISIONS "<title>": <reason>` (or `STATE.md "<title>"`)',
        ]);
        const plan = lots(read('lots.txt'));
        expect(owed(root, lines.lines, plan)).toStrictEqual([
            'specs/port/calls/driver/main.go holds no Go test TestNothing',
            'untranslated.txt:1: TestNothing is owed by T9-NONE, which is no lot of the plan',
        ]);
    });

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

    test('a row of the two engines writes its line and both answers exactly, and names a test no ledger stands for', () => {
        // Given - the reader's attack: the status let through by cells that are no answer and a test that is the ledger itself; then a test named by its words alone, in a file that declares no test of that name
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

    test('no call a line drops by a decision is declared by the engine the port serves', () => {
        // Given - the calls the shipped engine declares, the calls the ledger drops, and a declaration that would bring one back
        const declared = programCalls();
        const dropped = untranslated(read('untranslated.txt'))
            .lines.filter((one) => one.path === 'call' && one.dropped !== '')
            .map((one) => one.name);
        const first = dropped[0] ?? '';
        const back = [...declared, first];

        // Then - none is declared, the ledger drops calls, and the same check names a dropped call that is declared
        expect({
            brought: droppedAndDeclared(dropped, back),
            declared: droppedAndDeclared(dropped, declared),
            drops: first !== '',
        }).toStrictEqual({ brought: [first], declared: [], drops: true });
    });

    test('every command of the Agent and OS spaces is a dropped line, and none of them is declared by the engine the port serves', () => {
        // Given - the commands app/cli/commands.yaml still declares for the two spaces, the commands the ledger drops, the calls the shipped engine declares, and a declaration that would bring one back
        const declaredCommands = [
            ...readFileSync(join(root, 'app/cli/commands.yaml'), 'utf8').matchAll(
                /name: (?<family>[a-z]+) (?<verb>[a-z]+), group: (?:agent|os)\b/gu,
            ),
        ].map((one) => `${one.groups?.family ?? ''}.${one.groups?.verb ?? ''}`);
        const dropped = untranslated(read('untranslated.txt'))
            .lines.filter((one) => one.path === commandBy && one.dropped !== '')
            .map((one) => one.name);
        const declared = programCalls();
        const first = dropped[0] ?? '';

        // Then - the two lists are one, no dropped command is declared, and the same check names one that is
        expect({
            brought: droppedAndDeclared(dropped, [...declared, first]),
            declared: droppedAndDeclared(dropped, declared),
            ledger: dropped.toSorted(),
        }).toStrictEqual({
            brought: [first],
            declared: [],
            ledger: declaredCommands.toSorted(),
        });
    });

    test('the kept source sum never moves from the base branch', () => {
        // Given - the reader's attack: the oracle's source sum rewritten; then the sum as the base branch keeps it
        const sums = { fixture: 'f', source: 'a' };
        const wrong = [
            unmoved(sums, { fixture: 'g', source: 'b' }),
            unmoved(sums, { fixture: 'g', source: 'a' }),
            unmoved({ fixture: '', source: '' }, sums),
        ];
        const sumsBase = onBase('specs/port/oracle.sum');
        const sumsNow = sumsOf(read('oracle.sum'));

        // Then - the wrong move is named, a right one is not, and this tree does not move from its base
        expect(wrong).toStrictEqual([
            ['the oracle source sum moved from a to b: the oracle is frozen'],
            [],
            [],
        ]);
        expect(sumsBase === undefined ? [] : unmoved(sumsOf(sumsBase), sumsNow)).toStrictEqual([]);
    });
});
