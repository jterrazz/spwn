import ts from 'typescript';

import { isScript, walk } from '../place.ts';
import type { Rule } from '../rule.ts';
import { lineOf, nodesOf, sourceOf } from '../syntax.ts';
import type { Tree } from '../tree.ts';

// value: the package whose identifiers the rule reads.
export const testPackage = 'packages/test';

// value: the words the package's glossary retires (TEST-PACKAGE section 1): each is refused as a whole word of an
// identifier, alone or in a camelCase, snake_case or SCREAMING_CASE name, with an optional plural; `simulat` is
// refused with any ending.
const refused = /^(?:(?:fake|kit|mock|sandbox|shim|stub|world)(?:es|s)?|simulat[a-z]*)$/u;

function wordsOf(name: string): readonly string[] {
    return name
        .replaceAll(/(?<before>[a-z\d])(?<after>[A-Z])/gu, '$<before> $<after>')
        .replaceAll(/(?<before>[A-Z]+)(?<after>[A-Z][a-z])/gu, '$<before> $<after>')
        .split(/[\s_$]+/u)
        .filter((word) => word !== '')
        .map((word) => word.toLowerCase());
}

function retired(name: string): string | undefined {
    return wordsOf(name).find((word) => refused.test(word));
}

function said(tree: Tree, file: string): readonly string[] {
    return nodesOf(sourceOf(tree, file))
        .filter(
            (node): node is ts.Identifier | ts.PrivateIdentifier =>
                ts.isIdentifier(node) || ts.isPrivateIdentifier(node),
        )
        .flatMap((node) => {
            const word = retired(node.text);
            return word === undefined
                ? []
                : [
                      `${file}: line ${String(lineOf(node))} names ${node.text}: the word ${word} is retired from the package, and the glossary says what stands for it`,
                  ];
        });
}

// invariant: no identifier of `packages/test` says sandbox, mock, fake, stub, simulat*, world, shim or kit, whatever the
// case or the plural: each stands for a thing the glossary names otherwise (a double, a bin, a cell, a system), and a
// word that drifts back names one thing twice.
export const words: Rule = {
    check: (tree) => walk(tree, testPackage, isScript).flatMap((file) => said(tree, file)),
    id: 'I-33',
    name: 'the glossary words alone',
    protects:
        'the package says double, bin, cell and system where the estate once said fake, world, sandbox and kit, so a reader meets one word per thing and the words of the toolchain never drift in',
};
