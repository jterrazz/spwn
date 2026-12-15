import { answers } from '../../../internal/domain/program.ts';

describe('hello', () => {
    // invariant: the hello a guest's program answers is its version by its first word, with or without its `v`, so a
    // program that also says its build is still the version asked, and another version is not.
    test.each([
        ['v1.2.3', true],
        ['1.2.3', true],
        ['1.2.3 abc1234 2026-12-15\n', true],
        ['v1.2.3 abc1234 2026-12-15', true],
        ['v1.2.4 abc1234 2026-12-15', false],
        ['v1.2.30', false],
        ['', false],
    ] as const)('the hello %j answers v1.2.3: %s', (output, wanted) => {
        // Given - the output a guest's program answered to its hello

        // Then - its first word is read as the version
        expect(answers(output, 'v1.2.3')).toBe(wanted);
    });
});
