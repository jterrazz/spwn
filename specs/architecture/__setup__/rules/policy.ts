import { factsOf } from '../graph.ts';
import { within } from '../place.ts';
import type { Rule } from '../rule.ts';
import { productFiles } from '../syntax.ts';
import { adapter } from './schedule.ts';

// value: the brick the real kernel belongs to, and the one file of it that composes a kernel into a system.
const systemFolder = 'core/engine/system';
const composing = `${systemFolder}/composition.ts`;

// invariant: the system brick's policy runs over any kernel it is handed, so no file of the brick outside the real
// kernel's own, the door's face and every file of the adapter the kernel reaches, imports a value of one: the
// composition alone does, to hand the real kernel to a shipped program. A type is erased and reaches nothing
// (TEST-SYSTEM 3.5, PLAN-TS amendment 24).
export const kernelAlone: Rule = {
    check(tree) {
        const own = adapter(tree);
        return productFiles(tree)
            .filter((file) => within(file, systemFolder) && file !== composing && !own.has(file))
            .flatMap((file) =>
                factsOf(tree, file)
                    .edges.filter(
                        (edge) =>
                            edge.kind !== 'type' &&
                            edge.target.kind === 'local' &&
                            own.has(edge.target.path),
                    )
                    .map(
                        (edge) =>
                            `${file}: imports ${edge.specifier}: the system brick's policy reaches a kernel through the one it is handed, and a file of the real kernel is imported by the composition alone`,
                    ),
            );
    },
    id: 'I-30',
    name: "the system brick's policy imports no real kernel",
    protects:
        'the policy of the system brick runs unchanged over the real kernel and over the emulated one, so no file of it can name the real kernel or its door',
};
