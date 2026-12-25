import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { onBase } from '../../__setup__/branch.ts';
import { budgetsFile, budgetsOf, judged, risen, unbudgeted } from '../__setup__/budgets.ts';
import { kept } from './__setup__/memory.ts';

const root = resolve(import.meta.dir, '../../..');

const written = [
    '# from a run',
    'engine-rss-start linux 85 MB',
    'engine-rss-idle linux 80 MB',
    'cli-version linux 35 ms',
    'engine-rss-one-machine-beating linux OWED no bench starts a machine',
    'bundle-size macos 275 MB',
    '',
].join('\n');

describe('weight', () => {
    test('the budgets are read whole, every measure has its line on each system, and one machine beating is owed', () => {
        // Given - the budgets of this tree
        const read = budgetsOf(readFileSync(join(root, budgetsFile), 'utf8'));

        // Then - no line refused, none missing, and the beat owed on both systems with why
        expect([read.refused, unbudgeted(read.budgets)]).toStrictEqual([[], []]);
        expect(
            read.budgets
                .filter((one) => one.measure.endsWith('one-machine-beating'))
                .map((one) => `${one.system} ${one.kind}`),
        ).toStrictEqual(['linux owed', 'macos owed']);
    });

    test('the engine memory is counted as resident memory on Linux and as the physical footprint, with its peak, on macOS', () => {
        // Given - the budgets of this tree
        const { budgets } = budgetsOf(readFileSync(join(root, budgetsFile), 'utf8'));

        // Then - each system holds its own figure of the engine's memory, and the window opening on a full home has its own on each
        const names = (system: string): string[] =>
            budgets
                .filter((one) => one.system === system && one.measure.startsWith('engine-'))
                .map((one) => one.measure)
                .filter((name) => !name.endsWith('size'));
        expect(names('linux')).toStrictEqual([
            'engine-rss-start',
            'engine-rss-idle',
            'engine-rss-load',
            'engine-rss-after-load',
            'engine-rss-opening',
            'engine-rss-one-machine-beating',
        ]);
        expect(names('macos')).toStrictEqual([
            'engine-footprint-start',
            'engine-footprint-idle',
            'engine-footprint-load',
            'engine-footprint-after-load',
            'engine-footprint-peak',
            'engine-footprint-opening',
            'engine-footprint-one-machine-beating',
        ]);
    });

    test('no budget rose from the base branch', () => {
        // Given - the budgets the base branch keeps, and those of this tree
        const base = onBase(budgetsFile);
        const now = budgetsOf(readFileSync(join(root, budgetsFile), 'utf8')).budgets;

        // Then - none rose, left or turned owed
        expect(base === undefined ? [] : risen(budgetsOf(base).budgets, now)).toStrictEqual([]);
    });

    test('a measure above its budget, one that read nothing or 0, and one with no budget are red; an owed budget is named', () => {
        // Given - the budgets written, and the measures of a run: one above, one at its limit, one 0, one with no line, one not taken
        const { budgets } = budgetsOf(written);
        const measured = new Map<string, number | undefined>([
            ['engine-rss-start', 85.4],
            ['engine-rss-idle', 80],
            ['cli-version', 0],
            ['cli-status', 20],
        ]);

        // When - they are judged on Linux, and a run that measured nothing
        const verdict = judged(budgets, 'linux', measured);
        const nothing = judged(budgets, 'linux', new Map());

        // Then - each red is named, the one at its limit holds, the owed one is said, and an empty run is red throughout
        expect(verdict.red).toStrictEqual([
            'engine-rss-start linux is 85.4 MB, above its budget of 85',
            'cli-version linux read nothing, so it holds to no budget',
            'cli-status linux was measured and has no budget',
        ]);
        expect(verdict.said).toContain('ok engine-rss-idle linux 80 MB of 80');
        expect(verdict.said).toContain(
            'owed engine-rss-one-machine-beating linux: no bench starts a machine',
        );
        expect(nothing.red).toStrictEqual([
            'engine-rss-start linux read nothing, so it holds to no budget',
            'engine-rss-idle linux read nothing, so it holds to no budget',
            'cli-version linux read nothing, so it holds to no budget',
        ]);
    });

    test('a budget raised, gone or turned owed is red against the base; one lowered, or owed made a number, is not', () => {
        // Given - the base as written, then each move
        const base = budgetsOf(written).budgets;
        const moved = budgetsOf(
            [
                'engine-rss-start linux 86 MB',
                'cli-version linux OWED nothing measures it now',
                'engine-rss-one-machine-beating linux 120 MB',
                'bundle-size macos 190 MB',
                '',
            ].join('\n'),
        ).budgets;

        // Then - the rise, the line gone and the turn are named, the falls are not
        expect(risen(base, moved)).toStrictEqual([
            'the budget of engine-rss-start linux rose from 85 to 86 MB',
            'the budget of engine-rss-idle linux left budgets.txt',
            'the budget of cli-version linux turned owed from 35 ms',
        ]);
    });

    test('a measure with no line on a system it is taken on is named, so no budget is left out by omission', () => {
        // Given - budgets that write five lines of the twenty-two
        const { budgets } = budgetsOf(written);

        // Then - each missing line is named, the bundle never on Linux, a footprint never on Linux nor a resident size on macOS
        const missing = unbudgeted(budgets);
        expect([missing.length, missing.slice(0, 3)]).toStrictEqual([
            17,
            [
                'engine-rss-load linux has no line in budgets.txt',
                'engine-rss-after-load linux has no line in budgets.txt',
                'engine-rss-opening linux has no line in budgets.txt',
            ],
        ]);
    });

    test('a line that is no budget is refused with its line', () => {
        // Given - an unknown measure, a system the measure is not taken on, a wrong unit, a limit of 0, an owed line with no why, a line twice
        const read = budgetsOf(
            [
                'engine-heap linux 10 MB',
                'bundle-size linux 275 MB',
                'cli-status macos 60 MB',
                'cli-size macos 0 MB',
                'engine-footprint-load macos OWED',
                'engine-size macos 170 MB',
                'engine-size macos 160 MB',
                '',
            ].join('\n'),
        );

        // Then - each is refused, and the one good line is read
        expect(read.refused).toStrictEqual([
            'budgets.txt:1: `engine-heap` is no measure the gate takes',
            'budgets.txt:2: bundle-size is taken on macos, not on `linux`',
            'budgets.txt:3: cli-status is counted in ms, not in `MB`',
            'budgets.txt:4: `cli-size macos 0 MB` is no `<measure> <system> <limit> <unit>` with a limit above 0',
            'budgets.txt:5: engine-footprint-load macos is owed and says not why',
            'budgets.txt:7: engine-size macos is written twice',
        ]);
        expect(read.budgets.map((one) => one.measure)).toStrictEqual(['engine-size']);
    });

    test('a load weighs what the engine kept once it ended: the least memory read after it, never the most under it', () => {
        // Given - readings after a load: one before a collection, one of nothing, one of 0, and none at all
        const after = [131.6, 58.3, undefined, 0, 58.9, 61];

        // Then - the load weighs the least reading, and nothing read is no weight
        expect([kept(after), kept([undefined, 0]), kept([])]).toStrictEqual([
            58.3,
            undefined,
            undefined,
        ]);
    });
});
