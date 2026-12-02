import { report } from '../__setup__/gate.ts';
import type { Line } from '../__setup__/gate.ts';
import type { Result } from '../__setup__/job.ts';

// value: a plan of one reused suite and one to run.
const lines: Line[] = [
    { kind: 'hit', saved: 170, suite: 'oracle-skeleton' },
    { kind: 'run', suite: 'lint' },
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

    test('is red for a suite that failed and for one with no result', () => {
        // Given - a red suite, then a missing result
        const red = report(lines, lintExited(2));
        const missing = report(lines, new Map());

        // Then - each is red, and the last line says so
        expect([red.exit, missing.exit]).toStrictEqual([1, 1]);
        expect(red.text.at(-1)).toBe('gate=1 suites=2 reused=1 red=1');
    });
});
