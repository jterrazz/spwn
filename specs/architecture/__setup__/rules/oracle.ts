import { walk } from '../place.ts';
import type { Rule } from '../rule.ts';
import { artefact } from '../tree.ts';

// value: the files of a Go module that are no source: its declaration, its sums, and a workspace over modules.
const modules: ReadonlySet<string> = new Set(['go.mod', 'go.sum', 'go.work']);

// value: the folder of the drafts, what the beta leaves out and keeps to migrate later (plan amendment 66).
export const drafts = '__drafts__';

function isModule(path: string): boolean {
    return modules.has(path.slice(path.lastIndexOf('/') + 1));
}

function isGo(path: string): boolean {
    return path.endsWith('.go') || isModule(path);
}

// invariant: the tree is TypeScript with the native corner's Rust and Swift: the Go oracle the port was held to is
// deleted, and kept by the tag `legacy-go`, so a file of Go anywhere, a source or the `go.mod`, `go.sum` or `go.work`
// that would make a module or a workspace, is Go nothing would answer for, and is refused. The drafts keep the Go of
// what the beta leaves out, its sources alone: a draft is reading, so a module or a workspace of Go among them is
// refused.
export const rooted: Rule = {
    check: (tree) => [
        ...tree.files
            .list('')
            .filter(
                (entry) => entry.name !== drafts && !artefact(entry.name),
            )
            .flatMap((entry) => {
                if (entry.folder) {
                    return walk(tree, entry.name, isGo);
                }
                return isGo(entry.name) ? [entry.name] : [];
            })
            .map(
                (path) =>
                    `${path}: a file of Go: the Go oracle is deleted, kept by the tag legacy-go, and the tree is TypeScript`,
            ),
        ...walk(tree, drafts, isModule).map(
            (path) =>
                `${path}: a module of Go among the drafts: a draft is reading, never a module that builds, so it holds no go.mod, go.sum or go.work`,
        ),
    ],
    id: 'I-27',
    name: 'no file of Go stands outside the drafts',
    protects:
        'the tree holds the TypeScript alone, so nothing of Go grows back that a lot would have to port again',
};
