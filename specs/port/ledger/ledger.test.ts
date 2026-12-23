import { realKernel } from '@spwn/core/engine/system';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { declared as declaredBy } from '../../../app/engine/declared.ts';
import { lots, untranslated } from '../../__setup__/ledger.ts';
import { lotsFile, mergedBy, planned } from '../../__setup__/lots.ts';
import { commandBy, owed } from '../__setup__/owing.ts';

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

describe('ledger', () => {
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

    test('a line of no form and a line no lot owes are each refused', () => {
        // Given - a line owed by a lot no plan holds, and one with no path and no owner
        const lines = untranslated(
            [
                'specs/port/calls/driver/main.go::TestNothing owed by T9-NONE: a lot no plan holds',
                'no path and no owner',
            ].join('\n'),
        );

        // Then - each is named with its line, and nothing else
        expect(lines.refused).toStrictEqual([
            'untranslated.txt:2: `no path and no owner` is no `<path>::<name> owed by <lot>: <reason>`, nor `<path>::<name> dropped by DECISIONS "<title>": <reason>` (or `STATE.md "<title>"`)',
        ]);
        const plan = lots(read('lots.txt'));
        expect(owed(root, lines.lines, plan)).toStrictEqual([
            'specs/port/calls/driver/main.go holds no Go test TestNothing',
            'untranslated.txt:1: TestNothing is owed by T9-NONE, which is no lot of the plan',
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
});
