import { holder } from '../held.ts';

// value: plugins read from a Library, by their names, each with the names it declares, listed in the order given.
function read(
    ...plugins: readonly (readonly [string, readonly string[]])[]
): ReadonlyMap<string, readonly string[]> {
    return new Map(plugins);
}

describe('held', () => {
    // invariant: one rule for a name several plugins declare, whatever source holds each: the setting brick's shelf and
    // the plugin brick's search for a way both ask it (plan amendment 202).
    test('a name several plugins declare is held by the first of them by name, whatever order the Library lists them in', () => {
        // Given - three plugins of two sources, listed out of the order of their names, two declaring `timezone`
        const listed = read(
            ['@spwn/system', ['timezone', 'hostname']],
            ['@fleet/clock', ['timezone']],
            ['@fleet/base', ['git-identity']],
        );

        // When - each name is asked of them
        const held = ['timezone', 'hostname', 'git-identity', 'locale'].map((name) =>
            holder(listed, (names) => names.includes(name)),
        );

        // Then - the first by name of those that declare it holds it, and a name none declares is held by none
        expect(held).toStrictEqual(['@fleet/clock', '@spwn/system', '@fleet/base', undefined]);
    });
});
