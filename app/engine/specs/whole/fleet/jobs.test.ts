import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, unmade } from '../__setup__/homes.ts';
import { call } from '../__setup__/life.ts';
import { doesOf, openedOver, outcome, said } from './__setup__/fleet.ts';

const jobs = [
    ['bookkeeper', 'Finance', 'calc', 'libreoffice-calc'],
    ['customer-support', 'Support', 'headset', 'agent-browser'],
    ['data-analyst', 'Research', 'chart', 'jupyterlab'],
    ['developer', 'Dev', 'code', 'build-essential'],
    ['video-editor', 'Video', 'film', 'hyperframes'],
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
            expect(JSON.parse(listed)).toMatchObject({
                answer: {
                    sources: [
                        {
                            source: 'spwn',
                            kinds: [
                                {
                                    kind: 'machinefile',
                                    files: jobs.map(([name, sector, icon]) => ({
                                        name: `@spwn/${name}`,
                                        summary: expect.stringMatching(/^.+\.$/u),
                                        tags: expect.arrayContaining([sector]),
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
                expect(outcome(run('library', 'validate', name))).toStrictEqual([0, '']);
                expect(outcome(run('machines', 'create', 'dev', '--from', name))).toStrictEqual([
                    0,
                    '',
                ]);
                expect(outcome(run('machines', 'start', 'dev'))).toStrictEqual([0, '']);
                expect(outcome(run('machinefile', 'validate', name, '--on', 'dev'))).toStrictEqual([
                    0,
                    '',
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
