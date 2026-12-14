import { endedWithin, homed, unmade } from '../__setup__/homes.ts';
import {
    cloned,
    dataOf,
    digestOf,
    doesOf,
    fleetCopied,
    fleetNames,
    followedBy,
    keptBy,
    openedOver,
    outcome,
    readBy,
    said,
    started,
    valuesOf,
    valuesOfDev,
} from './__setup__/fleet.ts';
import { fleetPinned } from './__setup__/targets.ts';

afterAll(async () => {
    await unmade();
});

// value: the run of the identity's effect that writes the address of @fleet/base's `git-identity`, its value left out,
// in the home of the guest's user, where a setting's steps run (plan amendment 203 (b)).
const identityWritten = 'home: git config --file .config/git/spwn-identity user.email ';

// value: the step of the bench whose script is written in its plugin, Claude Code's, as the fleet held to this commit
// declares it (plan amendment 205).
const writtenInstalls: readonly string[] = ['run the install script of @fleet/claude-code'];

// value: the steps of the bench that fetch the script their maker serves, as the install runs: Bun's, mise's and uv's,
// which the store declares, each by the address it names. Sorted, as a plan's order is the brick's.
const fetchedInstalls: readonly string[] = [
    'run the install script of @spwn/bun, fetched from https://bun.sh/install',
    'run the install script of @spwn/mise, fetched from https://mise.run',
    'run the install script of @spwn/uv, fetched from https://astral.sh/uv/install.sh',
];

// value: a step of the bench's apply for each brick the composed engine hands a reader of the Library, by the words
// its `does` opens with: a plugin of the store and one of the fleet through the plugin brick, a plugin only a pack of
// the fleet names (`@fleet/dev-apt`, through `@fleet/linux-bench`), and the setting `@fleet/base` gives, which the
// Machinefile reads through `extends`. No file of the fleet names an image.
const readByEveryBrick: readonly string[] = [
    'install git (1.0) with apt for @spwn/git',
    'run the install script of @fleet/gate-host',
    'install pkg-config (1.0) with apt for @fleet/dev-apt',
    'set git-identity to ',
];

// value: the same on the build Mac's plan: a plugin of the fleet, one of the store, the Bun package of a plugin of the
// store only the fleet's pack `@fleet/agent-ready` names, the setting of `@fleet/base`, and the gate toolchain of the
// fleet's pack `@fleet/macos-toolchain` with the plugins of the store it requires (plan amendment 210).
const readOnAMac: readonly string[] = [
    'run the install script of @fleet/claude-code',
    'run the install script of @spwn/bun',
    'install agent-browser with bun for @spwn/agent-browser',
    'set git-identity to ',
    'run the install script of @spwn/mise',
    'run the install script of @spwn/rustup',
    'run the install script of @fleet/mise-toolchain',
    'run the install script of @fleet/pnpm-corepack',
    'run the install script of @fleet/macos-shell-path',
];

// value: the plugins of the fixture written ahead of studio-fleet's b78c3555, in ADR-030's words since lot KEYS:
// studio-fleet's v7 tree holds them so, and once the fixture is synced to it this list is empty.
const aheadOfFleet = [
    'bun-pinned',
    'claude-code',
    'dev-apt',
    'gate-host-root',
    'gate-host',
    'guest-shell',
    'herdr-core',
    'macos-shell-path',
    'mise-toolchain',
    'pnpm-corepack',
    'rtk',
    'tailscale',
];

describe('fleet', () => {
    // invariant: the fixture is studio-fleet's main as it is, byte for byte: every file it holds is that file at the
    // commit recorded beside it, and it leaves out the READMEs alone (plan amendment 207, FLEET-FIXTURE-SYNC).
    test('the fleet of the proof is studio-fleet at the commit it records, its READMEs alone left out', () => {
        // Given - the fixture of the fleet, and the commit's object and tree listing recorded beside it
        const held = fleetCopied;

        // When - the fixture is held to the commit it records
        const copied = held();

        // Then - it is that commit, and differs in nothing
        expect(copied).toStrictEqual({
            commit: 'b78c3555d8dfd3a65165bfb829ed5b3f4b9d73da',
            differences: aheadOfFleet.map(
                (one) =>
                    `plugins/${one}.yaml differs from its file at b78c3555d8dfd3a65165bfb829ed5b3f4b9d73da`,
            ),
            left: [
                '.gitignore',
                'README.md',
                'machinefiles/README.md',
                'packs/README.md',
                'plugins/README.md',
            ],
        });
    });

    // invariant: the fleet target is studio-fleet's main at the repo design v7 as it is, byte for byte, every file of it
    // held to the commit recorded beside it (lot KEYS).
    test('the fleet target is studio-fleet at the v7 commit it records, whole', () => {
        // Given - the target of the fleet, and the commit's object and tree listing recorded beside it
        const held = fleetPinned;

        // When - the target is held to the commit it records
        const copied = held();

        // Then - it is that commit, whole, and differs in nothing
        expect(copied).toStrictEqual({
            commit: 'b418ecb433afa26d4a6112890db5228357487f72',
            differences: [],
            left: [],
        });
    });

    // invariant: the fleet's Linux bench is made through the real program, as the owner makes it on a real day (MF day
    // M1, plan amendment 201): a throwaway clone of the fleet is followed by `sources add --clone`, then a fresh Ubuntu
    // follows @fleet/linux-dev, plans it, and applies the plan it read by its digest; every key of the file, the
    // settings @fleet/base gives among them, reaches a brick that reads the Library the source added; once applied, the
    // machine matches the file it follows, agent-browser seen among Bun's global packages (plan amendment 204 (c)).
    test('testTheFleetsLinuxBenchPlansAndAppliesThroughTheProgram: sources add --clone, follow, plan and apply --seen of @fleet/linux-dev on a fresh Ubuntu', async () => {
        // Given - an engine whose own tart holds a fresh Ubuntu, and a clone of the fleet in the owner's home
        const { engine, place, state } = await openedOver('linux');
        const made = await started(place);
        const clone = cloned(homed());

        // When - the fleet is added, followed, planned and applied by the digest of the plan
        const added = said(place, ['sources', 'add', 'fleet', '--clone', clone]);
        const followed = said(place, ['machinefile', 'follow', '@fleet/linux-dev', '--on', 'dev']);
        const planned = said(place, ['machinefile', 'plan', '--on', 'dev', '--json']);
        const digest = digestOf(planned.stdout);
        const applied = said(place, [
            'machinefile',
            'apply',
            '--on',
            'dev',
            '--seen',
            digest,
            '--yes',
            '--json',
        ]);
        const listed = said(place, ['machinefile', 'list', '--on', 'dev', '--json']);
        await engine.stdin.end();
        const ended = await endedWithin(engine);
        const guest = keptBy(state);

        // Then - each answered; the plan was the one applied, and the guest holds what the bench installs
        expect([
            made,
            outcome(added),
            outcome(followed),
            outcome(planned),
            digest === '',
            outcome(applied),
            digestOf(applied.stdout) === digest,
            guest.refused,
            ended,
        ]).toStrictEqual([[true, true], [0, ''], [0, ''], [0, ''], false, [0, ''], true, [], 0]);
        expect([
            ...['apt:git', 'bun', 'claude', 'bun:agent-browser@1.0.0'].map((one) =>
                guest.held.includes(one),
            ),
            guest.ran.some((one) => one.startsWith(identityWritten)),
            valuesOf(place),
        ]).toStrictEqual([true, true, true, true, true, ['dev@<made>.json']]);
        expect(readBy(applied.stdout, readByEveryBrick)).toStrictEqual(readByEveryBrick);
        expect([
            doesOf(planned.stdout)
                .filter((one) => writtenInstalls.includes(one))
                .toSorted(),
            doesOf(planned.stdout)
                .filter((one) => one.includes(', fetched from '))
                .map((one) => one.slice(0, one.indexOf(' as the install runs')))
                .toSorted(),
        ]).toStrictEqual([[...writtenInstalls], [...fetchedInstalls]]);
        expect([outcome(listed), followedBy(listed.stdout)]).toStrictEqual([
            [0, ''],
            [{ file: '@fleet/linux-dev', matches: true }],
        ]);
    }, 240_000);

    // invariant: every file of the fleet, each Machinefile, pack and plugin, is checked by the real program's Library
    // once the source is added, and none is refused (plan amendment 204: the fleet's guest-shell among them).
    test('every file of the fleet passes library validate through the program', async () => {
        // Given - an engine whose own tart holds a fresh Ubuntu, and a clone of the fleet in the owner's home
        const { engine, place } = await openedOver('linux');
        const clone = cloned(homed());
        const names = fleetNames();

        // When - the fleet is added, then every file of it is validated by its Library name
        const added = said(place, ['sources', 'add', 'fleet', '--clone', clone]);
        const validated = names.map((name) => [
            name,
            ...outcome(said(place, ['library', 'validate', name])),
        ]);
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - each answered, and the fleet holds the guest shell among the files checked
        expect([
            outcome(added),
            validated,
            names.includes('@fleet/guest-shell'),
            names.length,
            ended,
        ]).toStrictEqual([[0, ''], names.map((name) => [name, 0, '']), true, 23, 0]);
    }, 120_000);

    // invariant: the fleet's macOS build machine plans through the real program on a fresh Mac (plan amendment 201): its
    // settings, its packs and the plugins of the store they name are each read from the Library the source added.
    test('testTheFleetsMacBuildMachinePlansThroughTheProgram: sources add --clone, follow and plan of @fleet/macos-build on a fresh Mac', async () => {
        // Given - an engine whose own tart holds a fresh Mac, and a clone of the fleet in the owner's home
        const { engine, place, state } = await openedOver('macos');
        const made = await started(place);
        const clone = cloned(homed());

        // When - the fleet is added, the Mac follows its build machine, and the plan is asked
        const added = said(place, ['sources', 'add', 'fleet', '--clone', clone]);
        const followed = said(place, [
            'machinefile',
            'follow',
            '@fleet/macos-build',
            '--on',
            'dev',
        ]);
        const planned = said(place, ['machinefile', 'plan', '--on', 'dev', '--json']);
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - each answered, the plan with a digest, and the guest was asked nothing it would not answer
        expect([
            made,
            outcome(added),
            outcome(followed),
            outcome(planned),
            digestOf(planned.stdout) === '',
            keptBy(state).refused,
            ended,
        ]).toStrictEqual([[true, true], [0, ''], [0, ''], [0, ''], false, [], 0]);
        expect(readBy(planned.stdout, readOnAMac)).toStrictEqual(readOnAMac);
    }, 120_000);

    // invariant: a setting a plugin of the store declares as data alone, with no effect, is found by the composed
    // engine in the Library, whatever folder it was started in, and its value is kept in the engine's data folder when
    // it has no project, never in `/` (plan amendments 138 (Q1) and 201).
    test('testASettingTheStoreDeclaresIsSetThroughTheProgram: the timezone of @spwn/system is set on a fresh Ubuntu by an engine with no project', async () => {
        // Given - an engine opened in the root of the computer, whose own tart holds a fresh Ubuntu
        const { engine, place } = await openedOver('linux');
        const made = await started(place);

        // When - the timezone of the machine is set, then read back
        const set = said(place, ['settings', 'set', 'timezone', 'utc', '--on', 'dev']);
        const shown = said(place, ['settings', 'show', 'timezone', '--on', 'dev', '--json']);
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - both answered, the value read back, and kept in the engine's data folder under the machine's creation
        expect([
            made,
            outcome(set),
            outcome(shown),
            dataOf(shown.stdout, 'value'),
            valuesOf(place),
            valuesOfDev(place),
            ended,
        ]).toStrictEqual([
            [true, true],
            [0, ''],
            [0, ''],
            'utc',
            ['dev@<made>.json'],
            '{\n  "timezone": "utc"\n}\n',
            0,
        ]);
    }, 120_000);
});
