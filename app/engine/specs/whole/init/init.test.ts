import { chmodSync, existsSync, lstatSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { asked } from '../../../__tests__/__setup__/ground.ts';
import {
    answers,
    endedWithin,
    opened,
    placed,
    soon,
    theirs,
    told,
    unmade,
} from '../__setup__/homes.ts';
import { inventory, moved } from '../__setup__/kept.ts';
import { guests, ownTart } from '../__setup__/life.ts';

afterAll(async () => {
    await unmade();
});

// value: the roots of the system at their defaults under a home, where another program keeps its tree.
function defaults(home: string): Readonly<Record<string, string>> {
    return {
        XDG_CACHE_HOME: join(home, '.cache'),
        XDG_CONFIG_HOME: join(home, '.config'),
        XDG_DATA_HOME: join(home, '.local', 'share'),
        XDG_STATE_HOME: join(home, '.local', 'state'),
    };
}

// value: a home seeded with what another program keeps in it: its state with its socket and lock, its data, its
// settings, its cache and a command of its own in `~/.local/bin`.
function seeded(home: string): string {
    const state = theirs(join(home, '.local', 'state', 'other'));
    for (const [name, content, mode] of [
        ['.local/share/other/machines.json', '[]\n', 0o600],
        ['.local/bin/other', '#!/bin/sh\nexit 0\n', 0o755],
        ['.config/other/settings.yaml', 'theme: dark\n', 0o600],
        ['.cache/other/images.json', '{}\n', 0o600],
    ] as const) {
        mkdirSync(join(home, name, '..'), { mode: 0o700, recursive: true });
        writeFileSync(join(home, name), content, { mode });
    }
    return state;
}

// value: the folders the first run makes, under the folder of the program's data.
const folders = [
    '.local/share/spwn-next',
    '.local/share/spwn-next/vms',
    '.local/share/spwn-next/sources',
];

describe('init', () => {
    // invariant: the first run reads nothing of another program's tree and writes nothing of it. A home seeded with
    // that tree, its folder of state closed to everyone, sees the engine opened, `init` asked twice and the preferences
    // read; then every seeded path is the same bytes with the same time of change, and every new path lies under one of
    // the four `spwn-next` folders, the folders of data among them.
    test("testInitWritesNothingOfTheReleasedTree: init twice and the preferences read leave another program's tree as it was, and make the folders of data", async () => {
        // Given - a home seeded with another program's tree, its folder of state closed to everyone, and an engine open
        const place = placed();
        const other = seeded(place.home);
        const before = inventory(place.home);
        chmodSync(other, 0);
        const adds = defaults(place.home);
        const engine = opened(place.home, adds);
        const opening = await soon(async () => await answers(place.socket));

        // When - init is asked with a name, then again, and the preferences are read
        const first = await asked(place.socket, '{"call":"setup.init","input":{"name":"macbook"}}');
        const again = await asked(place.socket, '{"call":"setup.init","input":{}}');
        const preferences = told(place.home, ['preferences', 'show', '--json'], adds);
        await engine.stdin.end();
        const ended = await endedWithin(engine);
        chmodSync(other, 0o700);

        // Then - each answered, the engine ended, nothing of the other tree moved, and the folders of data were made
        expect([
            opening,
            first,
            again.startsWith('{"answer":{"name":"macbook",'),
            preferences,
        ]).toStrictEqual([
            true,
            '{"answer":{"name":"macbook","folders":["~/.local/share/spwn-next","~/.local/share/spwn-next/vms","~/.local/share/spwn-next/sources"]}}\n',
            true,
            {
                exit: 0,
                stderr: '',
                stdout: '{"data":{"file":"~/.config/spwn-next/preferences.yaml","found":false,"unread":[]},"citation":null,"machine":null}\n',
            },
        ]);
        expect([
            ended,
            moved(before, inventory(place.home)),
            folders.map((folder) => {
                const at = join(place.home, folder);
                return existsSync(at) && lstatSync(at).isDirectory();
            }),
        ]).toStrictEqual([0, [], [true, true, true]]);
    }, 60_000);

    // invariant: the engine as composed judges This Mac's name by the machine brick's rule, so a name macOS gives a Mac,
    // "Mac Mini" with its capital and its space, is kept, and "This Mac" is refused (plan amendments 193 (3) and 195,
    // GUIDE-FIX finding 3).
    test('the composed engine keeps "Mac Mini" as the name of This Mac and refuses "This Mac"', async () => {
        // Given - an engine open on a home of its own
        const place = placed();
        const engine = opened(place.home, defaults(place.home));
        const opening = await soon(async () => await answers(place.socket));

        // When - init is asked with the name macOS gives a Mac mini, then with the name of no Mac
        const kept = await asked(place.socket, '{"call":"setup.init","input":{"name":"Mac Mini"}}');
        const refused = await asked(
            place.socket,
            '{"call":"setup.init","input":{"name":"This Mac"}}',
        );
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - the first kept as typed, the second refused in its own mode, setup.this-mac
        expect([
            opening,
            kept.startsWith('{"answer":{"name":"Mac Mini",'),
            refused.includes('"code":"setup.this-mac"'),
            ended,
        ]).toStrictEqual([true, true, true, 0]);
    }, 60_000);

    // invariant: an account whose engine was never set up lists its machines on its own tart at once: there is no marker
    // to make first, and no call makes one (DECISIONS 2026-12-15, "no marker").
    test('any account: init makes no marker, and machines.list answers from tart with nothing made first', async () => {
        // Given - an engine in a fresh home, its tart writing down every run
        const place = placed();
        const runs = join(place.home, 'runs');
        ownTart(place, guests(runs));
        const engine = opened(place.home);
        const opening = await soon(async () => await answers(place.socket));
        const file = join(place.home, '.config', 'spwn-next', 'own-machines');

        // When - the first run is asked with a name, then the machines listed, then setup.own asked
        const init = await asked(place.socket, '{"call":"setup.init","input":{"name":"ops"}}');
        const listed = await asked(place.socket, '{"call":"machines.list","input":{}}');
        const own = await asked(place.socket, '{"call":"setup.own","input":{},"confirmed":true}');
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - named, the machines listed from tart, no marker anywhere, and setup.own a call no brick answers
        expect([
            opening,
            init.startsWith('{"answer":{"name":"ops",'),
            listed.startsWith('{"answer":{"machines":['),
            existsSync(runs),
            existsSync(file),
            own.includes('"code":"call.unknown"'),
            own.includes('machine.unmarked'),
            ended,
        ]).toStrictEqual([true, true, true, true, false, true, false, 0]);
    }, 60_000);

    // invariant: the name a first run kept is the name this Mac shows itself by: `devices show` of this Mac reads it from
    // the memory of the setup, and none before any was kept (E2E-FIX-A #17).
    test('devices show names this Mac by the name setup init kept, and by none before it', async () => {
        // Given - an engine in a fresh home
        const place = placed();
        const engine = opened(place.home);
        const opening = await soon(async () => await answers(place.socket));

        // When - this Mac is shown, then named by its first run, then shown again
        const before = await asked(place.socket, '{"call":"devices.show","input":{}}');
        await asked(place.socket, '{"call":"setup.init","input":{"name":"ops"}}');
        const after = await asked(place.socket, '{"call":"devices.show","input":{}}');
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - no name before, the kept one after
        expect([
            opening,
            before.startsWith('{"answer":{"name":"","this":true,'),
            after.startsWith('{"answer":{"name":"ops","this":true,'),
            ended,
        ]).toStrictEqual([true, true, true, 0]);
    }, 60_000);
});
