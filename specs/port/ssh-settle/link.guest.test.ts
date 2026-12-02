import { settled } from '@spwn/specs/systems';

import { arranged } from './__setup__/arranged.ts';
import { linkRuns } from './__setup__/oracle-link.ts';

const { oracle } = arranged();

// invariant: point (b), a link whose one end is the Go oracle's own program, both ways: the Go dial proves the
// TypeScript door and reads its refusal word for word; the TypeScript dial proves the Go door, gets a challenge and a
// frame back, sees six other channel types refused as unknown, and is refused before signing when pinned to another print.
describe('link.guest', () => {
    afterEach(settled);

    test.each(linkRuns(oracle).map((each) => [each.name, each] as const))(
        '%s',
        async (_, each) => {
            // Given - one end of the link on ssh2, the other the Go oracle's program
            const ran = await each.run();

            // Then - the end that is asked answers as the Go link does
            expect(ran.actual).toStrictEqual(ran.expected);
        },
        30_000,
    );
});
