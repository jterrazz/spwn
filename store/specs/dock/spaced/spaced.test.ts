import { restartOf } from '@spwn/core/plugin';
import {
    chmodSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { effect } from '../../../plugins/dock/effect.ts';
import { refusal } from '../../__setup__/said.ts';

// value: a `defaults` of the proofs for the Dock alone: its domain one file under the home, a line `pa` while it holds
// `persistent-apps`, then a line `pa:` for each item, and any other default a line of its own.
const defaults = [
    '#!/bin/sh',
    's="$HOME/.fake-dock"; touch "$s"',
    'case $1 in',
    '  export) cp "$s" "$3" ;;',
    '  import) cp "$3" "$s" ;;',
    `  write) case $4 in -array) { grep -v '^pa' "$s" || :; echo pa; } > "$s.n"; mv "$s.n" "$s" ;; -array-add) printf 'pa:%s\\n' "$5" >> "$s" ;; esac ;;`,
    `  delete) { grep -v '^pa' "$s" || :; } > "$s.n"; mv "$s.n" "$s" ;;`,
    'esac',
].join('\n');

// value: a `plutil` of the proofs, reading that file as macOS's reads a property list: `persistent-apps` whole, or
// one field of one item, and `persistent-apps` replaced whole.
const plutil = [
    '#!/bin/sh',
    'case $1 in',
    '  -extract) key=$2 out=$5 in=$6',
    '    case $key in',
    `      persistent-apps) grep -qx pa "$in" || exit 1; grep '^pa' "$in" > "$out" ;;`,
    `      *) i=\${key#persistent-apps.}; i=\${i%%.*}; f=\${key#persistent-apps.$i.}`,
    `        l=$(grep '^pa:' "$in" | sed -n "$((i + 1))p"); [ -n "$l" ] || exit 1`,
    `        case $f in tile-type) n=tile-type ;; *) n=_CFURLString ;; esac`,
    `        v=$(printf '%s' "$l" | sed -n "s|.*<key>$n</key><string>\\([^<]*\\)</string>.*|\\1|p"); [ -n "$v" ] || exit 1`,
    `        printf '%s\\n' "$v" ;;`,
    '    esac ;;',
    `  -replace) { grep -v '^pa' "$5" || :; printf '%s\\n' "$4"; } > "$5.n"; mv "$5.n" "$5" ;;`,
    'esac',
].join('\n');

function tile(path: string): string {
    return `pa:<dict><key>tile-data</key><dict><key>file-data</key><dict><key>_CFURLString</key><string>${path}</string><key>_CFURLStringType</key><integer>0</integer></dict></dict><key>tile-type</key><string>file-tile</string></dict>`;
}

const roots: string[] = [];

// value: a fake Mac: a home whose Dock holds Safari and a default of his, its apps in `~/Applications`.
function mac(): string {
    const made = mkdtempSync(join(tmpdir(), 'dock-spaced-'));
    const at = realpathSync(made);
    roots.push(at);
    mkdirSync(join(at, '.bin'));
    for (const [name, text] of [
        ['defaults', defaults],
        ['plutil', plutil],
    ] as const) {
        writeFileSync(join(at, '.bin', name), `${text}\n`);
        chmodSync(join(at, '.bin', name), 0o755);
    }
    for (const app of ['Zed', 'Terminal']) {
        mkdirSync(join(at, 'Applications', `${app}.app`), { recursive: true });
    }
    const safari = tile('/Applications/Safari.app');
    writeFileSync(join(at, '.fake-dock'), `autohide:1\npa\n${safari}\n`);
    return at;
}

function run(at: string, words: readonly string[]): number {
    return Bun.spawnSync([...words], {
        cwd: at,
        env: { HOME: at, PATH: `${at}/.bin:/usr/bin:/bin` },
        stderr: 'pipe',
        stdout: 'pipe',
    }).exitCode;
}

function dockOf(at: string): string {
    return readFileSync(join(at, '.fake-dock'), 'utf8');
}

describe('spaced', () => {
    afterEach(() => {
        for (const root of roots.splice(0)) {
            rmSync(root, { force: true, recursive: true });
        }
    });

    test('the Dock is written in order, a gap by its own map, then restarted by a step of its own', () => {
        // Given - a Dock of apps and gaps, as a Machinefile's `settings: dock: apps:` hands it, keys sorted
        const value = JSON.stringify({
            apps: [
                'Zed',
                { spacer: 'full' },
                'Final Cut Pro',
                { spacer: 'small' },
                'System Settings',
            ],
        });

        // When - its steps are read
        const steps = effect().set?.(value) ?? [];

        // Then - each item one word in order, an app called spacer still an app, then the Dock's one shared restart
        expect(steps.map((step) => step.run().slice(4))).toStrictEqual([
            ['app:Zed', 'spacer:full', 'app:Final Cut Pro', 'spacer:small', 'app:System Settings'],
            ['Dock'],
        ]);
        expect(steps.map((step) => restartOf(step))).toStrictEqual([undefined, 'Dock']);
        expect(
            effect()
                .set?.(JSON.stringify({ apps: ['spacer'] }))?.[0]
                ?.run()
                .slice(4),
        ).toStrictEqual(['app:spacer']);
        expect(steps[0]?.does()).toBe(
            'write the Dock, left to right: Zed, a full spacer, Final Cut Pro, a small spacer, System Settings',
        );
        expect(steps[0]?.files()).toStrictEqual([
            'Library/Preferences/com.apple.dock.plist',
            '.config/dock-spwn/persistent-apps.plist',
            '.config/dock-spwn/persistent-apps.sum',
        ]);
    });

    test('a Dock of another shape, an app named with markup, or a gap of no width is refused in a sentence', () => {
        // Given - values that are no Dock
        const values = [
            'Zed',
            JSON.stringify(['Zed']),
            JSON.stringify({ apps: ['Zed'], autohide: true }),
            JSON.stringify({ apps: ['<string>x</string>'] }),
            JSON.stringify({ apps: [{ spacer: 'wide' }] }),
            JSON.stringify({ apps: [{ spacer: 'full', app: 'Zed' }] }),
        ];

        // When - each is handed to the effect
        const said = values.map((value) => refusal(() => effect().set?.(value)));

        // Then - each is refused, and an app's name rides only as plain text
        expect(said).toStrictEqual([
            'it is no Dock: `apps:`, a list of apps and spacers',
            'it is no Dock: `apps:`, a list of apps and spacers, and no other key',
            'it is no Dock: `apps:`, a list of apps and spacers, and no other key',
            "item 1 of `apps` is no app's name: letters, digits, spaces and `._+()-`, as its bundle is named",
            "item 1 of `apps` is neither an app's name nor `{ spacer: full }` or `{ spacer: small }`",
            "item 1 of `apps` is neither an app's name nor `{ spacer: full }` or `{ spacer: small }`",
        ]);
    });

    test('the undo gives the Dock back, then restarts it', () => {
        // Given - the steps that take the Dock back
        const { undo } = effect();

        // Then - the Dock as it was is given back, then the Dock restarts
        expect(undo.map((step) => restartOf(step))).toStrictEqual([undefined, 'Dock']);
        expect(effect().sound()).toBeUndefined();
    });

    // invariant: the undo gives the Dock back only while it is as Spwn wrote it: one he changed since is his, and left;
    // what Spwn kept is forgotten either way.
    test('the undo gives back a Dock as Spwn wrote it, and leaves one he changed since', () => {
        // Given - two fake Macs whose Dock Spwn wrote, then on the second he adds an app to the Dock
        const value = JSON.stringify({ apps: ['Zed', { spacer: 'full' }, 'Terminal'] });
        const [write] = effect().set?.(value) ?? [];
        const [undo] = effect().undo;
        const kept = mac();
        const changed = mac();
        const before = dockOf(kept);
        const writes = [kept, changed].map((at) => run(at, write?.run() ?? []));
        const added = run(changed, [
            join(changed, '.bin/defaults'),
            'write',
            'com.apple.dock',
            'persistent-apps',
            '-array-add',
            tile('/Applications/Notes.app').slice(3),
        ]);
        const his = dockOf(changed);

        // When - the Dock is taken back on each
        const undos = [kept, changed].map((at) => run(at, undo?.run() ?? []));

        // Then - the first Dock is as it was, the second as he left it, and nothing Spwn kept stays
        expect([writes, added, undos]).toStrictEqual([[0, 0], 0, [0, 0]]);
        expect(his.split('\n').filter((one) => one.startsWith('pa'))).toHaveLength(5);
        expect([
            dockOf(kept),
            dockOf(changed),
            readdirSync(join(kept, '.config/dock-spwn')),
            readdirSync(join(changed, '.config/dock-spwn')),
        ]).toStrictEqual([before, his, [], []]);
    });
});
