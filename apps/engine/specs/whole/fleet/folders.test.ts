import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, homed, unmade } from '../__setup__/homes.ts';
import {
    dataOf,
    digestOf,
    doesOf,
    folderAt,
    keptBy,
    openedOver,
    ownedAlone,
    said,
    started,
} from './__setup__/fleet.ts';
import { asked, done, followed, refusal } from './__setup__/repairs.ts';

afterAll(async () => {
    await unmade();
});

const on = ['--on', 'dev'];
const machinefile = (plugin: string): string =>
    `kind: machinefile\nsummary: 'A machine with a tool.'\nplugins:\n    - '@fleet/${plugin}'\n`;
const tool = (name: string): string =>
    `kind: plugin\nsummary: 'A tool apt installs.'\napp:\n    install:\n        apt: ${name}\n        brew: ${name}\n`;

// value: a plugin that runs a script of its own folder.
const scripted = `kind: plugin
summary: 'A tool a script of its own installs.'
app:
    install:
        script:
            - from: scripts/install.sh
              installed-if: { path: ~/.mark }
`;

describe('folders', () => {
    // invariant: a folder of machines whose files call it by one name opens under it, whatever the folder's own name,
    // and a machine follows its files at once.
    test('a fleet in a folder named otherwise opens as fleet with no name given, and a machine follows it', async () => {
        // Given - an Ubuntu, and the fleet in the folder `harbour-fleet`
        const { engine, place } = await openedOver('linux');
        await started(place);
        const folder = folderAt(homed());

        // When - the folder is opened with no name, and the machine follows one of its files
        const opened = said(place, ['sources', 'open', folder, '--json']);
        const follows = asked(place, 'machinefile', 'follow', '@fleet/workshop', ...on);
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - it is the source `fleet`, every file of it read, and the machine follows it
        expect([dataOf(opened.stdout, 'name'), dataOf(opened.stdout, 'faults')]).toStrictEqual([
            'fleet',
            [],
        ]);
        expect([refusal(follows), ended]).toStrictEqual([done, 0]);
    }, 90_000);

    // invariant: a file saved in an open folder is in the next plan, with no other command, and one the Library cannot
    // read is listed with its fault while the others are planned.
    test('a file saved is in the next plan, and a Machinefile badly written hides no other', async () => {
        // Given - an Ubuntu that follows a file of an open folder, whose plan names one tool
        const { engine, place } = await openedOver('linux');
        await started(place);
        const folder = followed(place, {
            'machinefiles/dev.yaml': machinefile('one'),
            'plugins/one.yaml': tool('one'),
            'plugins/two.yaml': tool('two'),
        });
        asked(place, 'machinefile', 'follow', '@fleet/dev', ...on);
        const planned = () => {
            const ran = said(place, ['machinefile', 'plan', ...on, '--json']);
            const lines = doesOf(ran.stdout).join('\n');
            return [ran.exit, lines.includes('@fleet/one'), lines.includes('@fleet/two')];
        };
        const first = planned();

        // When - its owner writes the second tool in, then saves a Machinefile that is no YAML beside it
        writeFileSync(join(folder, 'machinefiles/dev.yaml'), machinefile('two'));
        const second = planned();
        writeFileSync(join(folder, 'machinefiles/broken.yaml'), 'kind: [machinefile\n');
        ownedAlone(folder);
        const listed = said(place, ['library', 'list', '--json']);
        const third = planned();
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - each plan is of the files as they were saved, and the list says the broken one's fault
        expect([first, second, third, ended]).toStrictEqual([
            [0, true, false],
            [0, false, true],
            [0, false, true],
            0,
        ]);
        const fleet = JSON.stringify(dataOf(listed.stdout, 'sources')).split('"source":"fleet"')[1];
        expect(fleet).toContain('broken');
        expect(fleet).toContain('"faults":[');
    }, 120_000);

    // invariant: what a plan was read with is what its apply runs: a script of the folder changed since, no step runs.
    test('a script changed between a plan and its apply refuses the apply, and no step ran', async () => {
        // Given - an Ubuntu, and a plan read of a plugin that runs a script of an open folder
        const { engine, place, state } = await openedOver('linux');
        await started(place);
        const folder = followed(place, {
            'machinefiles/dev.yaml': machinefile('mark'),
            'plugins/mark/plugin.yaml': scripted,
            'plugins/mark/scripts/install.sh': 'touch ~/.mark\n',
        });
        asked(place, 'machinefile', 'follow', '@fleet/dev', ...on);
        const plan = said(place, ['machinefile', 'plan', ...on, '--json']);

        // When - the script is saved with another line, and the plan read before is applied
        writeFileSync(join(folder, 'plugins/mark/scripts/install.sh'), 'touch ~/.mark ~/.more\n');
        const applying = (read: string): readonly [string, number] => {
            const before = keptBy(state).ran.length;
            const applied = asked(
                place,
                'machinefile',
                'apply',
                ...on,
                '--seen',
                digestOf(read),
                '--yes',
            );
            const ran = keptBy(state)
                .ran.slice(before)
                .filter((line) => !line.includes('test -e'));
            return [refusal(applied)[1] ?? '', ran.length];
        };
        const late = applying(plan.stdout);
        const [, again] = applying(said(place, ['machinefile', 'plan', ...on, '--json']).stdout);
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - the apply is refused by its code and nothing of the script ran; the plan read again runs it
        expect(doesOf(plan.stdout).length).toBeGreaterThan(0);
        expect([late, ended]).toStrictEqual([['machinefile.plan-changed', 0], 0]);
        expect(again).toBeGreaterThan(0);
    }, 120_000);
});
