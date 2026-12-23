import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { inTree } from '../../__setup__/homes.ts';

// value: a target judged: the shared source its folder is served as, the folder, and the Machinefiles of it each fake
// system plans.
export type Target = {
    readonly folder: string;
    readonly planned: Readonly<Record<'linux' | 'macos', readonly string[]>>;
    readonly source: 'fleet' | 'library';
};

// value: the target fleet, an invented one at the repo design v7 (ADR-028 to ADR-033), and the Library's five launch jobs written
// as the store will hold them, which no test of the green suite reads: what refuses them is the backlog of the setup
// lots, red on purpose until they land. The fleet plans its Macs and macOS VMs on the fake macOS, its Linux VMs on the
// fake Ubuntu, `base` on both; every launch job is planned on both.
const jobs = ['developer', 'customer-support', 'data-analyst', 'bookkeeper', 'video-editor'];
export const targets: Readonly<Record<'fleet' | 'library', Target>> = {
    fleet: {
        folder: join(import.meta.dir, '../__fixtures__/v7/harbour-fleet'),
        planned: {
            linux: [
                'common-all',
                'common-guest',
                'common-ubuntu',
                'berth-workshop',
                'visit-drafter',
                'visit-reader',
                'visit-press-linux',
                'visit-quarantine',
            ],
            macos: [
                'common-all',
                'common-mac',
                'berth-desk',
                'berth-tower',
                'berth-foundry',
                'visit-press-apple',
                'visit-bare-mac',
            ],
        },
        source: 'fleet',
    },
    library: {
        folder: join(import.meta.dir, '../target/library'),
        planned: { linux: jobs, macos: jobs },
        source: 'library',
    },
};

export const folders = ['machinefiles', 'packs', 'plugins'];

// value: the Library name of every file of a target, by its folder: a file `<name>.yaml`, or a plugin's own folder
// that holds its `plugin.yaml` (ADR-028); none for a folder the target does not hold, as the Library's jobs hold no
// pack since theirs moved to the store.
export function namesIn(target: Target, folder: string): readonly string[] {
    const at = join(target.folder, folder);
    if (!existsSync(at)) {
        return [];
    }
    return readdirSync(at)
        .filter((file) => file.endsWith('.yaml') || existsSync(join(at, file, 'plugin.yaml')))
        .map((file) => `@${target.source}/${file.replace(/\.yaml$/u, '')}`);
}

// value: the texts of a Machinefile and of every one it extends in the folder given, one text.
function chained(folder: string, name: string): string {
    const text = readFileSync(join(folder, 'machinefiles', `${name}.yaml`), 'utf8');
    const extended = /^extends: \[?(?<names>[^\]\n]+)/mu.exec(text)?.groups?.names ?? '';
    const names = extended
        .split(',')
        .map((one) => one.trim().replaceAll(/^'(?:@fleet\/)?|'$/gu, ''));
    return [text, ...names.filter((one) => one !== '').map((one) => chained(folder, one))].join(
        '\n',
    );
}

// invariant: a real fleet is proved from its own private folder, never from a copy of it: the folder given is judged as
// the invented one is, each Machinefile on the system its image or its host's settings say, on both when nothing says.
export function privateFleet(folder: string): Target {
    const names = readdirSync(join(folder, 'machinefiles'))
        .filter((file) => file.endsWith('.yaml'))
        .map((file) => file.slice(0, -'.yaml'.length));
    const without = (other: RegExp): readonly string[] =>
        names.filter((name) => !other.test(chained(folder, name)));
    return {
        folder,
        planned: {
            linux: without(/^image: '@spwn\/macos|'@spwn\/filevault'/mu),
            macos: without(/^image: '@spwn\/ubuntu/mu),
        },
        source: 'fleet',
    };
}

// value: the clone's tree committed by its owner, so the source updated to it reads it.
export function committed(clone: string, message: string): void {
    for (const args of [
        ['add', '-A'],
        [
            '-c',
            'user.name=a',
            '-c',
            'user.email=a@a',
            'commit',
            '-q',
            '--allow-empty',
            '-m',
            message,
        ],
    ]) {
        inTree(
            ['/bin/sh', '-c', 'umask 022 && exec /usr/bin/git "$@"', 'git', '-C', clone, ...args],
            {
                HOME: join(clone, '..', '..'),
                PATH: '/usr/bin:/bin',
            },
        );
    }
}

// value: one Machinefile of the clone per draft plugin of the Library, naming it alone, so what the build refuses of
// each draft is read whole, before a job's peels hide it.
export function probesOf(target: Target): readonly string[] {
    return target.source === 'library'
        ? namesIn(target, 'plugins').map((name) => `probe-${name.slice('@library/'.length)}`)
        : [];
}

// invariant: the Library's jobs name the store's plugins and their own drafts alike as `@spwn/<name>`, as the store
// will hold them; the store this build carries is not theirs to write, so the clone serves them as a shared source,
// each name of a draft it holds said `@library/<name>` there and every other `@spwn/` name left to the store, and
// beside the jobs a probe of each draft. The fixture keeps every word.
export function served(target: Target, clone: string): void {
    if (target.source !== 'library') {
        return;
    }
    const held = new Set(
        folders.flatMap((folder) =>
            namesIn(target, folder).map((name) => name.slice('@library/'.length)),
        ),
    );
    for (const folder of folders.filter((one) => existsSync(join(clone, one)))) {
        for (const file of readdirSync(join(clone, folder)).filter((one) =>
            one.endsWith('.yaml'),
        )) {
            const path = join(clone, folder, file);
            writeFileSync(
                path,
                readFileSync(path, 'utf8').replaceAll(
                    /'@spwn\/(?<name>[\w-]+)'/gu,
                    (whole, name: string) => (held.has(name) ? `'@library/${name}'` : whole),
                ),
            );
        }
    }
    for (const name of probesOf(target)) {
        const plugin = name.slice('probe-'.length);
        writeFileSync(
            join(clone, 'machinefiles', `${name}.yaml`),
            `kind: machinefile\nsummary: 'The draft ${plugin} alone.'\nplugins:\n    - '@library/${plugin}'\n`,
        );
    }
    committed(clone, 'served');
    process.stdout.write(
        `library\tserved as @library, to stand for the store's @spwn: ${[...held].toSorted().join(' ')}\n`,
    );
}
