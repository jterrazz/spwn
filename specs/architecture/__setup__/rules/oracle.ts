import { walk } from '../place.ts';
import type { Rule } from '../rule.ts';
import { artefact } from '../tree.ts';

// value: the folder of what the port leaves behind: the oracle's module, `__legacy__/go`, and the old product beside it.
const leaving = '__legacy__';

// value: the files of a Go module that are no source: its declaration, its sums, and a workspace over modules.
const modules: ReadonlySet<string> = new Set(['go.mod', 'go.sum', 'go.work']);

function isGo(path: string): boolean {
    return path.endsWith('.go') || modules.has(path.slice(path.lastIndexOf('/') + 1));
}

// invariant: the root is the port's, TypeScript with the native corner's Rust and Swift: the Go of the rework is the
// oracle, frozen in `__legacy__/go`, so a file of Go anywhere outside `__legacy__/`, a source or the `go.mod`, `go.sum`
// or `go.work` that would make a module or a workspace of the root, is Go the port would have to answer for, and is
// refused.
export const rooted: Rule = {
    check: (tree) =>
        tree.files
            .list('')
            .filter((entry) => entry.name !== leaving && !artefact(entry.name))
            .flatMap((entry) => {
                if (entry.folder) {
                    return walk(tree, entry.name, isGo);
                }
                return isGo(entry.name) ? [entry.name] : [];
            })
            .map(
                (path) =>
                    `${path}: a file of Go outside __legacy__/: the Go is the oracle, frozen in __legacy__/go, and the root is the port`,
            ),
    id: 'I-27',
    name: 'no file of Go stands outside the oracle',
    protects:
        'the root holds the port alone, so nothing of Go grows beside the frozen oracle that a lot would have to port again',
};
