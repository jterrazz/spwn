import { Effect, restarts, writes } from '@spwn/core/plugin';
import type { Step } from '@spwn/core/plugin';

// value: the file the Dock as it was before Spwn first wrote it is kept in, a path from the home, where each step runs:
// its `persistent-apps` as macOS exports it. Older backups may contain `none`.
const before = '.config/dock-spwn/persistent-apps.plist';

// value: the file the sha256 of the Dock as Spwn last wrote it is kept in, beside the Dock as it was before.
const written = '.config/dock-spwn/persistent-apps.sum';

// value: the file whether the Dock hid itself before Spwn first set it is kept in: `bool` then `1` or `0`, or `none`
// where the key was absent.
const hidBefore = '.config/dock-spwn/autohide.before';

// value: the file the value Spwn last gave `autohide` is kept in, `1` or `0`, beside what it was before.
const hidWritten = '.config/dock-spwn/autohide.sum';

// value: the file macOS keeps the Dock's defaults in, from the home.
const preferences = 'Library/Preferences/com.apple.dock.plist';

// value: every file a step of the Dock may write, from the home.
const kept = [preferences, before, written, hidBefore, hidWritten] as const;

// value: one item of the Dock: an app by its name, or a gap, wide or narrow.
type Item = { readonly app: string } | { readonly spacer: 'full' | 'small' };

// value: a Dock as a value says it: its apps left to right when it names them, and whether it hides itself when it
// says so; a part it does not name is the Dock's own, given back where Spwn set it.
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

// value: the sentence a value that is no Dock is refused in.
const noDock =
    'it is no Dock: `apps:`, a list of apps and spacers, `autohide:`, yes or no, or both, and no other key';

// invariant: a value is the Dock as `{ apps: [...] }`, `{ autohide: true | false }` or both, and nothing else, each
// item an app's name or a gap; a spacer is a map of its own, so no app can be taken for one whatever its name (the
// owner, 2026-12-13, repo v6). A Machinefile's chain merges the two by name, as `layer-host` gives `autohide` and a
// machine its apps.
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

// value: each item as the one word the step reads it by.
function wordOf(item: Item): string {
    return 'app' in item ? `app:${item.app}` : `spacer:${item.spacer}`;
}

// invariant: the shape of the Dock is each item a line, its kind of tile then the name of the app it opens, read by
// `plutil` one item at a time from the Dock's defaults as exported, and it is held by its sha256. It keeps the kind
// and the app's name alone, so the Dock rewriting its items as it starts (an identifier added, a path written as a
// URL) leaves it the same, and only an item added, taken out or moved changes it.
const shaping = [
    'snapshot() {',
    '  defaults export com.apple.dock "$t" || exit 1',
    '  count=$(plutil -extract persistent-apps raw -expect array -o - "$t") || exit 1',
    '  case $count in ""|*[!0-9]*) exit 1 ;; esac',
    '}',
    'shape() {',
    '  i=0',
    '  while [ "$i" -lt "$count" ]; do',
    '    k=$(plutil -extract "persistent-apps.$i.tile-type" raw -o - "$t") || exit 1',
    '    u=$(plutil -extract "persistent-apps.$i.tile-data.file-data._CFURLString" raw -o - "$t" 2>/dev/null || :)',
    `    u=\${u%/}`,
    `    printf '%s %s\\n' "$k" "\${u##*/}" | sed 's/%20/ /g; s/%28/(/g; s/%29/)/g; s/%2[Bb]/+/g'`,
    '    i=$((i + 1))',
    '  done',
    '}',
    `sum() { if command -v sha256sum >/dev/null 2>&1; then sha256sum; else shasum -a 256; fi | cut -d' ' -f1; }`,
];

// invariant: the apps are given back only while the Dock's shape is still the one Spwn wrote: then the Dock gets the
// apps it held before Spwn first wrote it, every other default of the Dock kept, or loses Spwn's where it held none; a
// Dock he changed since is his, and left. Either way what Spwn kept of the apps is forgotten; with nothing kept, the
// Dock is left.
const givingApps = [
    'give_apps() {',
    '  [ -f "$b" ] || { rm -f "$w"; return 0; }',
    '  snapshot',
    '  shape > "$t.shape"',
    '  if [ -f "$w" ] && [ "$(sum < "$t.shape")" = "$(cat "$w")" ]; then',
    `    if [ "$(cat "$b")" = none ]; then defaults delete com.apple.dock persistent-apps 2>/dev/null || :`,
    '    else plutil -replace persistent-apps -xml "$(cat "$b")" "$t"; defaults import com.apple.dock "$t"; fi',
    '  fi',
    '  rm -f "$b" "$w"',
    '}',
];

// invariant: `autohide` is given back only while it still holds what Spwn gave it: then it gets the value it held
// before Spwn first set it, or is deleted where it held none; a value he set since is his, and left. Either way what
// Spwn kept of it is forgotten.
const givingAutohide = [
    'hid() { [ "$(defaults read-type com.apple.dock autohide 2>/dev/null || :)" = "Type is boolean" ] && defaults read com.apple.dock autohide; }',
    'give_autohide() {',
    '  [ -f "$hb" ] || { rm -f "$hw"; return 0; }',
    '  if [ -f "$hw" ] && [ "$(hid || :)" = "$(cat "$hw")" ]; then',
    '    case $(sed -n 1p "$hb") in',
    '      none) defaults delete com.apple.dock autohide 2>/dev/null || : ;;',
    '      bool) if [ "$(sed -n 2p "$hb")" = 1 ]; then defaults write com.apple.dock autohide -bool true; else defaults write com.apple.dock autohide -bool false; fi ;;',
    '    esac',
    '  fi',
    '  rm -f "$hb" "$hw"',
    '}',
];

// value: the opening every script of the Dock shares: the files it keeps, and how it reads the Dock.
const opening = [
    'set -eu',
    'tmp=$(mktemp -d)',
    't="$tmp/dock.plist"',
    `trap 'rm -f "$t" "$t.shape" "$t.apps"; rmdir "$tmp"' EXIT`,
    ...shaping,
    `b=${before} w=${written} hb=${hidBefore} hw=${hidWritten}`,
    ...givingApps,
    ...givingAutohide,
];

// invariant: the Dock is written as the value says, part by part. Its apps are written whole, in the order given, only
// once every app is found in a folder of apps; the first write keeps the Dock as it was, so the undo gives it back, and
// every write keeps the sha256 of the Dock's shape as Spwn wrote it, so the undo knows whether he changed it since.
// `autohide` is written as yes or no, the first write keeping what it held before, every write what Spwn gave it; a
// kind other than yes or no is his, and stops the step with nothing written. A part the value does not name is given
// back where Spwn set it. A machine with no `defaults` is no Mac, and stops the step with nothing written.
const writing = [
    ...opening,
    `command -v defaults >/dev/null 2>&1 || { printf 'the machine has no defaults: it is no Mac\\n' >&2; exit 1; }`,
    'apps=$1 hide=$2; shift 2',
    'for i; do case $i in',
    `  app:*) n=$(printf '%s' "$i" | cut -c5-) p=`,
    '    for d in /Applications /System/Applications /System/Applications/Utilities "$HOME/Applications"; do if [ -d "$d/$n.app" ]; then p="$d/$n.app"; break; fi; done',
    `    [ -n "$p" ] || { printf 'the app %s is in no folder of apps\\n' "$n" >&2; exit 1; } ;;`,
    '  spacer:full|spacer:small) ;;',
    `  *) printf 'no item of the Dock: %s\\n' "$i" >&2; exit 1 ;;`,
    'esac; done',
    'k=$(defaults read-type com.apple.dock autohide 2>/dev/null || :)',
    `if [ "$hide" != none ] && [ ! -e "$hb" ] && [ -n "$k" ] && [ "$k" != "Type is boolean" ]; then printf 'the Dock holds autohide as a kind other than yes or no: it is his, and left\\n' >&2; exit 1; fi`,
    'mkdir -p "$(dirname "$b")"',
    'if [ "$apps" = apps ]; then',
    '  snapshot',
    '  if [ ! -e "$b" ]; then',
    '    plutil -extract persistent-apps xml1 -expect array -o "$t.apps" "$t"',
    '    test -s "$t.apps"',
    '    mv "$t.apps" "$b"',
    '  fi',
    '  defaults write com.apple.dock persistent-apps -array',
    '  for i; do case $i in',
    `    app:*) n=$(printf '%s' "$i" | cut -c5-) p=`,
    '      for d in /Applications /System/Applications /System/Applications/Utilities "$HOME/Applications"; do if [ -d "$d/$n.app" ]; then p="$d/$n.app"; break; fi; done',
    '      defaults write com.apple.dock persistent-apps -array-add "<dict><key>tile-data</key><dict><key>file-data</key><dict><key>_CFURLString</key><string>$p</string><key>_CFURLStringType</key><integer>0</integer></dict></dict><key>tile-type</key><string>file-tile</string></dict>" ;;',
    '    spacer:full) defaults write com.apple.dock persistent-apps -array-add "<dict><key>tile-data</key><dict/><key>tile-type</key><string>spacer-tile</string></dict>" ;;',
    '    spacer:small) defaults write com.apple.dock persistent-apps -array-add "<dict><key>tile-data</key><dict/><key>tile-type</key><string>small-spacer-tile</string></dict>" ;;',
    '  esac; done',
    '  snapshot',
    '  shape > "$t.shape"',
    '  sum < "$t.shape" > "$w"',
    'else give_apps; fi',
    'if [ "$hide" != none ]; then',
    `  if [ ! -e "$hb" ]; then if [ -n "$k" ]; then printf 'bool\\n%s\\n' "$(defaults read com.apple.dock autohide)" > "$hb"; else printf 'none\\n' > "$hb"; fi; fi`,
    '  defaults write com.apple.dock autohide -bool "$hide"',
    '  hid > "$hw"',
    'else give_autohide; fi',
].join('\n');

// invariant: the undo gives back each part of the Dock Spwn set, its apps and whether it hides itself, each only while
// it is as Spwn wrote it.
const undoing = [...opening, 'give_apps', 'give_autohide'].join('\n');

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
