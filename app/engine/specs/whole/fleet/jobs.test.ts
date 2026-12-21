import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, unmade } from '../__setup__/homes.ts';
import { call } from '../__setup__/life.ts';
import { doesOf, openedOver, outcome, said } from './__setup__/fleet.ts';

const jobs = [
    [
        'bookkeeper',
        'Finance',
        'calc',
        'libreoffice-calc',
        ['Accounting', 'Receipts', 'Spreadsheets'],
    ],
    [
        'customer-support',
        'Support',
        'headset',
        'agent-browser',
        ['Help desk', 'Browser', 'Writing'],
    ],
    ['data-analyst', 'Research', 'chart', 'jupyterlab', ['Data', 'Python', 'Notebooks']],
    ['developer', 'Dev', 'code', 'build-essential', ['GitHub', 'Docker', 'Linux']],
    ['video-editor', 'Video', 'film', 'hyperframes', ['HyperFrames', 'FFmpeg', 'Captions']],
] as const;

afterAll(async () => {
    await unmade();
});

describe('jobs', () => {
    test('the built-in jobs carry their sector, tags, icon and evidence on the wire', async () => {
        // Given - the program with its embedded store and no project
        const { engine, place } = await openedOver('linux');
        try {
            const listed = await call(
                place,
                '{"call":"library.list","input":{"source":"spwn","kind":"machinefile"}}',
            );

            // Then - every job has its own sentence and sector and none claims a verified VM
            const sentence: unknown = expect.stringMatching(/^.+\.$/u);
            expect(JSON.parse(listed)).toMatchObject({
                answer: {
                    sources: [
                        {
                            source: 'spwn',
                            kinds: [
                                {
                                    kind: 'machinefile',
                                    files: jobs.map(([name, sector, icon, , tags]) => ({
                                        name: `@spwn/${name}`,
                                        summary: sentence,
                                        tags: [sector, ...tags],
                                        sector,
                                        icon,
                                        accounts: { claude: 'vault:claude-token' },
                                        system: 'linux',
                                        proof: 'preview',
                                    })),
                                },
                            ],
                        },
                    ],
                },
            });
        } finally {
            await engine.stdin.end();
            await endedWithin(engine);
        }
    }, 30_000);

    test.each(jobs)(
        '%s creates a Linux machine from its own defaults and plans its tools',
        async (job, _sector, _icon, tool) => {
            // Given - an isolated fleet with just the Ubuntu image
            const { engine, place } = await openedOver('linux');
            const image = join(place.machines, 'vms', 'ubuntu-24.04');
            mkdirSync(image, { mode: 0o700 });
            writeFileSync(join(image, 'config.json'), '{"os":"linux"}', { mode: 0o600 });
            const name = `@spwn/${job}`;
            try {
                const run = (...args: readonly string[]) => said(place, args);
                const validated = outcome(run('library', 'validate', name));
                const created = outcome(run('machines', 'create', 'dev', '--from', name));
                const started = outcome(run('machines', 'start', 'dev'));
                const checked = outcome(run('machinefile', 'validate', name, '--on', 'dev'));
                const success = [0, ''] as const;
                expect([validated, created, started, checked]).toStrictEqual([
                    success,
                    success,
                    success,
                    success,
                ]);
                const planned = run('machinefile', 'plan', '--on', 'dev', '--json');

                // Then - the untouched file plans against its new machine
                expect(outcome(planned)).toStrictEqual([0, '']);
                expect(JSON.parse(planned.stdout)).toMatchObject({
                    data: { file: name, machine: 'dev' },
                });
                expect(doesOf(planned.stdout).some((step) => step.includes(tool))).toBe(true);
            } finally {
                await engine.stdin.end();
                await endedWithin(engine);
            }
        },
        120_000,
    );
});
