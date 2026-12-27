import { always } from '../../../packages/core/kernel/schema/shape.ts';
import type { Shape } from '../../../packages/core/kernel/schema/shape.ts';
import { answers, neededBy, sourceOf } from './__setup__/swift.ts';

function below(name: string, word: string): Shape {
    const held = answers.get(name)?.fields.find((one) => one.key === word)?.shape;
    if (held === undefined) {
        throw new Error(`${name} has no ${word}`);
    }
    return held.of ?? held;
}

const documents: readonly (readonly [string, Shape])[] = [
    ...answers,
    ['Brief', below('Overview', 'lines')],
    ['Count', below('Needs', 'counts')],
    ['MachineNeed', below('Overview', 'needs')],
    ['Need', below('Needs', 'needs')],
];

// invariant: a word the engine may leave out is one the panel can draw without.
describe('needed', () => {
    test.each(documents)('the panel needs of %s only what is always said', (name, contract) => {
        // Given - the words the contract always says
        const said = new Set(
            contract.fields.filter((one) => one.presence === always).map((one) => one.key),
        );

        // Then - the panel cannot do without those alone
        const needed = neededBy(sourceOf('Documents.swift'), name);
        expect(needed.filter((word) => !said.has(word))).toStrictEqual([]);
    });

    test('the words the panel cannot do without are read from its source', () => {
        // Given - a document whose words are all needed
        const needed = neededBy(sourceOf('Documents.swift'), 'Count');

        // Then - the reader found them
        expect(needed).toStrictEqual(['machine', 'needs']);
    });
});
