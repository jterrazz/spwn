import { factsOf } from '../graph.ts';
import {
    emulatorFolder,
    isScript,
    proof,
    underSpecs,
    within,
    zoneOf,
    zoneScripts,
} from '../place.ts';
import type { Rule } from '../rule.ts';
import type { Tree } from '../tree.ts';

// value: the entries of the shipped programs: each `.bin.ts` of a zone that is a program.
export function entries(tree: Tree): readonly string[] {
    return zoneScripts(tree).filter(
        (file) => file.endsWith('.bin.ts') && tree.zones.get(zoneOf(tree, file))?.program === true,
    );
}

// value: a proof as every rule reads one, a file under any `specs` folder, a test's fixtures, or a file of the emulator.
function proofs(tree: Tree, path: string): boolean {
    return (
        proof(tree, path) ||
        underSpecs(path) ||
        /\.fixtures\.[cm]?tsx?$/u.test(path) ||
        within(path, emulatorFolder)
    );
}

// value: every file an entry reaches by a value it imports, at any depth, each with the file that imports it; a type
// is erased by the build and reaches nothing.
function reached(tree: Tree, entry: string): ReadonlyMap<string, string> {
    const seen = new Map<string, string>([[entry, entry]]);
    const next = [entry];
    for (let file = next.pop(); file !== undefined; file = next.pop()) {
        const from = file;
        for (const edge of factsOf(tree, from).edges) {
            const { target } = edge;
            if (edge.kind !== 'type' && target.kind === 'local' && !seen.has(target.path)) {
                seen.set(target.path, from);
                if (isScript(target.path)) {
                    next.push(target.path);
                }
            }
        }
    }
    return seen;
}

// invariant: a shipped program is composed with the real system: its composition root names the real one, and nothing
// it imports at any depth is a proof's, so no world of fake systems, no fake and no seam of a test can be chosen in it
// by an environment, a flag or a key of its configuration (PLAN-TS amendment 19). A proof composes the kit; a program
// never does.
export const composed: Rule = {
    check(tree) {
        return entries(tree).flatMap((entry) =>
            [...reached(tree, entry)]
                .filter(([file]) => proofs(tree, file))
                .map(
                    ([file, from]) =>
                        `${entry}: reaches ${file}, by ${from}: a shipped program composes the real system, and a proof's files are a proof's alone`,
                ),
        );
    },
    id: 'I-18',
    name: 'a shipped program composes the real system',
    protects:
        'no world of fake systems, fake or seam of a proof is reachable from the entry of a shipped program, so no environment, flag or key of configuration can select one in a release build',
};
