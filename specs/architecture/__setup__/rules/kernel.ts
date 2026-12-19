import { factsOf } from '../graph.ts';
import { whole } from '../member.ts';
import { isScript, kernel, marker, walk, within, zoneScripts } from '../place.ts';
import type { Rule } from '../rule.ts';

// invariant: a document of the kernel is the vocabulary every channel speaks, owned by none, so only the kernel
// declares one: a document `wire.vocabulary` makes anywhere else would be left out of every channel's `needs`
// (PLAN-TS amendment 29 a).
export const kernelDocuments: Rule = {
    check(tree) {
        return [...zoneScripts(tree), ...walk(tree, marker, isScript)]
            .filter((file) => !within(file, kernel))
            .flatMap((file) =>
                factsOf(tree, file)
                    .members.filter(
                        (reached) =>
                            reached.name === 'wire' &&
                            (reached.member === 'vocabulary' || reached.member === whole),
                    )
                    .map((reached) =>
                        reached.member === whole
                            ? `${file}: says wire, held as a value: a document of the kernel is declared in ${kernel} alone, and a member is read from \`wire\` by its name`
                            : `${file}: says wire.vocabulary: a document of the kernel is declared in ${kernel} alone`,
                    ),
            );
    },
    id: 'I-22',
    name: 'only the kernel declares a document of the kernel',
    protects:
        "a channel's `needs` leave out the documents of the kernel, the vocabulary every channel speaks: a brick or an extension that declared one would hide what it owns from every channel that reads it",
};
