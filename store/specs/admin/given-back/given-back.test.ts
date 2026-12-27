import {
    chmodSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { effect as firewall } from '../../../machines/plugins/firewall/effect.ts';
import { effect as neverSleeps } from '../../../machines/plugins/never-sleeps/effect.ts';
import { effect as restartAfterPowerCut } from '../../../machines/plugins/restart-after-power-cut/effect.ts';

// value: a `pmset` of the proofs: each power source a file `.pm/<source>` holding its minutes before sleep, answered
// by `-g custom` as macOS's answers, and written by `-a`, `-c`, `-b` or `-u`.
function pmset(at: string): string {
    return [
        '#!/bin/sh',
        `d='${at}/.pm'`,
        'case $1 in',
        `  -g) for f in "$d"/*; do s=\${f##*/}; printf '%s Power:\\n Sleep On Power Button 1\\n displaysleep         10\\n sleep                %s\\n disksleep            10\\n' "$s" "$(cat "$f")"; done ;;`,
        '  -a) for f in "$d"/*; do echo "$3" > "$f"; done ;;',
        '  -c) echo "$3" > "$d/AC" ;;',
        '  -b) echo "$3" > "$d/Battery" ;;',
        '  -u) echo "$3" > "$d/UPS" ;;',
        '  *) exit 1 ;;',
        'esac',
    ].join('\n');
}

// value: the firewall's program of the proofs: its state a file `.fw`, `0` off, `1` on, `2` blocking all.
function socketfilterfw(at: string): string {
    return [
        '#!/bin/sh',
        `f='${at}/.fw'`,
        'case $1 in',
        `  --getglobalstate) s=$(cat "$f"); if [ "$s" = 0 ]; then echo "Firewall is disabled. (State = 0)"; else echo "Firewall is enabled. (State = $s)"; fi ;;`,
        `  --setglobalstate) if [ "$2" = on ]; then echo 1 > "$f"; else echo 0 > "$f"; fi ;;`,
        '  *) exit 1 ;;',
        'esac',
    ].join('\n');
}

// value: a `systemsetup` of the proofs: its restart after a cut a file `.rs`, `On`, `Off`, or `none` on a Mac that
// cannot, which answers as a virtual Mac does.
function systemsetup(at: string): string {
    return [
        '#!/bin/sh',
        `f='${at}/.rs'`,
        'r=$(cat "$f")',
        'case $1 in',
        `  -getrestartpowerfailure) if [ "$r" = none ]; then echo 'Restart After Power Failure: Not supported on this machine.'; else echo "Restart After Power Failure: $r"; fi ;;`,
        `  -setrestartpowerfailure) if [ "$r" = none ]; then echo 'Restart After Power Failure: Not supported on this machine.'; exit 1; fi; if [ "$2" = on ]; then echo On > "$f"; else echo Off > "$f"; fi ;;`,
        'esac',
    ].join('\n');
}

const roots: string[] = [];

// value: a fake root of a Mac, its three programs at the paths macOS ships them, each state as given.
function mac(state: Readonly<Record<string, string>>): string {
    const made = mkdtempSync(join(tmpdir(), 'admin-given-back-'));
    const at = realpathSync(made);
    roots.push(at);
    for (const [path, text] of [
        ['usr/bin/pmset', pmset(at)],
        ['usr/libexec/ApplicationFirewall/socketfilterfw', socketfilterfw(at)],
        ['usr/sbin/systemsetup', systemsetup(at)],
    ] as const) {
        const file = join(at, path);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, `${text}\n`);
        chmodSync(file, 0o755);
    }
    for (const [path, text] of Object.entries(state)) {
        const file = join(at, path);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, `${text}\n`);
    }
    return at;
}

// value: a step's words run as the root port runs them, its exit code.
function run(words: readonly string[]): number {
    return (
        Bun.spawnSync([...words], {
            env: { PATH: '/usr/bin:/bin' },
            stderr: 'pipe',
            stdout: 'pipe',
        }).exitCode ?? -1
    );
}

function read(at: string, path: string): string {
    return readFileSync(join(at, path), 'utf8').trim();
}

// value: whether anything Spwn kept of the setting is left under the root.
function keeps(at: string, name: string): boolean {
    return existsSync(join(at, `var/db/spwn/settings/${name}.before`));
}

// value: the exit codes of setting `on`, setting it again, then taking it back, on a fake root.
function setTwiceThenUndo(
    at: string,
    effectOf: (root: string) => ReturnType<typeof firewall>,
    his?: () => void,
): number[] {
    const one = effectOf(at);
    const [set] = one.set?.('on') ?? [];
    const [undo] = one.undo;
    const sets = [run(set?.run() ?? []), run(set?.run() ?? [])];
    his?.();
    return [...sets, run(undo?.run() ?? [])];
}

describe('given-back', () => {
    afterEach(() => {
        for (const root of roots.splice(0)) {
            rmSync(root, { force: true, recursive: true });
        }
    });

    // invariant: taking the firewall back leaves on a firewall that was on before Spwn, turns off one Spwn turned on,
    // and leaves off one he turned off since and blocking all one he set to block all since; what Spwn kept is
    // forgotten each time.
    test('the firewall taken back is left on where it was on before Spwn, and turned off where Spwn turned it on', () => {
        // Given - a Mac whose firewall was on, one blocking all, and three whose firewall was off
        const held = mac({ '.fw': '1' });
        const blocking = mac({ '.fw': '2' });
        const off = mac({ '.fw': '0' });
        const his = mac({ '.fw': '0' });
        const blockedSince = mac({ '.fw': '0' });

        // When - each is set on twice, then taken back; on the last two he turns it off, or to block all, himself before
        const exits = [held, blocking, off].map((at) => setTwiceThenUndo(at, firewall));
        const hisExits = setTwiceThenUndo(his, firewall, () => {
            writeFileSync(join(his, '.fw'), '0\n');
        });
        const blockedSinceExits = setTwiceThenUndo(blockedSince, firewall, () => {
            writeFileSync(join(blockedSince, '.fw'), '2\n');
        });

        // Then - each is as it was before Spwn or as he set it since, and nothing is kept
        expect([...exits, hisExits, blockedSinceExits]).toStrictEqual([
            [0, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
        ]);
        expect(
            [held, blocking, off, his, blockedSince].map((at) => [
                read(at, '.fw'),
                keeps(at, 'firewall'),
            ]),
        ).toStrictEqual([
            ['1', false],
            ['1', false],
            ['0', false],
            ['0', false],
            ['2', false],
        ]);
    });

    // invariant: taking never-sleeps back leaves a Mac that never slept before never sleeping, gives each power source
    // the wait it had before Spwn, and leaves a wait he set since; what Spwn kept is forgotten each time.
    test('never-sleeps taken back leaves a Mac that never slept before awake, and gives each source its wait back', () => {
        // Given - his always-on Mac, never sleeping by his own `pmset sleep 0`, and a laptop of two sources
        const always = mac({ '.pm/AC': '0' });
        const laptop = mac({ '.pm/AC': '10', '.pm/Battery': '5' });
        const his = mac({ '.pm/AC': '10', '.pm/Battery': '5' });

        // When - each is set on twice, then taken back; on the last he sets the wait on power himself before
        const exits = [always, laptop].map((at) => setTwiceThenUndo(at, neverSleeps));
        const set = run(neverSleeps(laptop).set?.('on')[0]?.run() ?? []);
        const awake = [read(laptop, '.pm/AC'), read(laptop, '.pm/Battery')];
        run(neverSleeps(laptop).undo[0]?.run() ?? []);
        const hisExits = setTwiceThenUndo(his, neverSleeps, () => {
            writeFileSync(join(his, '.pm/AC'), '20\n');
        });

        // Then - the always-on Mac never sleeps still, the laptop sleeps as before, his wait stays his
        expect([...exits, hisExits, set, awake]).toStrictEqual([
            [0, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
            0,
            ['0', '0'],
        ]);
        expect(
            [always, laptop, his].map((at) => [
                read(at, '.pm/AC'),
                existsSync(join(at, '.pm/Battery')) ? read(at, '.pm/Battery') : '-',
                keeps(at, 'never-sleeps'),
            ]),
        ).toStrictEqual([
            ['0', '-', false],
            ['10', '5', false],
            ['20', '5', false],
        ]);
    });

    // invariant: a set of never-sleeps whose state before cannot be read stops with nothing kept and nothing set, as the
    // firewall's and the restart's do: a `pmset` whose answer names no source with its minutes keeps no empty file
    // that its taking back would read as nothing to give back.
    test('never-sleeps whose wait before cannot be read is set nowhere, and keeps nothing', () => {
        // Given - a Mac whose `pmset` answers its settings in a shape that names no power source, its wait on power 10
        const at = mac({ '.pm/AC': '10' });
        writeFileSync(
            join(at, 'usr/bin/pmset'),
            `#!/bin/sh\ncase $1 in -g) echo 'System-wide power settings:' ;; -a) echo "$3" > '${at}/.pm/AC' ;; *) exit 1 ;; esac\n`,
        );

        // When - it is set on
        const exit = run(neverSleeps(at).set?.('on')[0]?.run() ?? []);

        // Then - the set failed, the wait is as it was, and nothing is kept
        expect([exit, read(at, '.pm/AC'), keeps(at, 'never-sleeps')]).toStrictEqual([
            1,
            '10',
            false,
        ]);
    });

    // invariant: taking restart-after-power-cut back leaves on a Mac that restarted before Spwn, turns off one Spwn
    // turned on, and leaves off one he turned off since; a Mac that cannot stops the set with nothing kept, and its
    // taking back changes nothing.
    test('restart-after-power-cut taken back is left on where it was on before Spwn, and a Mac that cannot keeps nothing', () => {
        // Given - a Mac that restarted, one that did not, one he turns off himself, and a virtual one
        const held = mac({ '.rs': 'On' });
        const off = mac({ '.rs': 'Off' });
        const his = mac({ '.rs': 'Off' });
        const virtual = mac({ '.rs': 'none' });

        // When - each is set on twice, then taken back
        const exits = [held, off, virtual].map((at) => setTwiceThenUndo(at, restartAfterPowerCut));
        const hisExits = setTwiceThenUndo(his, restartAfterPowerCut, () => {
            writeFileSync(join(his, '.rs'), 'Off\n');
        });

        // Then - each as before Spwn; the virtual Mac refused the set, kept nothing, and its undo is a no-op
        expect([...exits, hisExits]).toStrictEqual([
            [0, 0, 0],
            [0, 0, 0],
            [1, 1, 0],
            [0, 0, 0],
        ]);
        expect(
            [held, off, virtual, his].map((at) => [
                read(at, '.rs'),
                keeps(at, 'restart-after-power-cut'),
            ]),
        ).toStrictEqual([
            ['On', false],
            ['Off', false],
            ['none', false],
            ['Off', false],
        ]);
    });
});
