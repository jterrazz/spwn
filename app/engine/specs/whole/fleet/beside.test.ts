import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, homed, inTree, unmade } from '../__setup__/homes.ts';
import { cloned, digestOf, doesOf, openedOver, outcome, said, started } from './__setup__/fleet.ts';

afterAll(async () => {
    await unmade();
});

// value: a plugin of the fleet that apt installs and whose setting writes a file kept beside its own file.
const settled = (from: string): string => `kind: plugin
summary: 'A tool apt installs, its configuration kept beside its file.'
app:
    install:
        apt: [tool]
settings:
    - name: tool-config
      summary: 'Its configuration.'
      files:
          - from: ${from}
            to: ~/.config/tool/config.toml
`;

// value: a fleet of the proof: `tool` keeps config.toml beside its file; `lost` names a file its folder does not hold.
const written: Readonly<Record<string, string>> = {
    'machinefiles/dev.yaml': `kind: machinefile
summary: 'A machine with the tool.'
plugins:
    - '@fleet/tool'
`,
    'machinefiles/astray.yaml': `kind: machinefile
summary: 'A machine with the plugin whose file is not beside it.'
plugins:
    - '@fleet/lost'
`,
    'plugins/lost.yaml': settled('gone.toml'),
    'plugins/tool.yaml': settled('config.toml'),
    'plugins/tool/config.toml': 'answer = 1\n',
};

// value: the fleet written in a folder of its own, to be cloned as the owner's.
function besideFleet(): string {
    const folder = join(homed(), 'beside');
    for (const [path, text] of Object.entries(written)) {
        mkdirSync(join(folder, path, '..'), { recursive: true });
        writeFileSync(join(folder, path), text);
    }
    return folder;
}

// value: the file beside `tool` changed by a commit of the owner in his clone.
function changedBeside(clone: string): void {
    writeFileSync(join(clone, 'plugins/tool/config.toml'), 'answer = 2\n');
    for (const args of [
        ['add', '-A'],
        ['-c', 'user.name=a', '-c', 'user.email=a@a', 'commit', '-q', '-m', 'edit config'],
    ]) {
        const ran = inTree(
            ['/bin/sh', '-c', 'umask 022 && exec /usr/bin/git "$@"', 'git', '-C', clone, ...args],
            { HOME: join(clone, '..', '..'), PATH: '/usr/bin:/bin' },
        );
        if (ran.exit !== 0) {
            throw new Error(`git ${args.join(' ')}: ${ran.stderr}`);
        }
    }
}

// value: the cause a refused command line said, from the error it printed.
function causeOf(stdout: string): string {
    const read: unknown = JSON.parse(stdout);
    const error: unknown =
        typeof read === 'object' && read !== null ? Reflect.get(read, 'error') : undefined;
    return typeof error === 'object' && error !== null ? String(Reflect.get(error, 'cause')) : '';
}

// value: the step of `tool` as a plan shows it once a file beside it changed since its install.
const changedTool =
    /^install tool \(1\.0\) with apt for @fleet\/tool; changed since its install, its sum now sha256:[0-9a-f]{64}$/u;

describe('beside', () => {
    // invariant: a plugin of the owner's fleet takes the files beside its own file in his clone, at the commit its
    // source's record holds: its plan shows its setting and is applied; a change of only that file, taken by
    // `sources update`, changes the plugin's sum, so the plan marks it changed since its install; and a plugin naming a
    // file its folder does not hold refuses the plan before anything is consented to.
    test('a plugin of the fleet plans with the file beside it; changing only that file marks it changed; a file its folder lacks refuses the plan', async () => {
        // Given - an Ubuntu following @fleet/dev of a fleet whose `tool` keeps config.toml beside its file
        const { engine, place } = await openedOver('linux');
        const made = await started(place);
        const clone = cloned(homed(), besideFleet());
        const added = said(place, ['sources', 'add', 'fleet', '--clone', clone]);
        said(place, ['machinefile', 'follow', '@fleet/dev', '--on', 'dev']);

        // When - it plans and applies; only the file beside `tool` changes, taken by an update; `astray` is followed
        const first = said(place, ['machinefile', 'plan', '--on', 'dev', '--json']);
        const applied = said(place, [
            'machinefile',
            'apply',
            '--on',
            'dev',
            '--seen',
            digestOf(first.stdout),
            '--yes',
            '--json',
        ]);
        changedBeside(clone);
        const updated = said(place, ['sources', 'update', 'fleet']);
        const again = said(place, ['machinefile', 'plan', '--on', 'dev', '--json']);
        said(place, ['machinefile', 'unfollow', '--on', 'dev', '--yes']);
        said(place, ['machinefile', 'follow', '@fleet/astray', '--on', 'dev']);
        const lost = said(place, ['machinefile', 'plan', '--on', 'dev', '--json']);
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - planned and applied; marked changed with its new sum; `lost` refused as unfit, by its sentence
        expect([
            made,
            outcome(added),
            outcome(first),
            outcome(applied),
            outcome(updated),
            ended,
        ]).toStrictEqual([[true, true], [0, ''], [0, ''], [0, ''], [0, ''], 0]);
        expect(
            doesOf(first.stdout).some((one) =>
                one.includes('install tool (1.0) with apt for @fleet/tool'),
            ),
        ).toBe(true);
        expect([
            outcome(again)[0],
            doesOf(again.stdout)
                .filter((one) => one.includes(' for @fleet/tool'))
                .every((one) => changedTool.test(one)),
            doesOf(again.stdout).some((one) => changedTool.test(one)),
        ]).toStrictEqual([0, true, true]);
        expect(causeOf(lost.stdout)).toBe(
            'plugins.unfit: @fleet/lost: its file "gone.toml" is read neither from the store nor from the folder beside the plugin\'s file in its source, so what it puts on a machine cannot be consented to',
        );
    }, 240_000);
});
