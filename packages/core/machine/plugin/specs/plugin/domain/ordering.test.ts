import { newer } from '../../../internal/domain/ordering.ts';

describe('ordering', () => {
    // invariant: the answers are those of `dpkg --compare-versions <now> gt <held>`.
    test.each([
        ['0.9', '1.0', true],
        ['1.0', '0.9', false],
        ['1.0', '1.0', false],
        ['1.9', '1.10', true],
        ['1.10', '1.9', false],
        ['1:0.1', '2.0', false],
        ['2.0', '1:0.1', true],
        ['1.0~rc1', '1.0', true],
        ['1.0', '1.0~rc1', false],
        ['1.0-1ubuntu1', '1.0-1ubuntu1.1', true],
        ['1.0-1ubuntu2', '1.0-1ubuntu1.9', false],
        ['1.0-0', '1.0', false],
        ['1.0+b1', '1.0a', false],
        ['1.01', '1.1', false],
        ['2.0-beta-1', '2.0-1', false],
    ] as const)('apt holding %s and naming %s is behind: %s', (held, now, behind) => {
        // Given - a version held and one the archive names
        const answer = newer('apt', held, now);

        // Then - it is behind as dpkg says
        expect(answer).toBe(behind);
    });

    test('another version of Homebrew is newer, and a version nobody knows is newer than nothing', () => {
        // Given - versions of Homebrew, and versions nobody knows
        const answers = [
            newer('brew', '1.0', '1.0_1'),
            newer('cask', '2.0', '2.0'),
            newer('apt', undefined, '1.0'),
            newer('apt', '1.0', undefined),
            newer('cask', '', '1.0'),
        ];

        // Then - only another version of Homebrew is newer
        expect(answers).toStrictEqual([true, false, false, false, false]);
    });
});
