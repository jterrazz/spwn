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

import { strict } from '../../../extension/strict.ts';
import { plan as planDocument } from '../../../machine/machinefile/contract/documents.ts';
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
    // his own folder, is read from the folder that holds it, by its own name, through the same door.
    test(
        'an absolute name is read from the folder that holds it, and nothing else of that folder is touched',
        absoluteFile,
    );

    // invariant: a file named by an absolute path extends a sibling and a file of a folder below it by the folder that
    // holds it, never by the project's: the owner's ~/proj/Machinefile extends the import draft beside it by its path.
    test(
        'an absolute name extends a sibling and a ./sub file from its own folder, and plans with their keys',
        siblingParents,
    );

    // invariant: a person may name a file, or a parent, wherever it is, by a link too: the plan says what is read out of
    // the folder named, and nothing when all of it is there.
    test(
        'a file read through a link, and a parent from another folder, are said by the plan',
        saidOutside,
    );

    test(
        'a parent out of the project is said for a file named by a relative path, and refused when it climbs there',
        saidOfRelative,
    );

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

async function absoluteFile(): Promise<void> {
    // Given - a Machinefile outside the project sits beside unrelated files
    const [on, outside] = await beside();
    const file = join(outside, 'Machinefile');
    const before = untouched(outside);

    const [exit, answered] = await on.run('machinefile', 'plan', '--on', 'dev', file);

    // Then - the plan identifies the absolute file and leaves its directory intact
    expect([exit, answered.includes(`"file":"${file}"`), untouched(outside)]).toStrictEqual([
        0,
        true,
        before,
    ]);
}

// value: what a plan says of the files it read, each by the key it says it of.
async function readOf(on: Awaited<ReturnType<typeof beside>>[0], file: string): Promise<unknown> {
    const [exit, answered] = await on.run('machinefile', 'plan', '--on', 'dev', file);
    expect(exit).toBe(0);
    return strict(answered, planDocument).notices ?? [];
}

async function saidOutside(): Promise<void> {
    // Given - a project link reaches a file outside the machine folder
    const [on, folder] = await beside();
    const [project, outside] = [on.project, folder].map((path) => realpathSync(path));
    symlinkSync(folder, join(on.project, 'Out'));
    lay(join(folder, 'Machinefile'), 'example: theirs\n');
    lay(join(on.project, 'machines', 'base.yaml'), 'example: ours\n');
    lay(join(on.project, 'machines', 'inside.yaml'), 'extends: base.yaml\n');
    lay(join(on.project, 'machines', 'above.yaml'), 'extends: ../Out/Machinefile\n');

    // When - read the link, a sibling extension and the parent through the link
    const [linked, inside, above] = [
        await readOf(on, join(on.project, 'Out', 'Machinefile')),
        await readOf(on, join(on.project, 'machines', 'inside.yaml')),
        await readOf(on, join(on.project, 'machines', 'above.yaml')),
    ];

    // Then - only the link and the external parent produce notices with the actual paths
    expect(linked).toStrictEqual([
        {
            key: '',
            says: `a link leads out of ${join(on.project, 'Out')}: the file read is ${outside}/Machinefile`,
        },
    ]);
    expect(inside).toStrictEqual([]);
    expect(above).toStrictEqual([
        {
            key: 'extends',
            says: `the file read as its parent is ${outside}/Machinefile, outside ${project}/machines`,
        },
    ]);
}

async function saidOfRelative(): Promise<void> {
    // Given - three project files name a local parent, an external parent and a climbing path
    const [on, folder] = await beside();
    const [project, outside] = [on.project, folder].map((path) => realpathSync(path));
    lay(join(folder, 'Machinefile'), 'example: theirs\n');
    lay(join(on.project, 'machines', 'base.yaml'), 'example: ours\n');
    lay(join(on.project, 'in.yaml'), `extends: ${on.project}/machines/base.yaml\n`);
    lay(join(on.project, 'out.yaml'), `extends: ${folder}/Machinefile\n`);
    const climbs = relative(on.project, join(folder, 'Machinefile'));
    lay(join(on.project, 'up.yaml'), `extends: ${climbs}\n`);

    // When - read both absolute parents and plan the relative escape
    const said = [await readOf(on, 'in.yaml'), await readOf(on, 'out.yaml')];
    const up = await on.run('machinefile', 'plan', '--on', 'dev', 'up.yaml');

    // Then - the absolute external path is reported and the climbing relative path is refused
    expect(said).toStrictEqual([
        [],
        [
            {
                key: 'extends',
                says: `the file read as its parent is ${outside}/Machinefile, outside ${project}`,
            },
        ],
    ]);
    expect(up).toStrictEqual([2, '', `machinefile.unreadable: system.outside: ${climbs}`]);
}

async function siblingParents(): Promise<void> {
    // Given - an external file extends sibling and nested files that shadow a project file
    const [on, outside] = await beside();
    const file = join(outside, 'Machinefile');
    lay(file, 'extends: [base.yaml, ./sub/child.yaml]\n');
    lay(join(outside, 'base.yaml'), 'example: theirs\n');
    lay(join(outside, 'sub', 'child.yaml'), 'extends: base.yaml\n');
    lay(join(outside, 'sub', 'base.yaml'), 'example: theirs\n');
    lay(join(on.project, 'base.yaml'), 'example: wrong\n');

    const [exit, answered, told] = await on.run('machinefile', 'plan', '--on', 'dev', file);

    // Then - the plan uses the keys from the file's own directory
    expect([exit, answered.includes('"does":"say theirs"'), told]).toStrictEqual([0, true, '']);
}
