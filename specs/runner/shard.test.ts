import { report } from './__setup__/gate.ts';
import type { Line } from './__setup__/gate.ts';
import type { Result } from './__setup__/job.ts';
import { hostOf, shard } from './__setup__/shard.ts';
import type { Placed } from './__setup__/shard.ts';

// value: the mini's guests as the hub writes them: bench 2 unmarked, benches 3 and 4 marked, the macOS VM.
const hosts = [
    'development-linux-mini:16:1:linux-any',
    'tmp-bench4:8:0:linux-any+linux-marked',
    'tmp-bench3:4:1:linux-any+linux-marked',
    'tmp-desktop1-build:6:0:macos-marked',
].map(hostOf);

const overlap = (a: Placed, b: Placed): boolean => a.start < b.end && b.start < a.end;

describe('shard', () => {
    test('runs no two heavy jobs at once across the hosts of the mini', () => {
        // Given - four heavy jobs and three hosts that could take them
        const jobs = ['a', 'b', 'c', 'd'].map((id, at) => ({ class: 'linux-any' as const, heavy: true, id, seconds: 100 + at }));

        // When - they are cut
        const heavy = shard(jobs, hosts).placed;

        // Then - each pair of them is apart in time
        const pairs = heavy.flatMap((one, at) => heavy.slice(at + 1).map((other) => overlap(one, other)));
        expect(pairs.every((overlapping) => !overlapping)).toBe(true);
        expect(heavy).toHaveLength(4);
    });

    test('runs a light job beside a heavy one, on another host', () => {
        // Given - one heavy job and one light one
        const plan = shard(
            [
                { class: 'linux-any', heavy: true, id: 'oracle', seconds: 170 },
                { class: 'linux-any', heavy: false, id: 'lint', seconds: 40 },
            ],
            hosts,
        );

        // Then - both start at once, on two hosts
        expect(plan.placed.map((one) => [one.id, one.start])).toStrictEqual([
            ['oracle', 0],
            ['lint', 0],
        ]);
        expect(new Set(plan.placed.map((one) => one.host)).size).toBe(2);
    });

    test('never gives a job of a marked guest to bench 2, and names a job no host can take', () => {
        // Given - a marked Linux job, many of them, and a macOS job with no macOS host
        const marked = ['w1', 'w2', 'w3', 'w4'].map((id) => ({ class: 'linux-marked' as const, heavy: false, id, seconds: 60 }));
        const plan = shard([...marked, { class: 'macos-marked', heavy: true, id: 'mac', seconds: 900 }], hosts.slice(0, 3));

        // Then - the marked ones land on benches 3 and 4 alone, and the macOS one is unplaced
        expect(new Set(plan.placed.map((one) => one.host))).toStrictEqual(new Set(['tmp-bench4', 'tmp-bench3']));
        expect(plan.unplaced).toStrictEqual(['mac']);
    });

    test('gives a job to the host with the most free cores', () => {
        // Given - one light job
        const plan = shard([{ class: 'linux-any', heavy: false, id: 'lint', seconds: 40 }], hosts);

        // Then - bench 2, with 15 free cores, takes it
        expect(plan.placed[0]?.host).toBe('development-linux-mini');
    });
});

function ran(suite: string, exit: number): Result {
    return { commit: 'c', digest: undefined, exit, fixed: 'f', host: 'h', inputs: [], seconds: 3, suite, unkeyable: ['the cache is off'] };
}

describe('report', () => {
    const lines: Line[] = [
        { kind: 'hit', saved: 170, suite: 'oracle-skeleton' },
        { heavy: false, host: 'tmp-bench4', kind: 'run', suite: 'lint' },
    ];

    test('is green when every suite run exited 0, a reused pass counting as one', () => {
        // Then - the gate is 0
        expect(report(lines, new Map([['lint', ran('lint', 0)]])).exit).toBe(0);
    });

    test('is red for a suite that failed, one with no result and one no host took', () => {
        // Given - a red suite, then a missing result, then an unplaced suite
        const red = report(lines, new Map([['lint', ran('lint', 2)]]));
        const missing = report(lines, new Map());
        const unplaced = report([...lines, { kind: 'unplaced', suite: 'mac' }], new Map([['lint', ran('lint', 0)]]));

        // Then - each is red, and the last line says so
        expect([red.exit, missing.exit, unplaced.exit]).toStrictEqual([1, 1, 1]);
        expect(unplaced.text.at(-1)).toBe('gate=1 suites=3 reused=1 red=1');
    });
});
