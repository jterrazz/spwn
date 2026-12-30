import { answers } from '../../../internal/domain/program.ts';

function versionMatches(output: string, wanted: boolean): void {
    // Given - the first line returned by a guest program
    const matches = answers(output, 'v1.2.3');

    // Then - only version 1.2.3 matches, with an optional v and optional build details
    expect(matches).toBe(wanted);
}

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
    ] as const)('the hello %j answers v1.2.3: %s', versionMatches);
});
