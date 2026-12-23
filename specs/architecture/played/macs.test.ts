import { resolve } from 'node:path';

import { filesOnDisk } from '../../__setup__/files.ts';

const root = resolve(import.meta.dir, '../../..');
const folder = '.github/workflows';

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
            'a job asks for a Mac beside another',
            macs.every((job) =>
                job.includes(
                    '        concurrency:\n            group: mac\n            queue: max\n',
                ),
            ),
        ],
        [
            "a fork's pull request asks for a Mac",
            macs.every((job) =>
                /if: .*github\.event_name (?:== 'schedule'\n|!= 'pull_request' \|\| github\.event\.pull_request\.head\.repo\.full_name == github\.repository\W)/u.test(
                    job,
                ),
            ),
        ],
    ];
    return asked.filter(([, held]) => !held).map(([fault]) => fault);
}

describe('macs', () => {
    test('a workflow that asks for a Mac asks for one at a time, never for Markdown nor for a fork, and again each day', () => {
        // Given - the workflows, and one of a Mac that says nothing of the kind
        const files = filesOnDisk(root);
        const found = files
            .list(folder)
            .map(({ name }) => [name, lacks(files.read(`${folder}/${name}`) ?? '')] as const);
        const bare =
            'on:\n    pull_request:\n        branches: [main]\n\njobs:\n    a:\n        runs-on: macos-26\n';

        // Then - none lacks a thing, the two that ask for a Mac are read, and the bare one lacks all six
        expect(found.filter(([, missing]) => missing.length > 0)).toStrictEqual([]);
        expect(found.map(([name]) => name)).toContain('mac.yaml');
        expect(found.map(([name]) => name)).toContain('real.yaml');
        expect(lacks(bare)).toHaveLength(6);
    });
});
