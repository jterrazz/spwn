import { report } from '../__setup__/gate.ts';
import type { Line } from '../__setup__/gate.ts';
import type { Result } from '../__setup__/job.ts';

// value: a plan of one reused suite and one run on bench 4.
const lines: Line[] = [
    { kind: 'hit', saved: 170, suite: 'oracle-skeleton' },
    { heavy: false, host: 'tmp-bench4', kind: 'run', suite: 'lint' },
];

function lintExited(exit: number): Map<string, Result> {
    const result: Result = {
        commit: 'c',
        digest: undefined,
        exit,
        fixed: 'f',
        host: 'h',
        inputs: [],
        seconds: 3,
        suite: 'lint',
        unkeyable: ['the cache is off'],
    };
    return new Map([['lint', result]]);
}

describe('report', () => {
    test('is green when every suite run exited 0, a reused pass counting as one', () => {
        // Given - lint passed, and the oracle was reused
        const results = lintExited(0);

        // Then - the gate is 0
        expect(report(lines, results).exit).toBe(0);
    });

    test('is red for a suite that failed, one with no result and one no host took', () => {
        // Given - a red suite, then a missing result, then an unplaced suite
        const red = report(lines, lintExited(2));
        const missing = report(lines, new Map());
        const unplaced = report([...lines, { kind: 'unplaced', suite: 'mac' }], lintExited(0));

        // Then - each is red, and the last line says so
        expect([red.exit, missing.exit, unplaced.exit]).toStrictEqual([1, 1, 1]);
        expect(unplaced.text.at(-1)).toBe('gate=1 suites=3 reused=1 red=1');
    });
});
