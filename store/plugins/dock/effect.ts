import { Effect, restarts, writes } from '@spwn/core/plugin';
import type { Step } from '@spwn/core/plugin';

// value: the original array and preference (none or bool with 1 or 0) and the last values Spwn applied.
const before = '.config/dock-spwn/persistent-apps.plist';
const written = '.config/dock-spwn/persistent-apps.sum';
const hidBefore = '.config/dock-spwn/autohide.before';
const hidWritten = '.config/dock-spwn/autohide.sum';
const preferences = 'Library/Preferences/com.apple.dock.plist';
const kept = [preferences, before, written, hidBefore, hidWritten] as const;

type Item = { readonly app: string } | { readonly spacer: 'full' | 'small' };

type Dock = { readonly apps: readonly Item[] | undefined; readonly autohide: boolean | undefined };

// invariant: an app is named by letters, digits, spaces and `._+()-`, as an app's bundle is named in a folder of apps,
// so its name rides in the Dock's property list as plain text and never as markup.
const appName = /^[A-Za-z0-9][A-Za-z0-9 ._+()-]{0,99}$/u;

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function itemOf(value: unknown, at: number): Item {
    const place = `item ${String(at + 1)} of \`apps\``;
    if (typeof value === 'string') {
        if (!appName.test(value)) {
            throw new Error(
                `${place} is no app's name: letters, digits, spaces and \`._+()-\`, as its bundle is named`,
            );
        }
        return { app: value };
    }
    if (isRecord(value) && Object.keys(value).length === 1) {
        const { spacer } = value;
        if (spacer === 'full' || spacer === 'small') {
            return { spacer };
        }
    }
    throw new Error(
        `${place} is neither an app's name nor \`{ spacer: full }\` or \`{ spacer: small }\``,
    );
}

const noDock =
    'it is no Dock: `apps:`, a list of apps and spacers, `autohide:`, yes or no, or both, and no other key';

// invariant: a spacer is a map so no app name can be mistaken for a gap.
function dockOf(value: string): Dock {
    let read: unknown;
    try {
        read = JSON.parse(value);
    } catch {
        throw new Error(noDock);
    }
    if (
        !isRecord(read) ||
        Object.keys(read).length === 0 ||
        Object.keys(read).some((key) => key !== 'apps' && key !== 'autohide') ||
        ('apps' in read && !Array.isArray(read.apps)) ||
        ('autohide' in read && typeof read.autohide !== 'boolean')
    ) {
        throw new Error(noDock);
    }
    const { apps, autohide } = read;
    return {
        apps: Array.isArray(apps) ? apps.map(itemOf) : undefined,
        autohide: typeof autohide === 'boolean' ? autohide : undefined,
    };
}

function wordOf(item: Item): string {
    return 'app' in item ? `app:${item.app}` : `spacer:${item.spacer}`;
}

// invariant: only the staged plist changes while reading. Shape uses tile kind and app name to tolerate
// identifiers and URL rewrites when the Dock starts. Only spacers need no URL.
const opening = [
    'set -eu',
    'tmp=$(mktemp -d)',
    't="$tmp/dock.plist"',
    `trap 'rm -f "$tmp"/*; rmdir "$tmp"' EXIT`,
    `b=${before} w=${written} hb=${hidBefore} hw=${hidWritten}`,
    'sum() {',
    '  if command -v sha256sum >/dev/null 2>&1; then hash=$(sha256sum) || exit 1',
    '  else hash=$(shasum -a 256) || exit 1; fi',
    `  hash=\${hash%% *}`,
    '  check_hash "$hash"',
    `  printf '%s\\n' "$hash"`,
    '}',
    'check_hash() {',
    `  [ "\${#1}" = 64 ] || exit 1`,
    '  case $1 in *[!0-9a-f]*) exit 1 ;; esac',
    '}',
    'shape() {',
    '  count=$(plutil -extract persistent-apps raw -expect array -o - "$t")',
    '  case $count in ""|*[!0-9]*) exit 1 ;; esac',
    '  i=0; while [ "$i" -lt "$count" ]; do',
    '    tile=$(plutil -extract "persistent-apps.$i.tile-type" raw -o - "$t")',
    '    case $tile in',
    '      spacer-tile|small-spacer-tile) u= ;;',
    '      *) u=$(plutil -extract "persistent-apps.$i.tile-data.file-data._CFURLString" raw -o - "$t")',
    '        [ -n "$u" ] || exit 1 ;;',
    '    esac',
    `    u=\${u%/}`,
    `    printf '%s %s\\n' "$tile" "\${u##*/}" | sed 's/%20/ /g; s/%28/(/g; s/%29/)/g; s/%2[Bb]/+/g'`,
    '    i=$((i + 1))',
    '  done',
    '}',

    // invariant: line one identifies the replacement by shape. New sums also check the original XML on line two.
    'replace_apps() {',
    '  plutil -replace persistent-apps -array "$t"',
    '  index=0; for item; do',
    '    case $item in',
    `      app:*) n=\${item#app:} p=`,
    '        for d in /Applications /System/Applications /System/Applications/Utilities "$HOME/Applications"; do',
    '          if [ -d "$d/$n.app" ]; then p="$d/$n.app"; break; fi',
    '        done',
    `        [ -n "$p" ] || { printf 'the app %s is in no folder of apps\\n' "$n" >&2; exit 1; }`,
    `        plutil -insert "persistent-apps.$index" -xml '<dict><key>tile-data</key><dict><key>file-data</key><dict><key>_CFURLString</key><string></string><key>_CFURLStringType</key><integer>0</integer></dict></dict><key>tile-type</key><string>file-tile</string></dict>' "$t"`,
    '        plutil -replace "persistent-apps.$index.tile-data.file-data._CFURLString" -string "$p" "$t" ;;',
    '      spacer:full|spacer:small)',
    '        kind=spacer-tile',
    '        if [ "$item" = spacer:small ]; then kind=small-spacer-tile; fi',
    '        plutil -insert "persistent-apps.$index" -xml "<dict><key>tile-data</key><dict/><key>tile-type</key><string>$kind</string></dict>" "$t" ;;',
    '      *) exit 1 ;;',
    '    esac',
    '    index=$((index + 1))',
    '  done',
    '  shape > "$tmp/shape"',
    '  [ "$count" = "$index" ] || exit 1',
    '  replacement=$(sum < "$tmp/shape")',
    `  printf '%s\\n%s\\n' "$replacement" "$backup_hash" > "$tmp/sum"`,
    '  check=$(cat "$tmp/sum")',
    `  [ "$check" = "$(printf '%s\\n%s' "$replacement" "$backup_hash")" ] || exit 1`,
    '  dirty=1',
    '}',
    'prepare_apps() {',
    '  shape > "$tmp/shape"',
    '  plutil -extract persistent-apps xml1 -expect array -o "$tmp/current" "$t"',
    '  test -s "$tmp/current"',
    '  if [ -e "$b" ] || [ -e "$w" ]; then',
    '    test -s "$b" && test -s "$w" || exit 1',
    '    cp "$w" "$tmp/oldsum"',
    '    expected=$(sed -n 1p "$tmp/oldsum")',
    '    check_hash "$expected"',
    '    saved=$(sed -n 2p "$tmp/oldsum")',
    '    backup_hash=$(sum < "$b")',
    '    [ -z "$saved" ] || [ "$saved" = "$backup_hash" ] || exit 1',
    '    original=$(cat "$b")',
    '    if [ "$original" = none ]; then',
    '      plutil -remove persistent-apps -o "$tmp/restore" "$t"',
    '    else',
    '      plutil -replace persistent-apps -xml "$original" -o "$tmp/restore" "$t"',
    '      plutil -extract persistent-apps raw -expect array -o - "$tmp/restore" >/dev/null',
    '    fi',
    '    if [ "$apps" = none ]; then',
    '      current=$(sum < "$tmp/shape")',
    '      if [ "$expected" = "$current" ]; then mv "$tmp/restore" "$t"; dirty=1; fi',
    '      return 0',
    '    fi',
    '  else',
    '    original=$(cat "$tmp/current")',
    '    plutil -replace persistent-apps -xml "$original" -o "$tmp/restore" "$t"',
    '    plutil -extract persistent-apps xml1 -expect array -o "$tmp/verify" "$tmp/restore"',
    '    cmp -s "$tmp/current" "$tmp/verify"',
    '    backup_hash=$(sum < "$tmp/current")',
    '    mv "$tmp/current" "$tmp/backup"',
    '  fi',
    '  replace_apps "$@"',
    '}',

    // invariant: inserting into a copy proves the preference was absent. Otherwise its boolean must be readable.
    'prepare_hide() {',
    '  if plutil -insert autohide -bool true -o "$tmp/probe" "$t" 2>/dev/null; then',
    '    preference=none',
    '  else',
    '    preference=$(plutil -extract autohide raw -expect bool -o - "$t")',
    '    case $preference in true) preference=1 ;; false) preference=0 ;; *) exit 1 ;; esac',
    '  fi',
    '  if [ -e "$hb" ] || [ -e "$hw" ]; then',
    '    test -s "$hb" && test -s "$hw" || exit 1',
    '    previous=$(sed -n 1p "$hb")',
    '    value=$(sed -n 2p "$hb")',
    '    case "$previous:$value" in none:|bool:1|bool:0) ;; *) exit 1 ;; esac',
    '    cp "$hw" "$tmp/oldhide"',
    '    last=$(cat "$tmp/oldhide")',
    '    case $last in 1|0) ;; *) exit 1 ;; esac',
    '    if [ "$hide" = none ]; then',
    '      [ "$last" = "$preference" ] || return 0',
    '      if [ "$previous" = none ]; then plutil -remove autohide "$t"',
    '      elif [ "$value" = 1 ]; then plutil -replace autohide -bool true "$t"',
    '      else plutil -replace autohide -bool false "$t"; fi',
    '      dirty=1; return 0',
    '    fi',
    '  else',
    `    if [ "$preference" = none ]; then printf 'none\\n' > "$tmp/hb"`,
    `    else printf 'bool\\n%s\\n' "$preference" > "$tmp/hb"; fi`,
    '  fi',
    '  if [ "$preference" = none ]; then plutil -insert autohide -bool "$hide" "$t"',
    '  else plutil -replace autohide -bool "$hide" "$t"; fi',
    '  actual=$(plutil -extract autohide raw -expect bool -o - "$t")',
    '  [ "$actual" = "$hide" ] || exit 1',
    '  if [ "$hide" = true ]; then echo 1; else echo 0; fi > "$tmp/hw"',
    '  dirty=1',
    '}',

    // invariant: all reads and validation precede publication. A single import applies the complete domain.
    'publish() {',
    '  if [ -f "$tmp/backup" ]; then mv "$tmp/backup" "$b"; fi',
    '  if [ -f "$tmp/sum" ]; then mv "$tmp/sum" "$w"; fi',
    '  if [ -f "$tmp/hb" ]; then mv "$tmp/hb" "$hb"; fi',
    '  if [ -f "$tmp/hw" ]; then mv "$tmp/hw" "$hw"; fi',
    '  if ! defaults import com.apple.dock "$t"; then',
    '    if [ -f "$tmp/oldsum" ]; then mv "$tmp/oldsum" "$w"; fi',
    '    if [ -f "$tmp/oldhide" ]; then mv "$tmp/oldhide" "$hw"; fi',
    '    exit 1',
    '  fi',
    '}',
    'change() {',
    '  apps=$1 hide=$2 dirty=0; shift 2',
    '  if [ "$apps" = none ] && [ "$hide" = none ] && [ ! -e "$b" ] && [ ! -e "$w" ] && [ ! -e "$hb" ] && [ ! -e "$hw" ]; then return 0; fi',
    `  command -v defaults >/dev/null 2>&1 || { printf 'the machine has no defaults: it is no Mac\\n' >&2; exit 1; }`,
    '  mkdir -p "$(dirname "$b")"',
    '  defaults export com.apple.dock "$t"',
    '  if [ "$apps" = apps ] || [ -e "$b" ] || [ -e "$w" ]; then prepare_apps "$@"; fi',
    '  if [ "$hide" != none ] || [ -e "$hb" ] || [ -e "$hw" ]; then prepare_hide; fi',
    '  if [ "$dirty" = 1 ]; then plutil -lint "$t" >/dev/null; publish; fi',
    '  if [ "$apps" = none ]; then rm -f "$b" "$w"; fi',
    '  if [ "$hide" = none ]; then rm -f "$hb" "$hw"; fi',
    '}',
];

const writing = [...opening, 'change "$@"'].join('\n');
const undoing = [...opening, 'change none none'].join('\n');

export function effect(): Effect {
    return new Effect({
        name: 'dock',
        set: dock,
        summary:
            'The apps of the Dock of a Mac, left to right, and its gaps, and whether it hides itself.',
        thisMac: true,
        undo: [
            writes(
                'give the Dock back the apps it held and whether it hid itself before Spwn set them, each while it is as Spwn set it',
                ['/bin/sh', '-c', undoing],
                ...kept,
            ),
            restarts('Dock'),
        ],
    });
}

// value: the words of a part of the Dock the value names, else of the one it leaves to be given back.
function saidOf(given: Dock): string {
    const parts = [
        ...(given.apps === undefined
            ? []
            : [
                  `left to right: ${given.apps.map((item) => ('app' in item ? item.app : `a ${item.spacer} spacer`)).join(', ')}`,
              ]),
        ...(given.autohide === undefined
            ? []
            : [given.autohide ? 'hidden until the pointer reaches it' : 'always shown']),
    ];
    const left = [
        ...(given.apps === undefined ? ['its apps'] : []),
        ...(given.autohide === undefined ? ['whether it hides itself'] : []),
    ];
    return `write the Dock, ${parts.join('; ')}${left.length === 0 ? '' : `; ${left.join(' and ')} given back where Spwn set them`}`;
}

function dock(value: string): readonly Step[] {
    const read = dockOf(value);
    return [
        writes(
            saidOf(read),
            [
                '/bin/sh',
                '-c',
                writing,
                'sh',
                read.apps === undefined ? 'none' : 'apps',
                read.autohide === undefined ? 'none' : String(read.autohide),
                ...(read.apps ?? []).map(wordOf),
            ],
            ...kept,
        ),
        restarts('Dock'),
    ];
}
