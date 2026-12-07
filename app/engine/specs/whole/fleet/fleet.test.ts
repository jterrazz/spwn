import { chmodSync, cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
    answers,
    endedWithin,
    homed,
    opened,
    placed,
    soon,
    told,
    unmade,
} from '../__setup__/homes.ts';
import type { Place } from '../__setup__/homes.ts';
import { call, guests, marked, ownTart } from '../__setup__/life.ts';

afterAll(async () => {
    await unmade();
});

// value: the files of studio-fleet's main at aaebca6bc2f94390793d4b7402a507c5fe9fd295, copied as they are, its READMEs
// left out: its Machinefiles, its packs and its plugins.
const fleet = join(import.meta.dir, '__fixtures__/studio-fleet');

// value: the program every program of an emulated guest runs, by its name.
const guestProgram = join(import.meta.dir, '__fixtures__/guest.ts');

// value: the programs an emulated guest holds, each answered by `guestProgram`; `sudo` runs another as root.
const emulated: readonly string[] = [
    'apt-cache',
    'apt-get',
    'brew',
    'bun',
    'curl',
    'dpkg-query',
    'git',
    'mkdir',
    'mktemp',
    'rm',
    'sh',
    'sudo',
    'uname',
];

// value: what an emulated guest kept of its runs: every run, as root or as the user, what it holds, and the runs it
// had no answer for.
type Kept = {
    readonly held: readonly string[];
    readonly ran: readonly string[];
    readonly refused: readonly string[];
};

// value: what the command line said: its exit and its two streams.
type Said = { exit: number; stderr: string; stdout: string };

// value: the environment the engine and the command line of the proof are handed: the system's own folders alone on
// the PATH, git found in `/usr/bin`, and the engine's own `tart` as its hypervisor.
const adds = { PATH: '/usr/bin:/bin', SPWN_MACHINES_HYPERVISOR: 'tart' };

// value: the run of the identity's effect that writes the address of @fleet/base's `git-identity`, its value left out.
const identityWritten = 'git config --file .config/git/spwn-identity user.email ';

// invariant: the fleet is a throwaway clone the owner keeps in his home: a repository of git holding the fixture in one
// commit, its origin the fleet's address, written by its owner alone, as `sources add --clone` judges a clone.
function cloned(home: string): string {
    const clone = join(home, 'Developer', 'studio-fleet');
    mkdirSync(clone, { mode: 0o755, recursive: true });
    cpSync(fleet, clone, { recursive: true });
    chmodSync(join(clone, '..'), 0o755);
    for (const args of [
        ['init', '-q', '-b', 'main'],
        ['add', '-A'],
        ['-c', 'user.name=a', '-c', 'user.email=a@a', 'commit', '-q', '-m', 'fleet'],
        ['remote', 'add', 'origin', 'https://github.com/jterrazz/studio-fleet.git'],
    ]) {
        const ran = Bun.spawnSync(
            ['/bin/sh', '-c', 'umask 022 && exec /usr/bin/git "$@"', 'git', '-C', clone, ...args],
            { env: { HOME: home, PATH: '/usr/bin:/bin' } },
        );
        if (ran.exitCode !== 0) {
            throw new Error(`git ${args.join(' ')}: ${ran.stderr.toString()}`);
        }
    }
    chmodSync(clone, 0o755);
    chmodSync(join(clone, '.git'), 0o755);
    return clone;
}

// value: an engine of the proof opened as the app opens it, in the root of the computer, in a home of its own, its
// `tart` holding the image `base` of the system given and every program of a guest emulated; the place, the file of
// the guest's state, and the engine, its stdin held.
async function openedOver(system: 'linux' | 'macos'): Promise<{
    readonly engine: ReturnType<typeof opened>;
    readonly place: Place;
    readonly state: string;
}> {
    const place = placed();
    marked(place.home);
    const runs = join(homed(), 'tart-runs');
    ownTart(place, guests(runs));
    const base = join(place.machines, 'vms', 'base');
    mkdirSync(base, { mode: 0o700, recursive: true });
    const os = system === 'linux' ? 'linux' : 'darwin';
    writeFileSync(join(base, 'config.json'), `{"os":"${os}"}`, { mode: 0o600 });
    const state = join(homed(), 'guest.json');
    writeFileSync(state, JSON.stringify({ held: [], ran: [], refused: [], system }));
    const programs = join(place.machines, 'programs');
    mkdirSync(programs, { mode: 0o700, recursive: true });
    for (const name of emulated) {
        writeFileSync(
            join(programs, name),
            `exec '${process.execPath}' '${guestProgram}' '${state}' '${name}' "$@"\n`,
            { mode: 0o700 },
        );
    }
    const engine = opened(place.home, adds);
    if (!(await soon(async () => await answers(place.socket)))) {
        throw new Error('the engine of the proof did not open');
    }
    return { engine, place, state };
}

// value: the machine `dev` made from the image `base` and started, each answered.
async function started(place: Place): Promise<readonly boolean[]> {
    const made: boolean[] = [];
    for (const line of [
        '{"call":"machines.create","input":{"name":"dev","image":"base"}}',
        '{"call":"machines.start","input":{"name":"dev"}}',
    ]) {
        const answered = await call(place, line);
        made.push(answered.startsWith('{"answer"'));
    }
    return made;
}

function said(place: Place, args: readonly string[]): Said {
    return told(place.home, args, adds);
}

// value: how a command ended, as the proof compares it: its exit, and, when it failed, all it said.
function outcome(ran: Said): readonly [number, string] {
    return [ran.exit, ran.exit === 0 ? ran.stderr : `${ran.stderr}${ran.stdout}`];
}

function isTexts(value: unknown): value is readonly string[] {
    return Array.isArray(value) && value.every((one) => typeof one === 'string');
}

// value: what the emulated guest kept of its runs, read from its file.
function keptBy(state: string): Kept {
    const read: unknown = JSON.parse(readFileSync(state, 'utf8'));
    const field = (name: keyof Kept): readonly string[] => {
        const value: unknown =
            typeof read === 'object' && read !== null ? Reflect.get(read, name) : undefined;
        if (!isTexts(value)) {
            throw new Error(`the guest kept no list of texts as ${name}`);
        }
        return value;
    };
    return { held: field('held'), ran: field('ran'), refused: field('refused') };
}

// value: the digest a plan answered, read from its document.
function digestOf(stdout: string): string {
    return /"digest":"(?<digest>[^"]+)"/u.exec(stdout)?.groups?.digest ?? '';
}

describe('fleet', () => {
    // invariant: the fleet's Linux bench is made through the real program, as the owner makes it on a real day (MF day
    // M1, plan amendment 201): a throwaway clone of the fleet is followed by `sources add --clone`, then a fresh Ubuntu
    // follows @fleet/linux-dev, plans it, and applies the plan it read by its digest; every key of the file, the
    // settings @fleet/base gives among them, reaches a brick that reads the Library the source added.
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
            applied.stdout.includes(`"digest":"${digest}"`),
            guest.refused,
            ended,
        ]).toStrictEqual([[true, true], [0, ''], [0, ''], [0, ''], false, [0, ''], true, [], 0]);
        expect([
            ...['apt:git', 'bun', 'bun:agent-browser@1.0.0'].map((one) => guest.held.includes(one)),
            guest.ran.some((one) => one.startsWith(identityWritten)),
        ]).toStrictEqual([true, true, true, true]);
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
    }, 120_000);
});
