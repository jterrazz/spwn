import { describe, expect, test } from 'vitest';

import { line } from './bench.ts';
import { passed, told } from './told.ts';

const FILE = '@yours/web-app';
const ENGINE = { open: true, pid: 41, since: '2026-12-30T09:00:00Z' };
const previewed = (digest: string) => ({
    coverable: true,
    digest,
    file: FILE,
    plugins: [{ admin: false, fetches: [], name: '@spwn/git', packages: [] }],
    steps: [{ does: 'install git', key: 'plugins', root: false, run: 'install git' }],
    unknown: [],
});

// value: the job of a file somebody can edit, once the engine said what it would do.
async function jobOf(preview: object) {
    const { engine, fleet } = told();
    const read = fleet.job?.(FILE);
    await passed();
    engine
        .of('engine.status')
        .at(-1)
        ?.tell(line({ answer: ENGINE }));
    engine.of('machinefile.preview').at(-1)?.tell(line(preview));
    return { asked: engine.of('machinefile.explain').length, job: await read };
}

describe('jobs', () => {
    test('the job of a file somebody can edit is what its preview says, and another text is another job', async () => {
        // Given - the same file previewed twice, edited in between
        const first = await jobOf({ answer: previewed('sha256:1') });
        const second = await jobOf({ answer: previewed('sha256:2') });

        // Then - its plugins are its tools, no value of it is asked one by one, and the two are never taken for one
        expect(first.job?.tools).toStrictEqual([{ name: '@spwn/git' }]);
        expect(first.job?.foreseen?.digest).toBe('sha256:1');
        expect(first.asked).toBe(0);
        expect(second.job?.snapshot).not.toBe(first.job?.snapshot);
    });

    test('a file somebody can edit has no job without its preview, so nothing is promised before its review', async () => {
        // Given - a preview the engine refused
        const failure = { code: 'library.broken', kind: 'conflict', when: 'the file is at fault' };

        // When - the job is read
        const { job } = await jobOf({ failure });

        // Then - there is none
        expect(job).toBeUndefined();
    });
});
