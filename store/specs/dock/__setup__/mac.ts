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

// value: a `defaults` of the proofs for the Dock alone: its domain one file under the home, a line `pa` while it holds
// `persistent-apps`, then a line `pa:` for each item, a line `autohide:1` or `autohide:0` while it holds `autohide`,
// and any other default a line of its own.
const defaults = [
    '#!/bin/sh',
    's="$HOME/.fake-dock"; touch "$s"',
    'dir="$HOME/.config/dock-spwn"',
    'case $1 in',
    '  export) [ ! -f "$HOME/fail-export" ] || exit 1',
    '    if [ -f "$HOME/fail-after" ] && grep -q "Zed.app" "$s"; then exit 1; fi',
    '    cp "$s" "$3"; exit ;;',
    '  import) echo import >> "$HOME/writes"; cp "$3" "$s"; exit ;;',
    '  write|delete) echo "$1 $3" >> "$HOME/writes" ;;',
    '  *) exit 1 ;;',
    'esac',
    'if [ -f "$HOME/check-order" ]; then',
    '  for ext in plist sum; do [ -s "$dir/persistent-apps.$ext" ] || exit 1; done',
    'fi',
    'if [ -f "$HOME/refuse-$3" ]; then exit 1; fi',
    'case $3 in',
    '  autohide)',
    `    grep -v '^autohide:' "$s" > "$s.n" || :`,
    '    if [ "$1" = write ]; then',
    '      if [ "$5" = true ]; then v=1; else v=0; fi',
    '      echo "autohide:$v" >> "$s.n"',
    '    fi',
    '    mv "$s.n" "$s"',
    '    if [ -e "$HOME/drop-hide" ]; then sed "/^autohide:/d" "$s" > "$s.n"; mv "$s.n" "$s"; rm "$HOME/drop-hide"; fi',
    '    if [ -e "$HOME/between" ]; then cat "$HOME/between" >> "$s"; rm "$HOME/between"; fi ;;',
    '  persistent-apps)',
    `    if [ "$4" = -array-add ]; then printf 'pa:%s\\n' "$5" >> "$s"; exit; fi`,
    `    grep -v '^pa' "$s" > "$s.n" || :`,
    '    if [ "$1" = write ]; then',
    '      [ "$4" = -array ] || exit 1',
    '      echo pa >> "$s.n"; shift 4',
    `      for one; do printf 'pa:%s\\n' "$one" >> "$s.n"; done`,
    '    fi',
    '    mv "$s.n" "$s" ;;',
    '  *) exit 1 ;;',
    'esac',
    'if [ -f "$HOME/uncertain" ]; then exit 1; fi',
].join('\n');

// value: a `plutil` of the proofs, reading that file as macOS's reads a property list: `persistent-apps` whole, or
// one field of one item, and `persistent-apps` replaced whole.
const plutil = [
    '#!/bin/sh',
    'case $1 in',
    '  -extract) key=$2 out=$5 in=$6; if [ "$4" = -expect ]; then out=$7 in=$8; fi',
    '    case $key in',
    '      autohide) [ ! -f "$HOME/fail-hide" ] || exit 1',
    '        if grep -qx autohide:1 "$in"; then echo true; elif grep -qx autohide:0 "$in"; then echo false; else exit 1; fi ;;',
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
    `        if [ "$3" = xml1 ]; then echo "\${l#pa:}"; exit; fi`,
    '        case $f in tile-type) n=tile-type ;; *) n=_CFURLString; [ ! -f "$HOME/fail-url" ] || exit 1 ;; esac',
    '        if [ -f "$HOME/fail-candidate" ]; then case "$l" in *Zed.app*) exit 1 ;; esac; fi',
    `        v=$(printf '%s' "$l" | sed -n "s|.*<key>$n</key><string>\\([^<]*\\)</string>.*|\\1|p"); [ -n "$v" ] || exit 1`,
    `        printf '%s\\n' "$v" ;;`,
    '    esac ;;',
    '  -insert|-replace|-remove)',
    '    case $2 in',
    '      autohide)',
    `        if [ "$1" = -remove ]; then grep -v '^autohide:' "$3" > "$3.n"; mv "$3.n" "$3"; exit; fi`,
    `        if [ "$5" = -o ]; then ! grep -q '^autohide:' "$7"; exit; fi`,
    '        case $4 in true) v=1 ;; *) v=0 ;; esac',
    `        { grep -v '^autohide:' "$5" || :; echo "autohide:$v"; } > "$5.n"; mv "$5.n" "$5" ;;`,
    '      persistent-apps)',
    '        if [ "$3" = -array ]; then',
    `          { grep -v '^pa' "$4" || :; echo pa; } > "$4.n"; mv "$4.n" "$4"`,
    '        elif [ "$5" = -o ]; then',
    `          { grep -v '^pa' "$7" || :; printf '%s\\n' "$4"; } > "$6"`,
    '        else exit 1; fi ;;',
    '      *._CFURLString)',
    '        sed "s|<string></string>|<string>$4</string>|" "$5" > "$5.n"; mv "$5.n" "$5" ;;',
    `      persistent-apps.*) printf 'pa:%s\\n' "$4" >> "$5" ;;`,
    '    esac ;;',
    '  -lint) if [ -e "$HOME/edit" ]; then cp "$HOME/edit" "$HOME/.fake-dock"; rm "$HOME/edit"; fi',
    '    test -s "$2" ;;',
    '  *) exit 1 ;;',
    'esac',
].join('\n');

const move = [
    '#!/bin/sh',
    'dir=.config/dock-spwn',
    'case "$2" in',
    `  "$dir"/pending/previous/*) name=save-\${2##*/} ;;`,
    `  "$dir"/persistent-apps.*|"$dir"/autohide.*) name=publish-\${2##*/} ;;`,
    '  */committed) name=commit ;;',
    '  *) exec /bin/mv "$@" ;;',
    'esac',
    `case "$1" in "$dir"/pending/previous/*) name=restore-\${1##*/} ;; esac`,
    'if [ -f "$HOME/fail-$name" ]; then rm "$HOME/fail-$name"; exit 1; fi',
    'exec /bin/mv "$@"',
].join('\n');

export function tile(path: string): string {
    return `pa:<dict><key>tile-data</key><dict><key>file-data</key><dict><key>_CFURLString</key><string>${path}</string><key>_CFURLStringType</key><integer>0</integer></dict></dict><key>tile-type</key><string>file-tile</string></dict>`;
}

const roots: string[] = [];

// value: a fake Mac: a home whose Dock holds Safari and a default of his, its apps in `~/Applications`.
export function mac(): string {
    const made = mkdtempSync(join(tmpdir(), 'dock-spaced-'));
    const at = realpathSync(made);
    roots.push(at);
    mkdirSync(join(at, '.bin'));
    for (const [name, text] of [
        ['defaults', defaults],
        ['plutil', plutil],
        ['mv', move],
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

export function run(at: string, words: readonly string[]): number {
    return (
        Bun.spawnSync([...words], {
            cwd: at,
            env: { HOME: at, PATH: `${at}/.bin:/usr/bin:/bin` },
            stderr: 'pipe',
            stdout: 'pipe',
        }).exitCode ?? -1
    );
}

export function dockOf(at: string): string {
    return readFileSync(join(at, '.fake-dock'), 'utf8');
}

export function recovery(at: string): readonly string[] {
    const dir = join(at, '.config/dock-spwn');
    return readdirSync(dir)
        .toSorted()
        .map((name) => readFileSync(join(dir, name), 'utf8'));
}

export function cleanup(): void {
    for (const root of roots.splice(0)) {
        rmSync(root, { force: true, recursive: true });
    }
}
