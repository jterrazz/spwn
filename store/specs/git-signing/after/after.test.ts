import { reads } from '@spwn/core/plugin/effecttest';
import { settled } from '@spwn/test/double';

import { effect } from '../../../machines/plugins/git-signing/effect.ts';
import { last } from '../../__setup__/said.ts';

describe('after', () => {
    afterEach(settled);

    test('testTheSigningSpwnWritesIsReadAfterTheUsersOwnKeys', () => {
        // Given - a ground where git includes a file of the user's own, and the two values signing takes
        const values = [
            ['on', 'true'],
            ['off', 'false'],
        ] as const;

        // When - each is set on each system that has git
        const read = values.map(([value]) =>
            Object.values(reads(effect(), value, 'git/included')).map((programs) => [
                last(programs.git ?? [], 'commit.gpgsign'),
                last(programs.git ?? [], 'gpg.format'),
            ]),
        );

        // Then - a system ran each, and git signs as Spwn set, with ssh
        expect(read.map((systems) => systems.length > 0)).toStrictEqual([true, true]);
        expect(read).toStrictEqual(
            values.map(([, signs], at) => (read[at] ?? []).map(() => [signs, 'ssh'])),
        );
    });
});
