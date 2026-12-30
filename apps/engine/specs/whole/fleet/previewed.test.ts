import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, unmade } from '../__setup__/homes.ts';
import { dataOf, digestOf, doesOf, openedOver, outcome, said } from './__setup__/fleet.ts';

const jobs = ['bookkeeper', 'data-analyst', 'developer', 'reverse-engineer', 'video-editor'];

afterAll(async () => {
    await unmade();
});

// value: the names a preview says of one kind, or the words of its unknown parts.
function saidOf(stdout: string, list: string, field: string): readonly unknown[] {
    const rows = dataOf(stdout, list);
    return (Array.isArray(rows) ? rows : []).map((one: unknown) =>
        typeof one === 'object' && one !== null ? (Reflect.get(one, field) as unknown) : undefined,
    );
}

describe('previewed', () => {
    // invariant: each job the store ships is previewed whole before any machine exists, and the plan of the machine the
    // same press creates from it is covered, to the step.
    test.each(jobs)(
        'the job %s is previewed with no machine, and the plan of its new machine is covered',
        async (job) => {
            // Given - an isolated fleet with just the Ubuntu image, whose guest says it is Ubuntu 24.04
            const { engine, place } = await openedOver('linux');
            const image = join(place.machines, 'vms', 'ubuntu-24.04');
            mkdirSync(image, { mode: 0o700 });
            writeFileSync(join(image, 'config.json'), '{"os":"linux"}', { mode: 0o600 });
            // invariant: a fresh Linux guest holds no path a plugin looks for, as `/System/Library/Fonts`; the emulated
            // one answers yes to any program it does not hold, so `test` is given to it.
            writeFileSync(join(place.machines, 'programs', 'test'), 'exit 1\n', { mode: 0o700 });
            const run = (...args: readonly string[]) => said(place, args);
            const file = `@spwn/${job}`;
            try {
                // When - it is previewed, created with that preview and started, and its plan held to it
                const seen = run('machinefile', 'preview', file, '--json');
                const digest = digestOf(seen.stdout);
                const made = [
                    run(
                        'machines',
                        'create',
                        'dev',
                        '--from',
                        file,
                        '--preview',
                        digest,
                        '--press',
                        job,
                    ),
                    run('machines', 'start', 'dev'),
                ];
                const held = run(
                    'machinefile',
                    'covered',
                    digest,
                    '--on',
                    'dev',
                    '--press',
                    job,
                    '--json',
                );
                const planned = run('machinefile', 'plan', '--on', 'dev', '--json');

                // Then - nothing differs, every step of the plan was shown, and nothing is left unread but its versions
                expect([seen, ...made, held, planned].map(outcome)).toStrictEqual(
                    Array.from({ length: 5 }, () => [0, '']),
                );
                expect([
                    ...['differences', 'absent', 'covered'].map((one) => dataOf(held.stdout, one)),
                    doesOf(planned.stdout).length,
                ]).toStrictEqual([[], [], true, doesOf(seen.stdout).length]);
                expect(doesOf(planned.stdout).length).toBeGreaterThan(5);
                const named = new Set(
                    ['plugins', 'sources'].flatMap((one) => saidOf(seen.stdout, one, 'name')),
                );
                const expected = ['@spwn/job-workspace', '@spwn/job-base'];
                if (job === 'reverse-engineer') {
                    expected.push(
                        '@spwn/job-rea',
                        '@spwn/job-ghidra',
                        '@spwn/job-formats',
                        '@spwn/reverse-engineer-sample',
                    );
                }
                expect(expected.filter((one) => !named.has(one))).toStrictEqual([]);
                expect([
                    dataOf(seen.stdout, 'coverable'),
                    ...saidOf(seen.stdout, 'unknown', 'kind'),
                ]).toStrictEqual([true, 'chosen', 'held']);
            } finally {
                await engine.stdin.end();
                await endedWithin(engine);
            }
        },
        120_000,
    );
});
