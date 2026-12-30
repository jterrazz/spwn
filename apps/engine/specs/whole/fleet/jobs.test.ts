import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, unmade } from '../__setup__/homes.ts';
import { call } from '../__setup__/life.ts';
import { doesOf, openedOver, outcome, said } from './__setup__/fleet.ts';

const promises = {
    bookkeeper: 'Match receipts to bank statements and list what does not add up.',
    'data-analyst': 'Explore your data, answer questions and draw charts you can share.',
    developer: 'Write code, run its tests and review changes before they ship.',
    'reverse-engineer': 'Compare builds with REA and explain how a feature changed.',
    'video-editor': 'Turn pictures and clips into short videos with captions.',
};

// value: the skills each job shows a person.
const cando = {
    bookkeeper: ['reconciliation', 'journal-entry-prep', 'close-management', 'xlsx', 'pdf'],
    'data-analyst': [
        'explore-data',
        'write-query',
        'statistical-analysis',
        'data-visualization',
        'validate-data',
    ],
    developer: [
        'test-driven-development',
        'systematic-debugging',
        'verification-before-completion',
        'code-review',
        'testing-strategy',
    ],
    'reverse-engineer': [
        'reverse-engineer-anything',
        'systematic-debugging',
        'verification-before-completion',
        'code-review',
        'testing-strategy',
    ],
    'video-editor': ['hyperframes', 'hyperframes-cli', 'hyperframes-registry'],
};

const jobs = [
    [
        'bookkeeper',
        'Finance',
        'calc',
        'libreoffice-calc',
        ['Accounting', 'Receipts', 'Spreadsheets'],
    ],
    ['data-analyst', 'Research', 'chart', 'jupyter-lab', ['Data', 'Python', 'Notebooks']],
    ['developer', 'Dev', 'code', 'build-essential', ['GitHub', 'Docker', 'Linux']],
    ['reverse-engineer', 'Dev', 'search', 'abigail-tools', ['REA', 'Binaries', 'Formats']],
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
                                        summary: promises[name],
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

    test('each built-in job says on the wire what it can do, in the order it installs it', async () => {
        // Given - the program with its embedded store and no project
        const { engine, place } = await openedOver('linux');
        try {
            // When - each job is shown
            const shown = await Promise.all(
                Object.keys(cando).map(async (name) => {
                    const answer: unknown = JSON.parse(
                        await call(
                            place,
                            `{"call":"library.show","input":{"name":"@spwn/${name}"}}`,
                        ),
                    );
                    return answer;
                }),
            );

            // Then - the skills of its card, and nothing it does not install
            expect(shown).toMatchObject(
                Object.values(cando).map((skills) => ({
                    answer: { skills: skills.map((name) => ({ name })) },
                })),
            );
            expect(shown[Object.keys(cando).indexOf('reverse-engineer')]).toMatchObject({
                answer: {
                    skills: [
                        { summary: 'Explain what changed between two releases of your project.' },
                        { summary: 'Find the cause of a bug before changing anything.' },
                        { summary: 'Check that a change really works before calling it done.' },
                        { summary: 'Review a change for correctness, security and clarity.' },
                        { summary: 'Plan which tests a project needs.' },
                    ],
                },
            });
        } finally {
            await engine.stdin.end();
            await endedWithin(engine);
        }
    }, 30_000);

    test.each(jobs)(
        '%s creates a Linux machine from the Library and plans its tools',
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
                const steps = doesOf(planned.stdout).join('\n');
                expect(
                    ['Downloads: Ubuntu', '~/.local/share/job-sample/', tool].filter(
                        (text) => !steps.includes(text),
                    ),
                ).toStrictEqual([]);
                expect(planned.stdout).not.toMatch(
                    /refs\/heads\/master|bun\.sh\/install|mise\.run|astral\.sh\/uv\/install|claude\.ai\/install/u,
                );
            } finally {
                await engine.stdin.end();
                await endedWithin(engine);
            }
        },
        120_000,
    );
});
