import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Extension } from '@spwn/core/extension';
import { settled } from '@spwn/test/double';
import { existsSync, lstatSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import {
    cleared,
    laid,
    mac,
    npmHome,
    npmNow,
    npmSettled,
    scratch,
    set,
    sums,
} from '../../../__tests__/storage/homes.ts';
import { keeps, leaves } from '../../../contract/acts.ts';
import { storage } from '../../../extension.ts';

// value: another program's tree in a home whose roots are the system's defaults: its state, its stores, its logs, its
// machines, its settings and its caches, each in the folder of its name in a root, and the owner's files beside.
const other = 'other';

const otherTree: Readonly<Record<string, string>> = {
    [`.cache/${other}/release.json`]: '{}\n',
    [`.config/${other}/preferences.json`]: '{}\n',
    [`.local/share/${other}/vms/dev/config.json`]: '{}\n',
    [`.local/state/${other}/engine.lock`]: '41\n',
    [`.local/state/${other}/journal.jsonl`]: '{}\n',
    [`.local/state/${other}/logs/engine.log`]: 'started\n',
    [`.local/state/${other}/runs/dev.pid`]: '42\n',
    '.ssh/config': 'Host dev\n',
    '.zshrc': '# kept\n',
};

function exists(at: string): boolean {
    try {
        lstatSync(at);
        return true;
    } catch {
        return false;
    }
}

// value: what of a tree changed or went, by name.
function changed(
    before: Readonly<Record<string, string>>,
    after: Readonly<Record<string, string>>,
): string[] {
    return Object.keys(before).filter((name) => after[name] !== before[name]);
}

// value: a move of npm's folder, in a home seeded with another program's tree, to a place its settings set by a whole
// path or by one under `~/`: what it refused with, what of the tree changed, what it left, and whether it made the place.
async function refusedAMoveTo(
    e: Extension,
    place: string,
    whole: boolean,
): Promise<readonly [string, readonly string[], readonly string[], boolean]> {
    const root = laid(otherTree);
    const before = sums(root);
    const settings = whole ? `cache=${join(root, place)}\n` : `cache=~/${place}\n`;
    writeFileSync(join(root, '.npmrc'), settings, { mode: 0o600 });
    for (const [name, data] of Object.entries(npmHome)) {
        if (name !== '.npmrc') {
            mkdirSync(dirname(join(root, name)), { mode: 0o700, recursive: true });
            writeFileSync(join(root, name), data, { mode: 0o600 });
        }
    }
    const { 2: refused } = await newMachine(mac, e)
        .homed(root)
        .command('storage', 'move', '--on', mac, 'npm', '--confirm', 'npm');
    const after = sums(root);
    const left = Object.keys(after).filter(
        (name) => !(name in npmHome) && before[name] !== after[name],
    );
    return [refused, changed(before, after), left, exists(join(root, place))];
}

const unsaid = 'storage.unsaid: npm: .npmrc sets cache to no path below the home';

const keepsIt = 'storage.not-misplaced: .npm: npm keeps it there';

// value: each way a move cannot land: what it does, whether the disk fails, what npm's settings set its cache to from
// the home's folder, none for no line, and the refusal it says.
const unlanded: readonly (readonly [
    string,
    boolean,
    ((root: string) => string) | undefined,
    string,
])[] = [
    [
        'the disk fails',
        true,
        (root) => join(root, npmNow),
        'storage.not-moved: .npm: the disk is gone',
    ],
    ['the settings set a place outside the home', false, () => join(scratch(), 'npm'), unsaid],
    ['the settings set the home itself', false, (root) => root, unsaid],
    [
        'the settings set a whole path that climbs out',
        false,
        (root) => `${root}/.cache/../../npm`,
        unsaid,
    ],
    ['the settings set a path that is not whole', false, () => npmNow, unsaid],
    [
        'the settings set a place inside the folder it left',
        false,
        (root) => join(root, '.npm', '_cacache'),
        keepsIt,
    ],
    ['the settings set no place', false, undefined, keepsIt],
];

// value: a move of npm's folder on a home laid for one way it cannot land: whether it was refused, what it said, and
// what of the home changed.
async function unlanding(
    e: Extension,
    failed: boolean,
    cache: ((root: string) => string) | undefined,
): Promise<readonly [boolean, string, readonly string[]]> {
    const root = laid(npmHome);
    if (cache !== undefined) {
        writeFileSync(join(root, '.npmrc'), set(npmHome, cache(root))['.npmrc'] ?? '', {
            mode: 0o600,
        });
    }
    const before = sums(root);
    const here = failed
        ? newMachine(mac, e).homedFailing(root, new Error('the disk is gone'))
        : newMachine(mac, e).homed(root);
    const [exit, , refused] = await here.command(
        'storage',
        'move',
        '--on',
        mac,
        'npm',
        '--confirm',
        'npm',
    );
    return [exit !== 0, refused, changed(before, sums(root))];
}

describe('acts', () => {
    afterEach(settled);

    afterAll(cleared);

    test('testAnEraseAsksByNameListsWhatGoesAndYesAloneNeverErases: the name is asked and what goes listed; --yes and another name erase nothing', async () => {
        // Given - This Mac, homed with npm's folder and the owner's settings
        const root = laid(npmHome);
        const before = sums(root);
        const here = newMachine(mac, storage()).homed(root);

        // When - the erase is asked with no word, with --yes, with another name, then with npm's
        const asked: (readonly [number, string, string, boolean])[] = [];
        for (const words of [['npm'], ['npm', '--yes'], ['npm', '--confirm', 'bun']]) {
            const [exit, answered, refused] = await here.command(
                'storage',
                'erase',
                '--on',
                mac,
                ...words,
            );
            asked.push([exit, answered, refused, changed(before, sums(root)).length === 0]);
        }
        const [typed] = await here.command(
            'storage',
            'erase',
            '--on',
            mac,
            'npm',
            '--confirm',
            'npm',
        );

        // Then - each refusal says why and leaves the home; the name typed erases npm's folder alone
        expect(asked.map(([exit, answered, , kept]) => [exit !== 0, answered, kept])).toStrictEqual(
            [
                [true, '', true],
                [true, '', true],
                [true, '', true],
            ],
        );
        const says = [
            'confirmation.name-needed: what npm keeps in the home, which nothing rebuilds: .npm',
            'command.bad-usage: --yes is not an option here. Usage: spwn storage erase <plugin> [--on <machine>] [--plan] [--confirm <plugin>]',
            'confirmation.mismatch',
        ];
        expect(
            asked.map((one, at) => {
                const want = says[at] ?? '';
                return one[2].includes(want) ? want : one[2];
            }),
        ).toStrictEqual(says);
        expect(typed).toBe(0);
        expect(sums(root)).toStrictEqual({ '.npmrc': before['.npmrc'] ?? '' });
    });

    test('testAnEraseFollowsNoLinkOutOfItsFolder: a folder of the table that is a link refuses the erase, and a link under one goes as a name', async () => {
        // Given - a home whose .npm is a link out of it, and whose bun cache holds a link out of it
        const outside = laid({ '_cacache/index': 'elsewhere' });
        const kept = sums(outside);
        const root = laid({
            '.bun/install/cache/a': 'a',
            '.npmrc': 'registry=https://registry.npmjs.org/\n',
        });
        symlinkSync(outside, join(root, '.npm'));
        symlinkSync(outside, join(root, '.bun/install/cache/out'));
        const home = sums(root);

        // When - npm's erase is asked, then bun's
        const [npmExit, , npmRefused] = await newMachine(mac, storage())
            .homed(root)
            .command('storage', 'erase', '--on', mac, 'npm', '--confirm', 'npm');
        const npmLeft = [sums(outside), sums(root)];
        const [bunExit, , bunRefused] = await newMachine(mac, storage())
            .homed(root)
            .command('storage', 'erase', '--on', mac, 'bun', '--confirm', 'bun');

        // Then - npm's is refused as linked and changes nothing; bun's erases its folder and never what the link leads to
        expect([npmExit !== 0, npmRefused.startsWith('storage.linked: .npm')]).toStrictEqual([
            true,
            true,
        ]);
        expect(npmLeft).toStrictEqual([kept, home]);
        expect([bunExit, bunRefused]).toStrictEqual([0, '']);
        expect(sums(outside)).toStrictEqual(kept);
    });

    test("testNothingOfTheReleasedTreeIsErasedOrMovedBeforeTheSwap: every plugin's erase and move leave another program's tree byte for byte", async () => {
        // Given - a home seeded with another program's tree
        const e = storage();
        const root = laid(otherTree);
        const before = sums(root);

        // When - every plugin's erase, then every plugin's move to the root of caches, run there
        const refused: string[] = [];
        for (const kept of keeps) {
            const [exit, , said] = await newMachine(mac, e)
                .homed(root)
                .command('storage', 'erase', '--on', mac, kept.plugin, '--confirm', kept.plugin);
            refused.push(...(exit === 0 ? [] : [`${kept.plugin}: ${said}`]));
        }
        for (const left of leaves) {
            mkdirSync(join(root, left.folder), { mode: 0o700, recursive: true });
            writeFileSync(join(root, left.folder, 'a'), 'a', { mode: 0o600 });
            writeFileSync(
                join(root, left.settings),
                `${left.key}=${join(root, '.cache', left.plugin)}\n`,
                { mode: 0o600 },
            );
            const [exit, , said] = await newMachine(mac, e)
                .homed(root)
                .command('storage', 'move', '--on', mac, left.plugin, '--confirm', left.plugin);
            refused.push(...(exit === 0 ? [] : [`${left.plugin}: ${said}`]));
        }

        // Then - each ran, and the tree kept every file
        expect(refused).toStrictEqual([]);
        expect(changed(before, sums(root))).toStrictEqual([]);
    });

    test("testAMoveNeverLandsInTheReleasedTree: settings that set the place inside another program's folder refuse the move before anything lands", async () => {
        // Given - every folder of another program's tree, as a place npm's settings set, whole and under ~/
        const e = storage();
        const folders = Object.keys(otherTree)
            .map((name) => dirname(name))
            .filter((folder) => folder.split('/').includes(other));
        const places = Array.from(new Set<string>(folders), (folder) => `${folder}/npm`).toSorted();

        // When - a move to each is asked
        const moved: (readonly [string, boolean, Awaited<ReturnType<typeof refusedAMoveTo>>])[] =
            [];
        for (const place of places) {
            for (const whole of [true, false]) {
                moved.push([place, whole, await refusedAMoveTo(e, place, whole)]);
            }
        }

        // Then - each is refused as another program's, the tree keeps every file, nothing is left and no place is made
        expect(
            moved.map(([place, whole, [refused, lost, left, made]]) => [
                place,
                whole,
                refused.startsWith(
                    whole
                        ? `storage.unsaid: npm: .npmrc sets cache: extension.claimed: ${place}`
                        : 'storage.not-moved: .npm: extension.claimed: ',
                ),
                lost,
                left,
                made,
            ]),
        ).toStrictEqual(moved.map(([place, whole]) => [place, whole, true, [], [], false]));
    });

    test('testAMoveLandsEveryFileWithItsBytesAndLeavesNothingBehind: every file lands at the place its tool says with its bytes, and a file of the owner beside it is not touched', async () => {
        // Given - a home whose npm settings keep its cache at .cache/npm
        const root = laid(npmSettled(npmHome));
        const before = sums(root);

        // When - npm's folder is moved
        const [exit, , refused] = await newMachine(mac, storage())
            .homed(root)
            .command('storage', 'move', '--on', mac, 'npm', '--confirm', 'npm');

        // Then - every file of .npm is under .cache/npm with its bytes, the settings kept, and .npm gone
        const want: Record<string, string> = { '.npmrc': before['.npmrc'] ?? '' };
        for (const [name, sum] of Object.entries(before)) {
            if (name.startsWith('.npm/')) {
                want[`${npmNow}/${name.slice('.npm/'.length)}`] = sum;
            }
        }
        expect([exit, refused]).toStrictEqual([0, '']);
        expect(sums(root)).toStrictEqual(
            Object.fromEntries(Object.entries(want).toSorted(([a], [b]) => a.localeCompare(b))),
        );
        expect(existsSync(join(root, '.npm'))).toBe(false);
    });

    test('testAMoveThatCannotLandLeavesTheFolderWhole: a failing disk, or a place outside, the home itself, climbing, not whole, inside or none, leaves the home as it was', async () => {
        // Given - each way a move cannot land
        const e = storage();

        // When - each move is asked on a home laid for it
        const told: (readonly [string, boolean, string, readonly string[]])[] = [];
        for (const [does, failed, cache] of unlanded) {
            told.push([does, ...(await unlanding(e, failed, cache))]);
        }

        // Then - each is refused in its words, and the home is byte for byte what it was
        expect(told).toStrictEqual(unlanded.map((one) => [one[0], true, one[3], []]));
    });

    test('testAMoveFollowsNoLinkToWhereItLands: a link on the way to the place refuses the move before anything is copied', async () => {
        // Given - a home whose .cache is a link out of it, and whose npm settings keep its cache under it
        const outside = laid({ kept: 'elsewhere' });
        const kept = sums(outside);
        const root = laid(npmSettled(npmHome));
        symlinkSync(outside, join(root, '.cache'));
        const home = sums(root);

        // When - npm's folder is moved
        const [exit, , refused] = await newMachine(mac, storage())
            .homed(root)
            .command('storage', 'move', '--on', mac, 'npm', '--confirm', 'npm');

        // Then - it is refused as linked, and neither side changed
        expect([exit !== 0, refused.startsWith('storage.linked: .cache/npm')]).toStrictEqual([
            true,
            true,
        ]);
        expect([sums(outside), sums(root)]).toStrictEqual([kept, home]);
    });

    test('testAMoveReadsNoSettingsThroughALink: settings that are a link out of the home are never read', async () => {
        // Given - a home whose .npmrc is a link to settings outside it
        const outside = laid({ npmrc: npmSettled({})['.npmrc'] ?? '' });
        const { '.npmrc': _settings, ...files } = npmHome;
        const root = laid(files);
        symlinkSync(join(outside, 'npmrc'), join(root, '.npmrc'));
        const home = sums(root);

        // When - npm's folder is moved
        const [exit, , refused] = await newMachine(mac, storage())
            .homed(root)
            .command('storage', 'move', '--on', mac, 'npm', '--confirm', 'npm');

        // Then - it is refused as unsaid, and the home is as it was
        expect([exit !== 0, refused.startsWith('storage.unsaid: npm: .npmrc: ')]).toStrictEqual([
            true,
            true,
        ]);
        expect(sums(root)).toStrictEqual(home);
    });
});
