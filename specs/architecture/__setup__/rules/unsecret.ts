import { isScript, marker, walk, zonePaths } from '../place.ts';
import type { Rule } from '../rule.ts';
import { artefact } from '../tree.ts';
import type { Tree } from '../tree.ts';

// value: what an issued secret looks like, by the kind it is named by in a finding, in the order of those names; the
// value itself is never printed.
const secretShapes: readonly (readonly [string, RegExp])[] = [
    ['a JSON web token', /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}/u],
    ['a key of AWS', /\bAKIA[0-9A-Z]{16}\b/u],
    ['a key of Tailscale', /\btskey-[a-z]+-[A-Za-z0-9]{10,}/u],
    ['a key of an API', /\bsk-[\w-]{20,}/u],
    [
        'a password written in clear',
        /"(?:password|passwd|secret|token|api_?key|private_?key)"\s*:\s*"[^"*<{$\s]{8,}"/iu,
    ],
    ['a private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/u],
    ['a token of GitHub', /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}|github_pat_\w{20,}/u],
    ['a token of Slack', /\bxox[abprs]-[A-Za-z0-9-]{10,}/u],
];

// value: the folders a fixture lives in, the port's folder of a test's fixtures among them, and the kinds of file it is.
const fixtureFolders: ReadonlySet<string> = new Set([
    'specs',
    'testdata',
    'fixtures',
    '__fixtures__',
]);
const fixtureKinds: ReadonlySet<string> = new Set([
    '.json',
    '.jsonl',
    '.yaml',
    '.yml',
    '.txt',
    '.golden',
    '.log',
]);

function judgedFile(path: string): boolean {
    const dot = path.lastIndexOf('.');
    const kind = dot === -1 ? '' : path.slice(dot);
    const folders = path.split('/').slice(0, -1);
    return (
        isScript(path) ||
        (fixtureKinds.has(kind) && folders.some((folder) => fixtureFolders.has(folder)))
    );
}

// value: every script under a folder, none left out because the migration map lists it: what it lists is still code
// the toolchain reads.
function scriptsUnder(tree: Tree, folder: string): readonly string[] {
    return tree.files.list(folder).flatMap((entry) => {
        const path = folder === '' ? entry.name : `${folder}/${entry.name}`;
        if (artefact(entry.name)) {
            return [];
        }
        if (entry.folder) {
            return scriptsUnder(tree, path);
        }
        return isScript(path) ? [path] : [];
    });
}

// value: every script the toolchain reads, as the oracle's `codeFiles()` walks them: all of `specs`, of each zone's
// first segment, and of the laws.
function codeFiles(tree: Tree): readonly string[] {
    const roots = new Set([marker, ...zonePaths(tree).map((zone) => zone.split('/')[0] ?? zone)]);
    if (tree.laws !== '') {
        roots.add(tree.laws);
    }
    return [...roots].toSorted().flatMap((root) => scriptsUnder(tree, root));
}

// invariant: no fixture of the zones, and no line of code the toolchain reads, carries a secret: a key, a token or a
// password is committed as a stand-in, so a secret pasted into a prompt or printed by a tool never lands in the tree.
export const unsecret: Rule = {
    check(tree) {
        const files = [
            ...new Set([
                ...zonePaths(tree).flatMap((zone) => walk(tree, zone, judgedFile)),
                ...codeFiles(tree),
            ]),
        ];
        return files.flatMap((file) => {
            const text = tree.files.read(file) ?? '';
            return secretShapes.flatMap(([kind, shape]) => {
                const at = shape.exec(text)?.index;
                return at === undefined
                    ? []
                    : [
                          `${file}:${String(text.slice(0, at).split('\n').length)}: holds ${kind}: a fixture is committed for everyone to read, so it carries a stand-in, never the secret`,
                      ];
            });
        });
    },
    id: 'E-07',
    name: 'no fixture carries a secret',
    protects:
        'a fixture, a golden, a recorded journal or a line of code is committed and read by everyone: none holds a key, a token or a password, so a secret pasted into a prompt or printed by a tool never lands in the tree',
};
