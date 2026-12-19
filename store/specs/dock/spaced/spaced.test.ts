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
// `persistent-apps`, then a line `pa:` for each item, a line `autohide:1` or `autohide:0` while it holds `autohide`,
// and any other default a line of its own.
const defaults = [
    '#!/bin/sh',
    's="$HOME/.fake-dock"; touch "$s"',
    'case $1 in',
    '  export) [ ! -f "$HOME/fail-export" ] || exit 1; cp "$s" "$3" ;;',
    '  import) cp "$3" "$s" ;;',
    `  read-type) grep -q '^autohide:' "$s" || exit 1; echo 'Type is boolean' ;;`,
    `  read) grep '^autohide:' "$s" | cut -c10- ;;`,
    `  write) case $3:$4 in autohide:*) if [ "$5" = true ]; then v=1; else v=0; fi; { grep -v '^autohide:' "$s" || :; echo "autohide:$v"; } > "$s.n"; mv "$s.n" "$s" ;; *:-array) { grep -v '^pa' "$s" || :; echo pa; } > "$s.n"; mv "$s.n" "$s" ;; *:-array-add) printf 'pa:%s\\n' "$5" >> "$s" ;; esac ;;`,
    `  delete) case $3 in autohide) { grep -v '^autohide:' "$s" || :; } > "$s.n" ;; *) { grep -v '^pa' "$s" || :; } > "$s.n" ;; esac; mv "$s.n" "$s" ;;`,
    'esac',
].join('\n');

// value: a `plutil` of the proofs, reading that file as macOS's reads a property list: `persistent-apps` whole, or
// one field of one item, and `persistent-apps` replaced whole.
const plutil = [
    '#!/bin/sh',
    'case $1 in',
    '  -extract) key=$2 out=$5 in=$6; if [ "$4" = -expect ]; then out=$7 in=$8; fi',
    '    case $key in',
    '      persistent-apps)',
    '        grep -qx pa "$in" || exit 1',
    '        if [ "$3" = raw ]; then',
    '          [ ! -f "$HOME/fail-count" ] || exit 1',
    '          grep -c "^pa:" "$in" || :',
    '        else',
    '          [ ! -f "$HOME/fail-extract" ] || { echo partial > "$out"; exit 1; }',
    '          [ ! -f "$HOME/fail-empty" ] || { : > "$out"; exit 0; }',
    '          grep "^pa" "$in" > "$out"',
    '        fi ;;',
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
            [
                'apps',
                'none',
                'app:Zed',
                'spacer:full',
                'app:Final Cut Pro',
                'spacer:small',
                'app:System Settings',
            ],
            ['Dock'],
        ]);
        expect(steps.map((step) => restartOf(step))).toStrictEqual([undefined, 'Dock']);
        expect(
            effect()
                .set?.(JSON.stringify({ apps: ['spacer'] }))?.[0]
                ?.run()
                .slice(6),
        ).toStrictEqual(['app:spacer']);
        expect(steps[0]?.does()).toBe(
            'write the Dock, left to right: Zed, a full spacer, Final Cut Pro, a small spacer, System Settings; whether it hides itself given back where Spwn set them',
        );
        expect(steps[0]?.files()).toStrictEqual([
            'Library/Preferences/com.apple.dock.plist',
            '.config/dock-spwn/persistent-apps.plist',
            '.config/dock-spwn/persistent-apps.sum',
            '.config/dock-spwn/autohide.before',
            '.config/dock-spwn/autohide.sum',
        ]);
    });

    test('a Dock of another shape, an app named with markup, or a gap of no width is refused in a sentence', () => {
        // Given - values that are no Dock
        const values = [
            'Zed',
            JSON.stringify(['Zed']),
            JSON.stringify({}),
            JSON.stringify({ apps: ['Zed'], autohide: 'yes' }),
            JSON.stringify({ apps: ['Zed'], size: 48 }),
            JSON.stringify({ apps: ['<string>x</string>'] }),
            JSON.stringify({ apps: [{ spacer: 'wide' }] }),
            JSON.stringify({ apps: [{ spacer: 'full', app: 'Zed' }] }),
        ];

        // When - each is handed to the effect
        const said = values.map((value) => refusal(() => effect().set?.(value)));

        // Then - each is refused, and an app's name rides only as plain text
        const noDock =
            'it is no Dock: `apps:`, a list of apps and spacers, `autohide:`, yes or no, or both, and no other key';
        expect(said).toStrictEqual([
            noDock,
            noDock,
            noDock,
            noDock,
            noDock,
            "item 1 of `apps` is no app's name: letters, digits, spaces and `._+()-`, as its bundle is named",
            "item 1 of `apps` is neither an app's name nor `{ spacer: full }` or `{ spacer: small }`",
            "item 1 of `apps` is neither an app's name nor `{ spacer: full }` or `{ spacer: small }`",
        ]);
    });

    test.each(['export', 'extract', 'empty', 'count'])(
        'a failed %s leaves every pin and no backup',
        (failure) => {
            // Given - a pinned app and an unreadable Dock
            const at = mac();
            const before = dockOf(at);
            writeFileSync(join(at, `fail-${failure}`), '');
            const [write] = effect().set?.(JSON.stringify({ apps: [], autohide: false })) ?? [];

            // When - the step would clear the list
            const exit = run(at, write?.run() ?? []);

            // Then - it refuses before changing either preference or keeping a partial backup
            expect(exit).not.toBe(0);
            expect(dockOf(at)).toBe(before);
            expect(readdirSync(join(at, '.config/dock-spwn'))).toStrictEqual([]);
        },
    );

    test.each(['export', 'count'])(
        'a failed %s on a later write or undo keeps the backup',
        (failure) => {
            // Given - a Dock already replaced with an empty list
            const at = mac();
            const before = dockOf(at);
            const [clear] = effect().set?.(JSON.stringify({ apps: [] })) ?? [];
            const [replace] = effect().set?.(JSON.stringify({ apps: ['Zed'] })) ?? [];
            const undo = effect().undo[0]?.run() ?? [];
            expect(run(at, clear?.run() ?? [])).toBe(0);
            const marker = join(at, `fail-${failure}`);
            writeFileSync(marker, '');

            // When - a second replacement and an undo both fail to read it
            const again = run(at, replace?.run() ?? []);
            const refused = run(at, undo);

            // Then - nothing changed and a later undo can still restore every pin
            expect(again).not.toBe(0);
            expect(refused).not.toBe(0);
            expect(dockOf(at)).toBe('autohide:1\npa\n');
            rmSync(marker);
            expect([run(at, undo), dockOf(at)]).toStrictEqual([0, before]);
        },
    );

    test.each([
        ['empty', ''],
        ['ordered', `${tile('/Applications/Notes.app')}\n${tile('/Applications/Safari.app')}\n`],
    ] as const)(
        'the first list is saved whole across replacements and restored on undo (%s)',
        (_kind, pins) => {
            // Given - an empty array or two ordered pins beside another preference
            const at = mac();
            const before = `autohide:1\npa\n${pins}`;
            writeFileSync(join(at, '.fake-dock'), before);
            const [write] = effect().set?.(JSON.stringify({ apps: ['Zed'] })) ?? [];
            const [clear] = effect().set?.(JSON.stringify({ apps: [] })) ?? [];

            // When - Spwn replaces the pins twice
            expect([run(at, write?.run() ?? []), run(at, clear?.run() ?? [])]).toStrictEqual([
                0, 0,
            ]);

            // Then - the backup is the original array, including an empty one, and undo restores it exactly
            const saved = join(at, '.config/dock-spwn/persistent-apps.plist');
            expect(readFileSync(saved, 'utf8')).toBe(`pa\n${pins}`);
            expect(dockOf(at)).toBe('autohide:1\npa\n');
            expect(run(at, effect().undo[0]?.run() ?? [])).toBe(0);
            expect(dockOf(at)).toBe(before);
        },
    );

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
        writeFileSync(join(changed, '.fake-dock'), dockOf(changed).replace('autohide:1\n', ''));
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

    // invariant: `autohide` is written as yes or no beside the apps, keeping what it held before; a value that drops it
    // gives it back while it is as Spwn wrote it, and the undo gives back both parts; one he changed since is his.
    test('autohide is written beside the apps, given back when the value drops it, and left once he changed it', () => {
        // Given - a Dock hidden by his word, a Dock that never said, and Spwn writes both always shown
        const both = effect().set?.(JSON.stringify({ apps: ['Zed'], autohide: false })) ?? [];
        const apps = effect().set?.(JSON.stringify({ apps: ['Zed'] })) ?? [];
        const [undo] = effect().undo;
        const kept = mac();
        const changed = mac();
        writeFileSync(join(changed, '.fake-dock'), dockOf(changed).replace('autohide:1\n', ''));
        const before = dockOf(kept);
        const writes = [kept, changed].map((at) => run(at, both[0]?.run() ?? []));
        const shown = [dockOf(kept), dockOf(changed)].map((dock) =>
            dock.split('\n').find((one) => one.startsWith('autohide:')),
        );

        // When - on the first the value drops autohide, then the Dock is taken back; on the second he sets it again
        const dropped = run(kept, apps[0]?.run() ?? []);
        const afterDrop = dockOf(kept)
            .split('\n')
            .find((one) => one.startsWith('autohide:'));
        const undone = run(kept, undo?.run() ?? []);
        const his = run(changed, [
            join(changed, '.bin/defaults'),
            'write',
            'com.apple.dock',
            'autohide',
            '-bool',
            'true',
        ]);
        const hisUndo = run(changed, undo?.run() ?? []);

        // Then - shown while Spwn holds it, his value back once dropped, the first Dock whole again, his word kept
        expect(both[0]?.does()).toBe('write the Dock, left to right: Zed; always shown');
        expect([writes, shown, dropped, afterDrop, undone, his, hisUndo]).toStrictEqual([
            [0, 0],
            ['autohide:0', 'autohide:0'],
            0,
            'autohide:1',
            0,
            0,
            0,
        ]);
        expect([
            dockOf(kept).split('\n').toSorted(),
            readdirSync(join(kept, '.config/dock-spwn')),
        ]).toStrictEqual([before.split('\n').toSorted(), []]);
        expect(
            dockOf(changed)
                .split('\n')
                .find((one) => one.startsWith('autohide:')),
        ).toBe('autohide:1');
    });

    // invariant: a value of `autohide` alone leaves the apps as they are, and the Dock may be set on This Mac.
    test('autohide alone leaves the apps, and the Dock may change This Mac', () => {
        // Given - a fake Mac, and a value of autohide alone
        const at = mac();
        const before = dockOf(at)
            .split('\n')
            .filter((one) => one.startsWith('pa'));
        const [write] = effect().set?.(JSON.stringify({ autohide: true })) ?? [];

        // When - it is written
        const exit = run(at, write?.run() ?? []);

        // Then - the apps are his still, autohide yes, and the effect says it may change This Mac
        expect([
            exit,
            dockOf(at)
                .split('\n')
                .filter((one) => one.startsWith('pa')),
            write?.does(),
            effect().thisMac,
            effect().admin,
        ]).toStrictEqual([
            0,
            before,
            'write the Dock, hidden until the pointer reaches it; its apps given back where Spwn set them',
            true,
            false,
        ]);
    });
});
