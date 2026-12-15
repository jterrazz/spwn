import { example } from '@spwn/extensions/example';
import { settled } from '@spwn/test/double';
import {
    linkSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    renameSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { Worker } from 'node:worker_threads';

import { fleet, released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';

// value: what a folder outside the project holds, a Machinefile the project must never read: its plan would say it.
const stolen = 'example: stolen\n';

// value: what the plan of the project's own Machinefile starts with.
const ours =
    '{"machine":"dev","file":"Machinefile","steps":[{"key":"example","does":"say ours","run":"motd"}],"digest":"';

// value: what a thread of its own runs beside the plans: the folder `conf` of the project swapped for a link out and
// back until the proof says stop or a swap fails, each swap counted in the second word the two threads share.
const swapping = `
const { renameSync, symlinkSync, unlinkSync } = require('node:fs');
const { join } = require('node:path');
const { workerData } = require('node:worker_threads');
const conf = join(workerData.project, 'conf');
const kept = join(workerData.project, 'kept');
const words = new Int32Array(workerData.shared);
try {
    while (Atomics.load(words, 0) === 0) {
        renameSync(conf, kept);
        symlinkSync(join(workerData.outside, 'conf'), conf);
        unlinkSync(conf);
        renameSync(kept, conf);
        Atomics.add(words, 1, 1);
    }
} catch {}
`;

const outsides: string[] = [];

afterEach(settled);

function lay(at: string, content: string): void {
    mkdirSync(dirname(at), { recursive: true });
    writeFileSync(at, content);
}

// value: a project beside a folder outside it, both made for the run; the project holds a Machinefile of its own.
async function beside(): Promise<readonly [Fleet, string]> {
    const on = await fleet([{ name: 'dev', running: true }], { extensions: [example()] });
    const temporary = realpathSync(tmpdir());
    const outside = mkdtempSync(join(temporary, 'outside-'));
    outsides.push(outside);
    lay(join(on.project, 'Machinefile'), 'example: ours\n');
    lay(join(outside, 'Machinefile'), stolen);
    lay(join(outside, 'conf', 'Machinefile'), stolen);
    return [on, outside];
}

// value: whatever the outside holds, read again after the story.
function untouched(outside: string): readonly string[] {
    return ['Machinefile', 'conf/Machinefile'].map((name) =>
        readFileSync(join(outside, name), 'utf8'),
    );
}

describe('project', () => {
    afterEach(async () => {
        await released();
        for (const folder of outsides.splice(0)) {
            rmSync(folder, { force: true, recursive: true });
        }
    });

    test.each([
        [
            'a name that climbs out',
            (project: string, outside: string): string =>
                relative(project, join(outside, 'Machinefile')),
            'system.outside',
        ],
        [
            'a link out',
            (project: string, outside: string): string => {
                symlinkSync(join(outside, 'Machinefile'), join(project, 'linked.yaml'));
                return 'linked.yaml';
            },
            'system.link',
        ],
        [
            'a second name of a file outside',
            (project: string, outside: string): string => {
                linkSync(join(outside, 'Machinefile'), join(project, 'hard.yaml'));
                return 'hard.yaml';
            },
            'system.two-names',
        ],
    ] as const)(
        'testAProjectStaysInsideItsFolder: %s is refused, and nothing outside is read',
        async (_does, laid, says) => {
            // Given - a project beside a folder outside it, and a name that reaches out
            const [on, outside] = await beside();
            const file = laid(on.project, outside);

            // When - the file is planned
            const said = await on.run('machinefile', 'plan', '--on', 'dev', file);

            // Then - it is refused in the words of the API, and the outside is as it was
            const after = untouched(outside);
            expect([said, after]).toStrictEqual([
                [2, '', `machinefile.unreadable: ${says}: ${file}`],
                [stolen, stolen],
            ]);
        },
    );

    // invariant: a Machinefile named by an absolute path, the one the command line makes of a path the owner typed in
    // his own folder, is read from the folder that holds it, by its own name, through the same door (E2E-FIX-A #1).
    test('an absolute name is read from the folder that holds it, and nothing else of that folder is touched', async () => {
        // Given - a project beside a folder outside it that holds a Machinefile
        const [on, outside] = await beside();
        const file = join(outside, 'Machinefile');
        const before = untouched(outside);

        // When - the file is planned by its absolute name
        const [exit, answered] = await on.run('machinefile', 'plan', '--on', 'dev', file);

        // Then - it is planned as written, its file named as given, and the folder is as it was
        expect([exit, answered.includes(`"file":"${file}"`), untouched(outside)]).toStrictEqual([
            0,
            true,
            before,
        ]);
    });

    // invariant: a file named by an absolute path extends a sibling and a file of a folder below it by the folder that
    // holds it, never by the project's: the owner's ~/proj/Machinefile extends the import draft beside it by its path.
    test('an absolute name extends a sibling and a ./sub file from its own folder, and plans with their keys', async () => {
        // Given - a Machinefile outside the project extending a sibling and a ./sub file, the project's own saying otherwise
        const [on, outside] = await beside();
        const file = join(outside, 'Machinefile');
        lay(file, 'extends: [base.yaml, ./sub/child.yaml]\n');
        lay(join(outside, 'base.yaml'), 'example: theirs\n');
        lay(join(outside, 'sub', 'child.yaml'), 'extends: base.yaml\n');
        lay(join(outside, 'sub', 'base.yaml'), 'example: theirs\n');
        lay(join(on.project, 'base.yaml'), 'example: wrong\n');

        // When - the file is planned by its absolute name
        const [exit, answered, told] = await on.run('machinefile', 'plan', '--on', 'dev', file);

        // Then - it plans with the key its parents beside it give
        expect([exit, answered.includes('"does":"say theirs"'), told]).toStrictEqual([0, true, '']);
    });

    test('testAProjectStaysInsideItsFolder: a folder swapped for a link out and back while its file is read never lets one through', async () => {
        // Given - a project whose folder conf holds a Machinefile, and a thread that swaps conf for a link out and back
        const [on, outside] = await beside();
        lay(join(on.project, 'conf', 'Machinefile'), 'example: ours\n');
        const shared = new SharedArrayBuffer(8);
        const worker = new Worker(swapping, {
            eval: true,
            workerData: { outside, project: on.project, shared },
        });
        const ended = new Promise<void>((resolve) => {
            worker.once('exit', () => {
                resolve();
            });
        });
        await new Promise<void>((resolve) => {
            worker.once('online', () => {
                resolve();
            });
        });

        // When - 500 plans read the file while the folder is swapped
        let through = 0;
        for (let at = 0; at < 500; at += 1) {
            const [, answered, refused] = await on.run(
                'machinefile',
                'plan',
                '--on',
                'dev',
                'conf/Machinefile',
            );
            if (`${answered}${refused}`.includes('stolen')) {
                through += 1;
            }
        }
        const words = new Int32Array(shared);
        Atomics.store(words, 0, 1);
        await ended;

        // Then - no plan read the file outside, the folder was swapped, and the outside is as it was
        const after = untouched(outside);
        expect([through, Atomics.load(words, 1) > 0, after]).toStrictEqual([
            0,
            true,
            [stolen, stolen],
        ]);
    });

    test('testAProjectStaysInsideItsFolder: the folder of the project swapped for a link after the program started is still the folder it opened', async () => {
        // Given - a composed core whose project folder is then moved and replaced by a link out
        const [on, outside] = await beside();
        renameSync(on.project, `${on.project}.moved`);
        symlinkSync(outside, on.project);

        // When - the project's Machinefile is planned
        const [exit, answered, refused] = await on.run(
            'machinefile',
            'plan',
            '--on',
            'dev',
            'Machinefile',
        );

        // Then - the folder it opened is read, and the outside is as it was
        const after = untouched(outside);
        expect([exit, answered.startsWith(ours), refused, after]).toStrictEqual([
            0,
            true,
            '',
            [stolen, stolen],
        ]);
    });

    test('testAProjectStaysInsideItsFolder: a file of the project is still read by its name below the folder', async () => {
        // Given - a project with its own Machinefile
        const [on] = await beside();

        // When - it is planned
        const [exit, answered, refused] = await on.run(
            'machinefile',
            'plan',
            '--on',
            'dev',
            'Machinefile',
        );

        // Then - its plan says ours
        expect([exit, answered.startsWith(ours), refused]).toStrictEqual([0, true, '']);
    });
});
