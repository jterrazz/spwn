import { factsOf } from '../graph.ts';
import { isScript, walk } from '../place.ts';
import type { Rule } from '../rule.ts';
import { artefact } from '../tree.ts';
import type { Tree } from '../tree.ts';
import { drafts } from './oracle.ts';

// value: the folder of what the port leaves behind, whose files this rule does not read.
const leaving = '__legacy__';

const why = 'a draft is reading, never a module of the port';

function scripts(tree: Tree): readonly string[] {
    return tree.files
        .list('')
        .filter((entry) => entry.name !== leaving && entry.name !== drafts && !artefact(entry.name))
        .flatMap((entry) => {
            if (entry.folder) {
                return walk(tree, entry.name, isScript);
            }
            return isScript(entry.name) ? [entry.name] : [];
        });
}

function inDrafts(path: string): boolean {
    return path === drafts || path.startsWith(`${drafts}/`);
}

// value: what a file imports, exports again or requires of the drafts: an edge whose path resolves under
// `__drafts__/`, or whose words name it.
function imported(tree: Tree, file: string): readonly string[] {
    return factsOf(tree, file)
        .edges.filter(
            (edge) =>
                edge.specifier.includes(drafts) ||
                (edge.target.kind === 'local' && inDrafts(edge.target.path)),
        )
        .map((edge) => `${file}: imports ${edge.specifier}: ${why}: nothing imports it`);
}

// value: each line of the Makefile that is no comment and names the drafts: a target, a prerequisite, a variable or a
// recipe that would read them.
function read(tree: Tree): readonly string[] {
    return (tree.files.read('Makefile') ?? '')
        .split('\n')
        .flatMap((line, index) =>
            !line.trimStart().startsWith('#') && line.includes(drafts)
                ? [
                      `Makefile:${String(index + 1)}: reads ${drafts}: ${why}: no target of the Makefile reads it`,
                  ]
                : [],
        );
}

// invariant: the drafts are reading (plan amendment 66): no TypeScript of the repository outside them imports,
// exports again or requires a file of `__drafts__/`, by a path or by a name that resolves there, and no line of the
// Makefile but a comment names them, so no gate, no build and no program reads a draft before its lot migrates it into
// its zone.
export const unread: Rule = {
    check: (tree) => [...scripts(tree).flatMap((file) => imported(tree, file)), ...read(tree)],
    id: 'I-32',
    name: 'nothing reads a draft',
    protects:
        'what the beta leaves out is kept to read and migrate later, never half-ported: no file of the port imports a draft and no target of the Makefile builds, tests or gates one',
};
