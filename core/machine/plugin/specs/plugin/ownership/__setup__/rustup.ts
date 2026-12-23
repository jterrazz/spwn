import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Step } from '../../../../../../kernel/step/step.ts';

const homes: string[] = [];

export const chosen = 'stable-aarch64-unknown-linux-gnu';

// value: a rustup that keeps its toolchains and its default where the real one does (1.26.0 on Ubuntu 24.04), a folder it
// finds being whole to it. `CUT` spoils its fetch: `offline` fails, `hollow` ends well without a program, `early` and
// `late` kill the step that runs it, before a toolchain is there or once a part of one is. `MEANWHILE` runs during it.
const rustup = String.raw`#!/bin/sh
h=$RUSTUP_HOME; [ -n "$h" ] || h="$HOME/.rustup"; f="$h/settings.toml"; t="$h/toolchains/${chosen}"
case "$1 $2" in
"default stable"|"default ${chosen}") mkdir -p "$h/toolchains" "$h/downloads" "$h/tmp" "$h/update-hashes"
    [ -f "$f" ] || printf 'profile = "default"\n\n[overrides]\n' >"$f"
    [ "$CUT" != offline ] || exit 1
    [ "$CUT" != early ] || { kill -9 $PPID; exit 1; }
    [ -d "$t" ] || { mkdir -p "$t/lib"; eval "$MEANWHILE"
        [ "$CUT" != late ] || { kill -9 $PPID; exit 1; }
        [ "$CUT" = hollow ] || { mkdir -p "$t/bin"
            for p in cargo rustc; do echo '#!/bin/sh' >"$t/bin/$p"; chmod 755 "$t/bin/$p"; done; }; }
    printf 'default_toolchain = "${chosen}"\nprofile = "default"\n\n[overrides]\n' >"$f" ;;
"default none") printf 'profile = "default"\n\n[overrides]\n' >"$f" ;;
"toolchain uninstall") rm -r "$h/toolchains/$3" ;;
*) exit 9 ;;
esac
`;

// value: a home with that rustup in its PATH, and what runs the words or a step of Spwn in it.
export function ground() {
    const home = mkdtempSync(join(tmpdir(), 'spwn-follows-'));
    homes.push(home);
    mkdirSync(join(home, 'bin'));
    writeFileSync(join(home, 'bin/rustup'), rustup);
    chmodSync(join(home, 'bin/rustup'), 0o755);
    const run = (words: readonly string[], more: Readonly<Record<string, string>> = {}) => {
        const env = { HOME: home, PATH: `${join(home, 'bin')}:/usr/bin:/bin`, ...more };
        const done = Bun.spawnSync([...words], { cwd: '/', env });
        return done.exitCode === 0 ? done.stdout.toString().trim() : 'failed';
    };
    const carry = (step: Step, more: Readonly<Record<string, string>> = {}) =>
        run(step.run(), more);
    // value: a toolchain as a project's own file makes `cargo` fetch it: whole, and no default.
    const byProject = (...programs: readonly string[]) => {
        const bin = join(home, '.rustup/toolchains', chosen, 'bin');
        mkdirSync(bin, { recursive: true });
        for (const one of programs) {
            writeFileSync(join(bin, one), '#!/bin/sh\n');
            chmodSync(join(bin, one), 0o755);
        }
    };
    return { byProject, carry, home, run };
}

export function forgotten(): void {
    for (const home of homes.splice(0)) {
        rmSync(home, { force: true, recursive: true });
    }
}
