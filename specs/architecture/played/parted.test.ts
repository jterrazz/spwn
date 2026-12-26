import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const check = readFileSync(
    join(resolve(import.meta.dir, '../../..'), '.github/workflows/check.yaml'),
    'utf8',
);

// value: one job of a workflow, and its text.
type Block = { readonly id: string; readonly text: string };

function blocksOf(workflow: string): readonly Block[] {
    const [, jobs = ''] = workflow.split('\njobs:\n');
    return jobs
        .split(/^(?= {4}[a-z-]+:$)/mu)
        .map((text) => ({ id: /^ {4}(?<id>[a-z-]+):$/mu.exec(text)?.groups?.id ?? '', text }))
        .filter(({ id }) => id !== '');
}

const waitedBy = (text: string): readonly string[] =>
    (/^ {8}needs: \[(?<needs>[^\]]*)\]$/mu.exec(text)?.groups?.needs ?? '')
        .split(', ')
        .filter((one) => one !== '');

// invariant: a check in parts answers under one name: the job `<id>` waits for every job `<id>-<part>`, runs however they
// ended, and its first step passes only when each of them said success; a job of parts names each of them once, from 1 to
// the count its command divides by. What this names is a part that could be red, or never run, under a green check.
function unanswered(workflow: string): readonly string[] {
    const blocks = blocksOf(workflow);
    const parts = blocks.filter(({ id }) => blocks.some((other) => id.startsWith(`${other.id}-`)));
    const heads = blocks.filter(({ id }) => parts.some((part) => part.id.startsWith(`${id}-`)));
    return [
        ...heads.flatMap(({ id, text }) => {
            const needs = waitedBy(text);
            const each = needs.map(() => 'success').join(' ');
            const first = `        steps:\n            - run: test "$PARTS" = "${each}"\n              env:\n                  PARTS: \${{ join(needs.*.result, ' ') }}\n`;
            return [
                ...parts
                    .filter((part) => part.id.startsWith(`${id}-`) && !needs.includes(part.id))
                    .map((part) => `${id} does not wait for ${part.id}`),
                ...(text.includes('\n        if: always()\n')
                    ? []
                    : [`${id} is left out when a part of it is red`]),
                ...(text.includes(first)
                    ? []
                    : [`${id} does not first ask that each of its parts said success`]),
            ];
        }),
        ...blocks
            .filter(({ text }) => text.includes('matrix.part'))
            .filter(({ text }) => {
                const [, of = '0'] =
                    /PART=\$\{\{ matrix\.part \}\}\/(?<of>\d+)$/mu.exec(text) ?? [];
                const all = Array.from({ length: Number(of) }, (_, index) => String(index + 1));
                return (
                    all.length === 0 ||
                    !text.includes(`\n                part: [${all.join(', ')}]\n`) ||
                    text.includes('continue-on-error')
                );
            })
            .map(({ id }) => `${id} does not run each of its parts once`),
    ];
}

describe('parted', () => {
    test('only the browser stories and report readers ask for a smaller toolchain', () => {
        // Given - the tools each part of Check asks for
        const jobs = blocksOf(check);
        const reduced = jobs.flatMap(({ id, text }) => {
            const setup = /run: bash \.github\/release\/setup\.sh (?<tools>\w+)$/mu.exec(text);
            return setup === null ? [] : [[id, setup.groups?.tools]];
        });
        const reports = jobs.find(({ id }) => id === 'stories')?.text ?? '';

        // Then - native builds keep both targets and the window report uses Node's own modules
        expect(reduced).toStrictEqual([
            ['test', 'javascript'],
            ['stories-played', 'javascript'],
            ['stories', 'node'],
        ]);
        expect(reports).toContain('run: make stories-ran');
        expect(reports).not.toContain('pnpm install');
    });

    test('the checks Test and Stories each answer for every part of theirs', () => {
        // Given - the workflow of a pull request

        // Then - it holds the two answers and their parts, and none could be red under a green one
        expect(check).toMatch(/^ {4}test:\n {8}name: Test\n {8}needs: /mu);
        expect(check).toMatch(/^ {4}stories:\n {8}name: Stories\n {8}needs: /mu);
        expect(unanswered(check)).toStrictEqual([]);
    });

    test('a part nobody waits for, an answer left out with its parts, and a part never run are each named', () => {
        // Given - the workflow with one line of it changed, for each way a red part could stay unseen
        const changed = [
            ['needs: [test-bun, test-cli, test-members]', 'needs: [test-bun, test-cli]'],
            ['        if: always()\n        runs-on', '        runs-on'],
            ['"success success success"', '"success success"'],
            ['part: [1, 2, 3, 4]', 'part: [1, 2, 3]'],
        ].map(([from = '', to = '']) => unanswered(check.replace(from, to)));

        // Then - each is named
        expect(changed).toStrictEqual([
            [
                'test does not wait for test-members',
                'test does not first ask that each of its parts said success',
            ],
            ['test is left out when a part of it is red'],
            ['test does not first ask that each of its parts said success'],
            ['test-bun does not run each of its parts once'],
        ]);
    });
});
