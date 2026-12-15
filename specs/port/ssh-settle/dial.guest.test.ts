import { settled } from '@spwn/test/double';

import { arranged } from './__setup__/arranged.ts';
import { dialRuns } from './__setup__/dial-cases.ts';

const { tsKey } = arranged();

// invariant: the TypeScript dial on ssh2 meets peer doors: a door with the link's lists and the pinned key is proved; a
// door with one list outside the link's, another host key type, or another key than the one pinned is refused before
// this Mac's key signs, as the table held while the Go dial was asked beside it.
describe('dial.guest', () => {
    afterEach(settled);

    test.each(dialRuns(tsKey).map((each) => [each.name, each] as const))(
        '%s',
        async (_, each) => {
            // Given - a peer door that answers as the case says, dialed by the TypeScript dial
            const ran = await each.run();

            // Then - the dial gives the verdict the table holds for it, and signs only where it proves
            expect(ran.actual).toStrictEqual(ran.expected);
        },
        30_000,
    );
});
