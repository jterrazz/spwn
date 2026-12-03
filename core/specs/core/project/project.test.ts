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
    unlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';

import { fleet } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';

// value: what a folder outside the project holds, a Machinefile the project must never read: its plan would say it.
const stolen = 'example: stolen\n';

// value: what the plan of the project's own Machinefile starts with.
const ours =
    '{"machine":"dev","file":"Machinefile","steps":[{"key":"example","does":"say ours","run":"motd"}],"digest":"';

const outsides: string[] = [];

afterEach(() => {
    for (const folder of outsides.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
});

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
    afterEach(settled);

    test.each([
        [
            'a name that climbs out',
            (project: string, outside: string): string =>
                relative(project, join(outside, 'Machinefile')),
            'system.outside',
        ],
        [
            'an absolute name',
            (_project: string, outside: string): string => join(outside, 'Machinefile'),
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

    test('testAProjectStaysInsideItsFolder: a folder swapped for a link out and back while its file is read never lets one through', async () => {
        // Given - a project whose folder conf holds a Machinefile of its own
        const [on, outside] = await beside();
        const conf = join(on.project, 'conf');
        const kept = join(on.project, 'kept');
        lay(join(conf, 'Machinefile'), 'example: ours\n');

        // When - the folder is swapped for a link out and back between and during 500 plans
        let through = 0;
        let turns = 0;
        for (let at = 0; at < 500; at += 1) {
            const asked = on.run('machinefile', 'plan', '--on', 'dev', 'conf/Machinefile');
            renameSync(conf, kept);
            symlinkSync(join(outside, 'conf'), conf);
            if (at % 2 === 0) {
                unlinkSync(conf);
                renameSync(kept, conf);
            }
            const [, answered, refused] = await asked;
            if (at % 2 === 1) {
                unlinkSync(conf);
                renameSync(kept, conf);
            }
            turns += 1;
            if (`${answered}${refused}`.includes('stolen')) {
                through += 1;
            }
        }

        // Then - no plan read the file outside, and the outside is as it was
        const after = untouched(outside);
        expect([through, turns, after]).toStrictEqual([0, 500, [stolen, stolen]]);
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
