import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { inTree, soon, told, unmade } from '../__setup__/homes.ts';
import type { Place } from '../__setup__/homes.ts';
import { call, tartOf } from '../__setup__/life.ts';
import { watched } from '../__setup__/watched.ts';
import { machine } from './__setup__/machine.ts';

afterAll(async () => {
    await unmade();
});

// value: the programs that say what the disk of the guest holds, and `sh`, which the free of a folder runs there.
const programs: Readonly<Record<string, string>> = {
    df: 'used=70000; [ -e "$(dirname "$0")/freed" ] && used=40000\nprintf "Filesystem 1024-blocks Used Available Capacity Mounted on\\n/dev/vda1 100000 %s %s 40%% /\\n" "$used" "$((100000 - used))"\n',
    printenv: 'echo /home/admin\n',
    sh: ': > "$(dirname "$0")/freed"\n',
};

const reads = [
    { call: 'hypervisor.show' },
    { call: 'images.list' },
    { call: 'library.list' },
    { call: 'library.show', input: { name: 'mine' } },
    { call: 'machinefile.list', input: { machine: 'dev' } },
    { call: 'settings.levels', input: { machine: 'dev' } },
    { call: 'storage.show', input: { machine: 'dev' } },
] as const;

// value: the reads that have an answer when the watch opens, all but the file nobody made yet.
const there = reads.map((one) => one.call).filter((name) => name !== 'library.show');

type Fact = { answer?: unknown; failure?: unknown; key: string; stale: boolean };

function isFacts(value: unknown): value is readonly Fact[] {
    return Array.isArray(value) && value.every((one) => typeof one === 'object' && 'key' in one);
}

function fieldOf(value: unknown, name: string): unknown {
    return typeof value === 'object' && value !== null ? Reflect.get(value, name) : undefined;
}

function factsIn(text: string): readonly Fact[] {
    const read: unknown = JSON.parse(text);
    const facts = fieldOf(fieldOf(read, 'each'), 'facts');
    return isFacts(facts) ? facts : [];
}

// value: the reads whose answer the messages given change, each by its name, over what was known of each before.
function changedBy(known: Map<string, string>, texts: readonly string[]): readonly string[] {
    const changed = new Set<string>();
    for (const { answer, failure, key, stale } of texts.flatMap(factsIn)) {
        const now = JSON.stringify([answer, failure]);
        if (!stale && known.get(key) !== now) {
            known.set(key, now);
            changed.add(key.split(' ')[0] ?? key);
        }
    }
    return [...changed].toSorted();
}

function mine(place: Place): void {
    writeFileSync(join(place.home, 'dev.yaml'), 'settings:\n  timezone: utc\n', { mode: 0o600 });
}

// value: the property list of the engine's own copy of `tart`, laid by hand, with another version.
function another(place: Place): void {
    const info = join(dirname(tartOf(place)), '..', 'Info.plist');
    writeFileSync(info, '<key>CFBundleShortVersionString</key><string>9.9.9</string>', {
        mode: 0o600,
    });
}

describe('bricks', () => {
    // invariant: every wait here ends long before the oldest answer a watch may show, so what is heard is the act's.
    test('each act of the command line reaches an open watch with the reads it changed, and no other', async () => {
        // Given - a running machine, and a watch of the seven reads
        const { left, place, ready } = await machine(programs);
        mine(place);
        const watch = await watched(
            place,
            reads.map((one) => JSON.stringify(one)),
        );
        const known = new Map<string, string>();
        const first = new Set<string>();
        await soon(() => {
            for (const name of changedBy(
                known,
                watch.messages.map(({ text }) => text),
            )) {
                first.add(name);
            }
            return first.size === there.length;
        });
        await Bun.sleep(500);

        // When - an act that changes each is run from a terminal, one after the other
        const heard: unknown[] = [];
        const acts: readonly (readonly [args: readonly string[], by?: () => void])[] = [
            [['library', 'new', 'plugin', 'mine']],
            [['settings', 'set', 'timezone', 'utc', '--on', 'dev']],
            [['storage', 'free', '--on', 'dev', '--folder', '.cache', '--yes']],
            [['machinefile', 'follow', join(place.home, 'dev.yaml'), '--on', 'dev']],
            [['library', 'new', 'image', 'bare']],
            [
                ['setup', 'init', '--name', 'proof'],
                () => {
                    another(place);
                },
            ],
        ];
        for (const [args, by] of acts) {
            by?.();
            const at = watch.messages.length;
            const ran = told(place.home, args, {
                PATH: '/usr/bin:/bin',
                SPWN_MACHINES_HYPERVISOR: 'tart',
            });
            await soon(() => watch.messages.length > at);
            await Bun.sleep(1500);
            const texts = watch.messages.slice(at).map(({ text }) => text);
            heard.push([args[0], ran.exit === 0 ? '' : ran.stderr, changedBy(known, texts)]);
        }
        watch.left();
        const ended = await left();

        // Then - each act was heard by the reads it changed alone
        expect([ready, [...first].toSorted(), ended]).toStrictEqual([true, there, 0]);
        expect(heard).toStrictEqual([
            ['library', '', ['library.list', 'library.show']],
            ['settings', '', ['settings.levels']],
            ['storage', '', ['storage.show']],
            ['machinefile', '', ['machinefile.list']],
            ['library', '', ['images.list', 'library.list']],
            ['setup', '', ['hypervisor.show']],
        ]);
    }, 120_000);

    // invariant: a start on a Mac places the device's key as root and stops a machine that refuses it, so the guest of
    // these proofs takes that step on every system, where a system without a device key never asks it.
    test('a guest of the proof takes the root step a start on a Mac asks', async () => {
        // Given - a running machine that holds the programs given alone
        const { left, place } = await machine(programs);

        // When - the step that places the key is asked as root, then a program it does not hold
        const exits = [
            ['sudo', '-n', '--', '/bin/mkdir', '-p', '/home/admin/.ssh'],
            ['absent'],
        ].map(
            (asked) =>
                inTree([tartOf(place), 'exec', 'dev', ...asked], { TART_HOME: place.machines })
                    .exit,
        );
        await left();

        // Then - the step is taken, and the other is absent
        expect(exits).toStrictEqual([0, 127]);
    }, 60_000);

    // invariant: a list of `tart` costs the Mac a program and its disk, so a read asks it once whatever it says of it.
    test('the images are read with one list of tart', async () => {
        // Given - an open engine that holds an image and a machine
        const { left, place, ready, runs } = await machine();
        await Bun.sleep(2500);
        const before = readFileSync(runs, 'utf8').length;

        // When - the images are read
        const read = await call(place, '{"call":"images.list","input":{}}');
        const ran = readFileSync(runs, 'utf8').slice(before).trim().split('\n');
        await left();

        // Then - the answer holds them, from one run
        expect([ready, read.startsWith('{"answer"'), ran]).toStrictEqual([
            true,
            true,
            ['list --format json'],
        ]);
    }, 60_000);
});
