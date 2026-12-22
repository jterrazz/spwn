import { answers, formOf, shapeOf, sourceOf } from './__setup__/swift.ts';

// invariant: Swift runs on a Mac alone (`make mac-menubar`), so its declared reader is held to the engine's contracts
// here, by its source: a word a contract gains fails this suite until the panel lists it.
describe('words', () => {
    test.each([...answers])('the panel lists every word %s can answer', (name, contract) => {
        // Given - the shape the panel holds that answer to
        const shape = shapeOf(sourceOf('Documents.swift'), name);

        // Then - each word of the contract is there, in its form, and no other
        expect(shape).toStrictEqual(formOf(contract));
    });

    test('a word the panel does not list is passed over', () => {
        // Given - the one place of the reader that meets an unknown word
        const reader = sourceOf('Heard.swift');
        const unknown = [...reader.matchAll(/words\[key\] else \{ (?<then>.+) \}/gu)];

        // Then - it lets the answer be read
        expect(unknown.map((one) => one.groups?.then)).toStrictEqual(['return true']);
    });
});
