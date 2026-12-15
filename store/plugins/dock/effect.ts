import { Effect, restarts, writes } from '@spwn/core/plugin';
import type { Step } from '@spwn/core/plugin';

// value: the file the Dock as it was before Spwn first wrote it is kept in, a path from the home, where each step runs:
// its `persistent-apps` as macOS exports it, or `none` where it held none.
const before = '.config/dock-spwn/persistent-apps.plist';

// value: the file macOS keeps the Dock's defaults in, from the home.
const preferences = 'Library/Preferences/com.apple.dock.plist';

// value: one item of the Dock: an app by its name, or a gap, wide or narrow.
type Item = { readonly app: string } | { readonly spacer: 'full' | 'small' };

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

// invariant: a value is the Dock as `{ apps: [...] }` and nothing else, each item an app's name or a gap; a spacer is a
// map of its own, so no app can be taken for one whatever its name (the owner, 2026-12-13, repo v6).
function itemsOf(value: string): readonly Item[] {
    let read: unknown;
    try {
        read = JSON.parse(value);
    } catch {
        throw new Error('it is no Dock: `apps:`, a list of apps and spacers');
    }
    if (
        !isRecord(read) ||
        Object.keys(read).some((key) => key !== 'apps') ||
        !Array.isArray(read.apps)
    ) {
        throw new Error('it is no Dock: `apps:`, a list of apps and spacers, and no other key');
    }
    return read.apps.map(itemOf);
}

// value: each item as the one word the step reads it by.
function wordOf(item: Item): string {
    return 'app' in item ? `app:${item.app}` : `spacer:${item.spacer}`;
}

// invariant: the Dock is written whole, in the order given, only once every app is found in a folder of apps; the
// first write keeps the Dock as it was, so the undo gives it back. A machine with no `defaults` is no Mac, and stops
// the step with nothing written.
const writing = [
    'set -eu',
    `command -v defaults >/dev/null 2>&1 || { printf 'the machine has no defaults: it is no Mac\\n' >&2; exit 1; }`,
    `b=${before}`,
    'tiles=',
    'for i; do case $i in',
    `  app:*) n=$(printf '%s' "$i" | cut -c5-) p=`,
    '    for d in /Applications /System/Applications /System/Applications/Utilities "$HOME/Applications"; do if [ -d "$d/$n.app" ]; then p="$d/$n.app"; break; fi; done',
    `    [ -n "$p" ] || { printf 'the app %s is in no folder of apps\\n' "$n" >&2; exit 1; } ;;`,
    '  spacer:full|spacer:small) ;;',
    `  *) printf 'no item of the Dock: %s\\n' "$i" >&2; exit 1 ;;`,
    'esac; done',
    'mkdir -p "$(dirname "$b")"',
    'if [ ! -e "$b" ]; then',
    '  t=$(mktemp)',
    `  if defaults export com.apple.dock "$t" 2>/dev/null && plutil -extract persistent-apps xml1 -o "$b.new" "$t" 2>/dev/null; then mv "$b.new" "$b"; else rm -f "$b.new"; printf 'none\\n' > "$b"; fi`,
    '  rm -f "$t"',
    'fi',
    'defaults write com.apple.dock persistent-apps -array',
    'for i; do case $i in',
    `  app:*) n=$(printf '%s' "$i" | cut -c5-) p=`,
    '    for d in /Applications /System/Applications /System/Applications/Utilities "$HOME/Applications"; do if [ -d "$d/$n.app" ]; then p="$d/$n.app"; break; fi; done',
    '    defaults write com.apple.dock persistent-apps -array-add "<dict><key>tile-data</key><dict><key>file-data</key><dict><key>_CFURLString</key><string>$p</string><key>_CFURLStringType</key><integer>0</integer></dict></dict><key>tile-type</key><string>file-tile</string></dict>" ;;',
    '  spacer:full) defaults write com.apple.dock persistent-apps -array-add "<dict><key>tile-data</key><dict/><key>tile-type</key><string>spacer-tile</string></dict>" ;;',
    '  spacer:small) defaults write com.apple.dock persistent-apps -array-add "<dict><key>tile-data</key><dict/><key>tile-type</key><string>small-spacer-tile</string></dict>" ;;',
    'esac; done',
].join('\n');

// invariant: the undo gives the Dock back the apps it held before Spwn first wrote it, every other default of the Dock
// kept, or takes Spwn's away where it held none; with nothing kept, it leaves the Dock as it is.
const undoing = [
    'set -eu',
    `b=${before}`,
    '[ -f "$b" ] || exit 0',
    'command -v defaults >/dev/null 2>&1 || exit 0',
    `if [ "$(cat "$b")" = none ]; then defaults delete com.apple.dock persistent-apps 2>/dev/null || :`,
    'else t=$(mktemp); defaults export com.apple.dock "$t"; plutil -replace persistent-apps -xml "$(cat "$b")" "$t"; defaults import com.apple.dock "$t"; rm -f "$t"; fi',
    'rm -f "$b"',
].join('\n');

export function effect(): Effect {
    return new Effect({
        name: 'dock',
        set: dock,
        summary: 'The apps of the Dock of a Mac, left to right, and its gaps.',
        undo: [
            writes(
                'give the Dock back the apps it held before Spwn wrote it',
                ['/bin/sh', '-c', undoing],
                preferences,
                before,
            ),
            restarts('Dock'),
        ],
    });
}

function dock(value: string): readonly Step[] {
    const items = itemsOf(value);
    const said = items.map((item) => ('app' in item ? item.app : `a ${item.spacer} spacer`));
    return [
        writes(
            `write the Dock, left to right: ${said.join(', ')}`,
            ['/bin/sh', '-c', writing, 'sh', ...items.map(wordOf)],
            preferences,
            before,
        ),
        restarts('Dock'),
    ];
}
