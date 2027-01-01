import { describe, expect, test } from 'vitest';

import type { Operation } from '../../../../../application/fleet/model.ts';
import { changed, FLEET, line } from './bench.ts';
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
    values: [
        { from: FILE, key: 'image', value: '@spwn/ubuntu-24.04' },
        { from: FILE, key: 'size', value: { cpus: 6, memory: '4G' } },
    ],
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

const GUEST = { id: 'm1', name: 'domekitchen-linux', state: 'running' };
const claim: Operation = {
    cancellable: false,
    id: 'creating',
    label: 'Creating',
    spawn: true,
    started: 1,
    step: 0,
    stepStarted: 1,
    steps: [],
    target: 'm1',
};
const made = {
    ...claim,
    call: 'machines.create',
    ended: 3,
    state: 'done',
    target: { kind: 'machine', name: 'm1' },
};

const FOLLOWED = { file: FILE, matches: false, source: '@yours' };

// value: whether a machine still is the one a job was pressed for, `meanwhile` happening as the last facts are read.
async function verified(
    meanwhile: (engine: ReturnType<typeof told>['engine']) => Promise<void>,
    files: readonly object[] = [FOLLOWED],
): Promise<boolean | undefined> {
    const { engine, fleet } = told();
    const tell = (call: string, answer: unknown): void => {
        engine.of(call).at(-1)?.tell(line({ answer }));
    };
    const readOnce = async (): Promise<void> => {
        await passed();
        tell('engine.status', ENGINE);
        tell('machinefile.preview', previewed('sha256:1'));
        await passed();
    };
    const reading = fleet.job?.(FILE);
    await readOnce();
    const job = await reading;
    const verdict = job && fleet.verify?.(job, GUEST, claim);
    await readOnce();
    tell('machinefile.list', { files, machine: 'm1' });
    await passed();
    tell('machines.show', GUEST);
    await passed();
    await meanwhile(engine);
    tell('operations.list', { operations: [made] });
    return await verdict;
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

    test('the job of a file somebody can edit says the size it writes, and that it was previewed', async () => {
        // Given - a file whose preview tells its image and its size
        const { job } = await jobOf({ answer: previewed('sha256:1') });

        // Then - both are the defaults of the sheet
        expect(job?.previewed).toBe(true);
        expect(job?.defaults).toStrictEqual({ cpus: '6', image: 'ubuntu-24.04', memory: '4G' });
    });

    test('a machine that changed while the last facts were read is not the one that was pressed', async () => {
        // Given - the same facts, once with nothing in between, once with the machine gone from the list
        const same = await verified(passed);
        const gone = await verified(async (engine) => {
            const machines = FLEET.machines.filter((one) => one.id !== 'm1');
            await changed(engine, 'machines.list', { answer: { machines } });
            await passed();
        });

        // Then - only the first is verified
        expect([same, gone]).toStrictEqual([true, false]);
    });

    test.each([
        ['the same file of another source', [{ ...FOLLOWED, source: 'spwn' }]],
        ['another file', [{ ...FOLLOWED, file: '@yours/other' }]],
        ['two files', [FOLLOWED, FOLLOWED]],
        ['no file', []],
    ])('a machine that follows %s is not the one that was pressed', async (_, files) => {
        // Given - the machine as it was asked, whose files are not the one of the job
        const verdict = await verified(passed, files);

        // Then - nothing is set up on it
        expect(verdict).toBe(false);
    });
});
