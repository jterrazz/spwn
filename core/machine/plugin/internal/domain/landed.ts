import type { File, Manifest } from '../../../../plugin/manifest.ts';
import { climbs, controlled, quoted } from './written.ts';

const home = '~/';

// invariant: a file lands below the home of the machine's user, by a path from `~/` that climbs nowhere.
function landsHome(to: string): boolean {
    return to.startsWith(home) && !controlled(to) && !to.slice(home.length).split('/').some(climbs);
}

// value: the files of the home a shell runs at its start, its login or its logout, and the one its line reader reads.
const started = new Set([
    '.zshrc',
    '.zprofile',
    '.bashrc',
    '.bash_profile',
    '.profile',
    '.zshenv',
    '.zlogin',
    '.bash_login',
    '.zlogout',
    '.bash_logout',
    '.inputrc',
]);

// invariant: a file never lands where the machine runs or trusts what it finds: `~/.ssh/`, a file a shell reads at
// its start, its login or its logout, `~/.inputrc`, `~/Library/LaunchAgents/`, `~/Library/LaunchDaemons/`,
// `~/.local/bin/`, or any folder named `bin`. The path is read in lower case, since the file system of a Mac is.
function trusted(to: string): boolean {
    const parts = to.slice(home.length).toLowerCase().split('/');
    const [first = '', second = ''] = parts;
    return (
        first === '.ssh' ||
        (parts.length === 1 && started.has(first)) ||
        (first === 'library' && (second === 'launchagents' || second === 'launchdaemons')) ||
        (first === '.local' && second === 'bin') ||
        parts.slice(0, -1).includes('bin')
    );
}

// invariant: a file is taken from the store's folder of files, by a path relative to it that climbs nowhere: never
// from the root, never from a home, never with a control letter.
export function insideStore(from: string): boolean {
    return (
        !from.startsWith('/') &&
        !from.startsWith('~') &&
        !controlled(from) &&
        !from.split('/').some(climbs)
    );
}

// value: the folders of the home Spwn keeps its own files in, where no file of a plugin lands: `.spwn`, and in the
// roots of its settings, state and data the folder of every channel's leaf, read in lower case.
const own = /^(?:\.spwn|(?:\.config|\.local\/state|\.local\/share)\/spwn(?:-[a-z0-9]+)*)(?:\/|$)/u;

function kept(to: string): boolean {
    return own.test(to.slice(home.length).toLowerCase());
}

// invariant: the files of the owner Spwn keeps a managed block in are these four and no other (ADR-024), each
// written exactly so: no other spelling, case or path names one. A fifth is a new record, never an edit here.
export const included: readonly string[] = [
    '~/.zshrc',
    '~/.zprofile',
    '~/.gitconfig',
    '~/.ssh/config',
];

// invariant: the JSON files of the owner Spwn merges a file of a plugin into are these and no other (the orchestrator's
// ruling of L4b, 2026-12-15): an agent's own settings, which run nothing beyond that agent. A second is a new record,
// never an edit here.
export const merged: readonly string[] = ['~/.claude/settings.json'];

// invariant: a file loaded by a managed block is named, inside the plugin's folder, by parts of letters, digits and
// `._-` alone, so the one line Spwn generates for it holds no word a shell, git or ssh reads as more than a path.
const plain = /^[A-Za-z0-9._-]+$/u;

function plainly(from: string): boolean {
    return from.split('/').every((part) => plain.test(part));
}

// invariant: a path a file lands at holds no part that starts or ends with a space: the mark that says Spwn placed
// the file is one line of words, read back by a shell, which keeps the spaces inside a path and none at its edges.
function edged(to: string): boolean {
    return to
        .slice(home.length)
        .split('/')
        .some((part) => part !== part.trim());
}

const trustedSaid =
    'a file never lands in `~/.ssh/`, a file a shell reads at its start, its login or its logout, `~/.inputrc`, `~/Library/LaunchAgents/`, `~/Library/LaunchDaemons/` or a folder named `bin`';

// value: what refuses a path a file lands at, none when it may: a path from `~/` that climbs
// nowhere, outside where the machine runs or trusts what it finds and outside the folders Spwn keeps its own files in.
function landSaid(to: string): readonly string[] {
    if (!landsHome(to)) {
        return [
            `its file ${quoted(to)} lands outside the home of the machine's user: a file lands at a path from \`~/\` that climbs nowhere`,
        ];
    }
    if (trusted(to)) {
        return [
            `its file ${quoted(to)} lands where the machine runs or trusts what it finds: ${trustedSaid}`,
        ];
    }
    if (/[*?[]/u.test(to)) {
        return [
            `its file ${quoted(to)} lands at a path that holds \`*\`, \`?\` or \`[\`: a shell reads such a path as a pattern of other files`,
        ];
    }
    if (edged(to)) {
        return [
            `its file ${quoted(to)} lands at a path one part of which starts or ends with a space: a mark of Spwn's names a path by its words, and such a part is not read back as it was written`,
        ];
    }
    return kept(to)
        ? [
              `its file ${quoted(to)} lands in a folder Spwn keeps its own files in: no file of a plugin lands in \`~/.spwn\` or in Spwn's folder of \`~/.config\`, \`~/.local/state\` or \`~/.local/share\``,
          ]
        : [];
}

function includeSaid(file: File, into: string): readonly string[] {
    const said: string[] = [];
    if (!included.includes(into)) {
        said.push(
            `its file is included in ${quoted(into)}, which is none of the files Spwn keeps a block in: ${included.map((one) => `\`${one}\``).join(', ')}, written exactly so, and no other`,
        );
    }
    if (insideStore(file.from) && !plainly(file.from)) {
        said.push(
            `its file ${quoted(file.from)} is included by a line Spwn generates, and is named by more than letters, digits and \`._-\`: a file a block loads is named by those alone`,
        );
    }
    return said;
}

function fileSaid(file: File): readonly string[] {
    const said: string[] = [];
    if (file.to !== undefined) {
        said.push(...landSaid(file.to));
    }
    if (file['include-in'] !== undefined) {
        said.push(...includeSaid(file, file['include-in']));
    }
    const into = file['merge-into'];
    if (into !== undefined && !merged.includes(into)) {
        said.push(
            `its file is merged into ${quoted(into)}, which is none of the files Spwn merges into: ${merged.map((one) => `\`${one}\``).join(', ')}, written exactly so, and no other`,
        );
    }
    if (!insideStore(file.from)) {
        said.push(
            `its file is taken from ${quoted(file.from)}, which is no path inside the store's folder: a file is taken by a path relative to it that climbs nowhere`,
        );
    }
    return said;
}

function landing(file: File): string {
    return file.to ?? file['include-in'] ?? file['merge-into'] ?? '';
}

// invariant: no two files of one plugin land at one place, read in lower case as the file system of a Mac reads it:
// one path has one file, one block of the plugin and one merge.
function twice(listed: readonly File[]): readonly string[] {
    const seen = new Set<string>();
    const said: string[] = [];
    for (const file of listed) {
        const at = landing(file).toLowerCase();
        if (seen.has(at)) {
            said.push(
                `two of its files land at ${quoted(landing(file))}: a plugin puts one file at one place`,
            );
        }
        seen.add(at);
    }
    return said;
}

export function filesSaid(manifest: Manifest): readonly string[] {
    const listed = manifest.files ?? [];
    return [...listed.flatMap(fileSaid), ...twice(listed)];
}
