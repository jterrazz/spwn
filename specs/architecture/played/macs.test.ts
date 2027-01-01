import { resolve } from 'node:path';

import { filesOnDisk } from '../../__setup__/files.ts';
import { fieldOf, listOf, parsed } from '../__setup__/fields.ts';

const root = resolve(import.meta.dir, '../../..');
const folder = '.github/workflows';

const ours =
    "(github.event_name != 'pull_request' || (github.event.pull_request.head.repo.full_name == github.repository";
const ready = '!github.event.pull_request.draft';

// value: the two lines hosted Macs are asked for in: the pull requests in one, `main` and the day in the other.
const lane = `mac-\${{ github.event_name == 'pull_request' && 'pull' || 'main' }}`;

// value: whether a job is for `main` and the day alone.
const alone = (job: string): boolean =>
    job.includes("\n        if: github.event_name != 'pull_request'\n");

// invariant: GitHub reads a job left out as a success, so one job on Linux waits for every Mac a pull request asks for,
// runs however they ended, a draft included, and passes only when each said success.
function answered(jobs: string, macs: readonly string[]): boolean {
    const asked = macs
        .filter((job) => !alone(job))
        .map((job) => /^ {4}(?<id>[a-z-]+):$/mu.exec(job)?.groups?.id ?? '');
    const answer = jobs.split(/^(?= {4}[a-z-]+:$)/mu).find((job) => job.startsWith('    macs:\n'));
    return (
        answer !== undefined &&
        answer.includes(`\n        needs: [${asked.join(', ')}]\n`) &&
        answer.includes(`\n        if: \${{ always() && ${ours})) }}\n`) &&
        answer.includes(`run: test "$MACS" = "${asked.map(() => 'success').join(' ')}"\n`) &&
        answer.includes(`MACS: \${{ join(needs.*.result, ' ') }}`) &&
        !answer.includes('continue-on-error')
    );
}

// value: what a workflow lacks for a Mac GitHub does not find to cost nobody anything.
function lacks(text: string): readonly string[] {
    const [started = '', jobs = ''] = text.split('\njobs:\n');
    const macs = jobs.split(/^(?= {4}[a-z-]+:$)/mu).filter((job) => /runs-on: macos-/u.test(job));
    if (macs.length === 0 || !/^ {4}pull_request:$/mu.test(started)) {
        return [];
    }
    const asked: readonly (readonly [string, boolean])[] = [
        ['a push of Markdown alone starts it', started.includes("paths-ignore: ['**/*.md']")],
        ['a pull request of Markdown alone starts it', started.includes("- '!**/*.md'\n    push:")],
        [
            'a Mac that hangs holds the others',
            macs.every((job) => /^ {8}timeout-minutes: \d+$/mu.test(job)),
        ],
        ['no day plays it again', /^ {4}schedule:\n {8}- cron: /mu.test(started)],
        [
            'a job asks for a Mac beside another of its line',
            macs.every((job) =>
                job.includes(
                    `        concurrency:\n            group: ${lane}\n            queue: max\n`,
                ),
            ),
        ],
        [
            "a fork's pull request asks for a Mac",
            macs.every((job) => alone(job) || job.includes(ours)),
        ],
        [
            'a draft asks for a Mac',
            macs.every((job) => alone(job) || job.includes(`${ours} && ${ready}))`)),
        ],
        [
            'a draft marked ready waits for a push',
            started.includes(
                '        types: [opened, synchronize, reopened, ready_for_review, converted_to_draft]\n',
            ),
        ],
        ['a Mac that never ran looks green', answered(jobs, macs)],
    ];
    return asked.filter(([, held]) => !held).map(([fault]) => fault);
}

describe('macs', () => {
    test('a pull request changing the seconds asks for Real only if another path needs it', () => {
        // Given - the ordered path filters of Real
        const workflow = parsed(filesOnDisk(root).read(`${folder}/real.yaml`));
        const event = fieldOf(workflow?.on, 'pull_request');
        const rules = listOf(fieldOf(event, 'paths')).map((path) => ({
            glob: new Bun.Glob(path.replace(/^!/u, '')),
            included: !path.startsWith('!'),
        }));
        const table = 'packages/test/route/seconds.txt';
        const runs = (...files: string[]): boolean =>
            files.some((file) => rules.findLast(({ glob }) => glob.match(file))?.included === true);

        // Then - a change to the router, the kernel or the workflow itself still asks for the guest
        expect(runs(table)).toBe(false);
        expect(runs(table, 'README.md')).toBe(false);
        expect(runs(table, 'packages/test/route/deal.ts')).toBe(true);
        expect(runs('packages/core/engine/system/contract/kernel.ts', table)).toBe(true);
        expect(runs(table, '.github/workflows/real.yaml')).toBe(true);
    });

    test('a workflow that asks for a Mac asks for one at a time in its line, never for Markdown, a fork nor a draft, and again each day', () => {
        // Given - the workflows, and one of a Mac that says nothing of the kind
        const files = filesOnDisk(root);
        const found = files
            .list(folder)
            .map(({ name }) => [name, lacks(files.read(`${folder}/${name}`) ?? '')] as const);
        const bare =
            'on:\n    pull_request:\n        branches: [main]\n\njobs:\n    a:\n        runs-on: macos-26\n';

        // Then - none lacks a thing, the two that ask for a Mac are read, and the bare one lacks all nine
        expect(found.filter(([, missing]) => missing.length > 0)).toStrictEqual([]);
        expect(found.map(([name]) => name)).toContain('mac.yaml');
        expect(found.map(([name]) => name)).toContain('real.yaml');
        expect(lacks(bare)).toHaveLength(9);
    });

    test('a Mac nobody answers for, an answer left out with it, and a draft that asks for one are each named', () => {
        // Given - the workflow with one line of it changed, for each
        const mac = filesOnDisk(root).read(`${folder}/mac.yaml`) ?? '';
        const changed = [
            ['needs: [apps, shipped]', 'needs: [apps]'],
            ['always() && ', ''],
            ['"success success"', '"skipped skipped"'],
            [` && ${ready}`, ''],
            [', ready_for_review', ''],
        ].map(([from = '', to = '']) => lacks(mac.replace(from, to)));

        // Then - each is named
        expect(changed).toStrictEqual([
            ['a Mac that never ran looks green'],
            ['a Mac that never ran looks green'],
            ['a Mac that never ran looks green'],
            ['a draft asks for a Mac'],
            ['a draft marked ready waits for a push'],
        ]);
    });
});
