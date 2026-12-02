import { settled } from '@spwn/specs/systems';

import { arranged } from './__setup__/arranged.ts';
import { dialRuns } from './__setup__/dial-cases.ts';

const { oracle } = arranged();

// invariant: the TypeScript dial on ssh2, and the Go dial beside it, meet the same peer doors: a door with the link's
// lists and the pinned key is proved; a door with one list outside the Go's, another host key type, or another key than
// the one pinned is refused before this Mac's key signs.
describe('dial.guest', () => {
    afterEach(settled);

    test.each(dialRuns(oracle).map((each) => [each.name, each] as const))(
        '%s',
        async (_, each) => {
            // Given - a peer door that answers as the case says, dialed by the TypeScript dial and by the Go dial
            const ran = await each.run();

            // Then - each dial gives the verdict the table holds for it, and signs only where it proves
            expect(ran.actual).toStrictEqual(ran.expected);
        },
        30_000,
    );
});
