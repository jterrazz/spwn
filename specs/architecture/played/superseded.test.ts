import { resolve } from 'node:path';

import { filesOnDisk } from '../../__setup__/files.ts';

const root = resolve(import.meta.dir, '../../..');
const folder = '.github/workflows';

// value: the group of a run: one for each pull request, whose new head ends the run before it, and one of its own for
// any other run, which nothing can end.
const own = `
concurrency:
    group: \${{ github.workflow }}-\${{ github.event.pull_request.number || github.run_id }}
    cancel-in-progress: true
`;

// value: the group of the workflow Mac, whose Linux jobs serve its Macs alone: the same for a pull request, and the branch
// for any other run, where a started run is never ended and a newer one takes the place of the one that waits.
const queued = `
concurrency:
    group: \${{ github.workflow }}-\${{ github.event.pull_request.number || github.ref }}
    cancel-in-progress: \${{ github.event_name == 'pull_request' }}
`;

// value: what a workflow says that leaves the run of an old head going, or ends a run that must finish.
function faults(text: string): readonly string[] {
    const [head = ''] = text.split('\njobs:\n');
    const asked = /^ {4}pull_request:$/mu.test(head);
    const mac = /^name: Mac$/mu.test(head);
    const group = [own, queued].find((form) => head.includes(form));
    const others = /cancel-in-progress: (?!false$)/mu.test(text.replace(group ?? '', ''));
    return [
        ...(asked && group === undefined ? ['the run of an old head goes on'] : []),
        ...((!asked && group !== undefined) || (!mac && group === queued) || others
            ? ['a run that must finish can be ended']
            : []),
        ...(mac && group === own ? ['each run of main waits alone for a Mac'] : []),
    ];
}

describe('superseded', () => {
    test('a new head ends the runs of the pull request before it, and no other run that started is ever ended', () => {
        // Given - every workflow, and their names, which part their groups
        const read = filesOnDisk(root);
        const texts = read
            .list(folder)
            .map(({ name }) => [name, read.read(`${folder}/${name}`) ?? ''] as const);
        const names = texts.map(([, text]) => /^name: (?<name>.+)$/mu.exec(text)?.groups?.name);

        // Then - none has a fault, the three of a pull request and the release are read, and no two share a name
        expect(
            texts.flatMap(([name, text]) => faults(text).map((fault) => `${name}: ${fault}`)),
        ).toStrictEqual([]);
        expect(texts.map(([name]) => name).toSorted()).toStrictEqual([
            'check.yaml',
            'mac.yaml',
            'publish.yaml',
            'real.yaml',
        ]);
        expect(new Set(names).size).toBe(texts.length);
    });

    test('a pull request without a group, a group shared by main, and a release that can be ended are each named', () => {
        // Given - one workflow for each
        const asked = 'on:\n    pull_request:\n';
        const shared = own.replace(
            'github.event.pull_request.number || github.run_id',
            'github.ref',
        );

        // Then - each is named
        expect(faults(`${asked}\njobs:\n`)).toStrictEqual(['the run of an old head goes on']);
        expect(faults(`${asked}${shared}\njobs:\n`)).toStrictEqual([
            'the run of an old head goes on',
            'a run that must finish can be ended',
        ]);
        expect(faults(`on:\n    push:\n${own}\njobs:\n`)).toStrictEqual([
            'a run that must finish can be ended',
        ]);

        expect(
            faults(`on:\n    push:\nconcurrency:\n    cancel-in-progress: \${{ true }}\n\njobs:\n`),
        ).toStrictEqual(['a run that must finish can be ended']);
    });

    test('only Mac waits by branch, and it is named when each of its runs waits alone', () => {
        // Given - one workflow for each
        const asked = 'on:\n    pull_request:\n';

        // Then - the group of a branch is Mac's, and no other's
        expect(faults(`name: Mac\n${asked}${queued}\njobs:\n`)).toStrictEqual([]);
        expect(faults(`name: Real\n${asked}${queued}\njobs:\n`)).toStrictEqual([
            'a run that must finish can be ended',
        ]);
        expect(faults(`name: Mac\n${asked}${own}\njobs:\n`)).toStrictEqual([
            'each run of main waits alone for a Mac',
        ]);
    });
});
